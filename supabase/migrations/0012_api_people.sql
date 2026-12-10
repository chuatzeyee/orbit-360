-- Orbit platform, migration 0012: the people of a workspace.
--
-- Every function starts with app.actor(ws, least role): the caller must be an
-- active person of that workspace, by their token, session row and Google
-- subject. A person named by an argument is always looked up together with
-- the workspace the caller was just admitted to, so an identifier of another
-- workspace finds nothing.
--
-- The who-manages-whom rule sits on every change: an HR administrator never
-- changes a super administrator, nobody changes their own role or deactivates
-- or unlinks themselves, and one active super administrator always remains.

-- ─── Reading a body ─────────────────────────────────────────────────────────

create function app.invalid(path text, message text) returns void
language plpgsql
set search_path = ''
as $$
begin
  perform app.refuse(
    'VALIDATION_FAILED', message,
    jsonb_build_object('fields', jsonb_build_array(
      jsonb_build_object('path', path, 'message', message)
    ))
  );
end
$$;

comment on function app.invalid(text, text) is
  'Refuses with VALIDATION_FAILED naming one field. Never repeats the value received.';

create function app.json_object(body text, max_bytes int, allowed text[]) returns jsonb
language plpgsql immutable
set search_path = ''
as $$
declare
  v_body jsonb;
  v_key text;
begin
  -- The length is checked before anything is parsed, on top of the gate's
  -- check of the whole request.
  if body is null then
    perform app.invalid('', 'Send a body.');
  end if;
  if octet_length(body) > max_bytes then
    perform app.refuse(
      'PAYLOAD_TOO_LARGE', 'The body is larger than this function takes.',
      jsonb_build_object('maxBytes', max_bytes)
    );
  end if;
  begin
    v_body := body::jsonb;
  exception when others then
    perform app.invalid('', 'Must be a JSON object.');
  end;
  if jsonb_typeof(v_body) is distinct from 'object' then
    perform app.invalid('', 'Must be a JSON object.');
  end if;
  for v_key in select jsonb_object_keys(v_body) loop
    if not (v_key = any (allowed)) then
      perform app.invalid(left(v_key, 60), 'This operation takes no such field.');
    end if;
  end loop;
  return v_body;
end
$$;

comment on function app.json_object(text, int, text[]) is
  'A document argument as an object: its length checked before it is parsed, and no field that the operation does not declare.';

create function app.text_of(body jsonb, key text, most int, required boolean) returns text
language plpgsql immutable
set search_path = ''
as $$
declare
  v_text text;
begin
  -- A text field, with the spaces at either end removed. Absent or null is
  -- null unless required. One line, and no longer than its limit.
  if body -> key is null or body -> key = 'null'::jsonb then
    if required then
      perform app.invalid(key, 'Enter a value.');
    end if;
    return null;
  end if;
  if jsonb_typeof(body -> key) <> 'string' then
    perform app.invalid(key, 'Must be text.');
  end if;
  v_text := btrim(body ->> key);
  if v_text = '' then
    if required then
      perform app.invalid(key, 'Enter a value.');
    end if;
    return null;
  end if;
  if char_length(v_text) > most then
    perform app.invalid(key, 'Must be at most ' || most || ' characters.');
  end if;
  if not app.one_line(v_text) then
    perform app.invalid(key, 'Must not hold a line break or other control character.');
  end if;
  return v_text;
end
$$;

create function app.id_of(body jsonb, key text) returns uuid
language plpgsql immutable
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if body -> key is null or body -> key = 'null'::jsonb then
    return null;
  end if;
  v_id := app.uuid_or_null(body ->> key);
  if jsonb_typeof(body -> key) <> 'string' or v_id is null then
    perform app.invalid(key, 'Must be an identifier.');
  end if;
  return v_id;
end
$$;

-- ─── The rules of accounts ──────────────────────────────────────────────────

create function app.judge_account(
  actor app.people,
  account app.people,
  action text,
  role_given text default null
) returns void
language plpgsql
set search_path = ''
as $$
begin
  -- action: CREATE, CHANGE_DETAILS, CHANGE_ROLE, DEACTIVATE, REACTIVATE, UNLINK.
  if account.id = actor.id and action in ('CHANGE_ROLE', 'DEACTIVATE', 'UNLINK') then
    perform app.refuse('OWN_ACCOUNT', 'This cannot be done to your own account.');
  end if;
  if (account.id is not null and not app.manages(actor.role, account.role))
    or (role_given is not null and not app.manages(actor.role, role_given))
    or (account.id is null and role_given is null)
  then
    perform app.refuse('ACCOUNT_NOT_MANAGEABLE', 'Only a super administrator can do this.');
  end if;
end
$$;

comment on function app.judge_account(app.people, app.people, text, text) is
  'Refuses an action on an account that the who-manages-whom rule does not allow.';

create function app.person_in(ws uuid, person_id uuid, for_update boolean default false)
returns app.people
language plpgsql
set search_path = ''
as $$
declare
  v_person app.people;
begin
  if for_update then
    select p.* into v_person from app.people p
    where p.workspace_id = ws and p.id = person_id
    for update;
  else
    select p.* into v_person from app.people p
    where p.workspace_id = ws and p.id = person_id;
  end if;
  if v_person.id is null then
    perform app.refuse('NOT_FOUND', 'There is no such person.');
  end if;
  return v_person;
end
$$;

comment on function app.person_in(uuid, uuid, boolean) is
  'A person by identifier, only within the workspace given. Any other identifier is NOT_FOUND.';

create function app.check_place(
  ws uuid,
  division_id uuid,
  branch_id uuid,
  unit_id uuid,
  held app.people default null
) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_unit app.org_units;
  v_step record;
begin
  -- Each level a child of the one before; a lower level without the higher
  -- is refused; a retired entry only where the person already holds it.
  for v_step in
    select * from (values
      (1, 'divisionId', 'DIVISION', 'Division', division_id, null::uuid, null::text, held.division_id),
      (2, 'branchId', 'BRANCH', 'Branch', branch_id, division_id, 'Division', held.branch_id),
      (3, 'unitId', 'UNIT', 'Unit', unit_id, branch_id, 'Branch', held.unit_id)
    ) as s(n, field, level, label, id, parent_id, above, held_id)
    order by 1
  loop
    continue when v_step.id is null;
    if v_step.above is not null and v_step.parent_id is null then
      perform app.refuse(
        'PERSON_ORG_NOT_VALID', 'Choose a ' || v_step.above || ' first.',
        jsonb_build_object('field', v_step.field)
      );
    end if;
    select o.* into v_unit from app.org_units o
    where o.workspace_id = ws and o.id = v_step.id;
    if v_unit.id is null or v_unit.level <> v_step.level then
      perform app.refuse(
        'PERSON_ORG_NOT_VALID',
        'Choose a ' || v_step.label || ' from the organisation list.',
        jsonb_build_object('field', v_step.field)
      );
    end if;
    if v_step.parent_id is not null and v_unit.parent_id <> v_step.parent_id then
      perform app.refuse(
        'PERSON_ORG_NOT_VALID',
        'That ' || v_step.label || ' is not in the ' || v_step.above || ' chosen.',
        jsonb_build_object('field', v_step.field)
      );
    end if;
    if not v_unit.is_active and v_step.held_id is distinct from v_step.id then
      perform app.refuse(
        'PERSON_ORG_NOT_VALID', 'That ' || v_step.label || ' is retired.',
        jsonb_build_object('field', v_step.field)
      );
    end if;
  end loop;
end
$$;

create function app.check_manager(ws uuid, person_id uuid, wanted_manager uuid)
returns app.people
language plpgsql
set search_path = ''
as $$
declare
  v_manager app.people;
  v_chain text[] := '{}';
  v_seen uuid[] := '{}';
  v_current app.people;
begin
  -- Somebody of this workspace, active, and not the person or anyone who
  -- reports to them. The caller holds the workspace's reporting-line lock.
  select p.* into v_manager from app.people p
  where p.workspace_id = ws and p.id = wanted_manager;
  if v_manager.id is null then
    perform app.invalid('managerId', 'Choose a person from the directory.');
  end if;
  if not v_manager.is_active then
    perform app.refuse(
      'PERSON_MANAGER_NOT_ACTIVE', 'The manager chosen is deactivated.',
      jsonb_build_object('field', 'managerId')
    );
  end if;
  if person_id is not null then
    v_current := v_manager;
    while v_current.id is not null and not (v_current.id = any (v_seen)) loop
      v_chain := v_chain || v_current.display_name;
      if v_current.id = person_id then
        perform app.refuse(
          'PERSON_MANAGER_LOOP',
          case when array_length(v_chain, 1) = 1
            then 'A person cannot manage themselves.'
            else 'The manager chosen already reports to this person.'
          end,
          jsonb_build_object('chain', to_jsonb(v_chain))
        );
      end if;
      v_seen := v_seen || v_current.id;
      if v_current.manager_id is null then
        exit;
      end if;
      select p.* into v_current from app.people p
      where p.workspace_id = ws and p.id = v_current.manager_id;
    end loop;
  end if;
  return v_manager;
end
$$;

comment on function app.check_manager(uuid, uuid, uuid) is
  'The manager chosen for a person, or a refusal: unknown, deactivated, or closing a loop in the reporting line.';

-- ─── How a person is sent ───────────────────────────────────────────────────

create function app.person_summary(p app.people) returns jsonb
language sql stable
set search_path = ''
as $$
  -- Whether a person has accepted is all a workspace learns of their account:
  -- a pending person is pending and nothing more.
  select app.person_ref(p) || jsonb_build_object(
    'email', p.email,
    'jobTitle', p.job_title,
    'role', p.role,
    'manager', (
      select app.person_ref(m) from app.people m
      where m.workspace_id = p.workspace_id and m.id = p.manager_id
    ),
    'isPending', p.user_id is null,
    'acceptedAt', app.iso(p.accepted_at)
  )
$$;

create function app.person_detail(p app.people, reader app.people) returns jsonb
language sql stable
set search_path = ''
as $$
  select app.person_summary(p) || jsonb_build_object(
    'branch', app.unit_ref(p.workspace_id, p.branch_id),
    'unit', app.unit_ref(p.workspace_id, p.unit_id),
    'directReports', (
      select coalesce(jsonb_agg(r.ref order by r.sort_name, r.id), '[]'::jsonb)
      from (
        select app.person_ref(d) as ref, lower(d.display_name) as sort_name, d.id
        from app.people d
        where d.workspace_id = p.workspace_id and d.manager_id = p.id
        order by lower(d.display_name), d.id
        limit 50
      ) r
    ),
    'directReportCount', (
      select count(*) from app.people d
      where d.workspace_id = p.workspace_id and d.manager_id = p.id
    ),
    'isLocked', false,
    'passwordIsTemporary', false,
    'updatedAt', app.iso(p.updated_at),
    'allowedActions', jsonb_build_object(
      'canChangeDetails', app.manages(reader.role, p.role),
      'canChangeEmail', app.manages(reader.role, p.role) and p.user_id is null,
      'assignableRoles', (
        select coalesce(jsonb_agg(r.role order by r.n), '[]'::jsonb)
        from (values (1, 'SUPER_ADMIN'), (2, 'HR_ADMIN'), (3, 'MANAGER'), (4, 'STAFF')) as r(n, role)
        where p.id <> reader.id
          and r.role <> p.role
          and app.manages(reader.role, p.role)
          and app.manages(reader.role, r.role)
      ),
      'canDeactivate', p.is_active and p.id <> reader.id and app.manages(reader.role, p.role),
      'canReactivate', not p.is_active and app.manages(reader.role, p.role),
      'canUnlink', p.user_id is not null and p.id <> reader.id and app.manages(reader.role, p.role),
      'canResetPassword', false,
      'canUnlock', false
    )
  )
$$;

comment on function app.person_detail(app.people, app.people) is
  'One person in full, as an administrator is sent them, with what the reader may do to the account as it stands.';

create function app.touched(p app.people) returns timestamptz
language sql volatile
set search_path = ''
as $$
  -- The stale-save token always moves, by at least a millisecond.
  select greatest(app.now_ms(), p.updated_at + interval '1 millisecond')
$$;

-- ─── me ─────────────────────────────────────────────────────────────────────

create function api.me(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'STAFF');
  return app.ok(jsonb_build_object(
    'id', v_actor.id,
    'displayName', v_actor.display_name,
    'username', v_actor.username,
    'email', v_actor.email,
    'jobTitle', v_actor.job_title,
    'role', v_actor.role,
    'passwordIsTemporary', false
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'me');
end
$$;

comment on function api.me(uuid) is
  'The caller as a person of the workspace: the contract''s signed-in person.';

-- ─── people, people_overview, person ────────────────────────────────────────

create function api.people(ws uuid, filter text default null) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_filter jsonb;
  v_page int;
  v_size int;
  v_sort text;
  v_descending boolean;
  v_search text;
  v_role text;
  v_status text;
  v_division uuid;
  v_manager uuid;
  v_attention boolean;
  v_total bigint;
  v_items jsonb;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  v_filter := app.json_object(coalesce(filter, '{}'), 2000, array[
    'page', 'pageSize', 'sort', 'direction', 'search', 'role', 'status',
    'divisionId', 'managerId', 'reportingLineNeedsAttention'
  ]);
  if v_filter ? 'page' and (
    jsonb_typeof(v_filter -> 'page') <> 'number'
    or v_filter ->> 'page' !~ '^[0-9]{1,6}$' or (v_filter ->> 'page')::int < 1
  ) then
    perform app.invalid('page', 'Must be a whole number from 1.');
  end if;
  if v_filter ? 'pageSize' and (
    jsonb_typeof(v_filter -> 'pageSize') <> 'number'
    or v_filter ->> 'pageSize' !~ '^[0-9]{1,3}$'
    or (v_filter ->> 'pageSize')::int not between 1 and 100
  ) then
    perform app.invalid('pageSize', 'Must be a whole number from 1 to 100.');
  end if;
  v_page := coalesce((v_filter ->> 'page')::int, 1);
  v_size := coalesce((v_filter ->> 'pageSize')::int, 20);
  v_sort := coalesce(v_filter ->> 'sort', 'displayName');
  if v_sort not in ('displayName', 'username', 'division') then
    perform app.invalid('sort', 'Must be displayName, username or division.');
  end if;
  if coalesce(v_filter ->> 'direction', 'asc') not in ('asc', 'desc') then
    perform app.invalid('direction', 'Must be asc or desc.');
  end if;
  v_descending := coalesce(v_filter ->> 'direction', 'asc') = 'desc';
  v_search := lower(app.text_of(v_filter, 'search', 200, false));
  v_role := v_filter ->> 'role';
  if v_role is not null and app.role_rank(v_role) is null then
    perform app.invalid('role', 'Must be one of the four roles.');
  end if;
  v_status := coalesce(v_filter ->> 'status', 'ACTIVE');
  if v_status not in ('ACTIVE', 'DEACTIVATED', 'ALL') then
    perform app.invalid('status', 'Must be ACTIVE, DEACTIVATED or ALL.');
  end if;
  v_division := app.id_of(v_filter, 'divisionId');
  v_manager := app.id_of(v_filter, 'managerId');
  if v_filter ? 'reportingLineNeedsAttention' then
    if jsonb_typeof(v_filter -> 'reportingLineNeedsAttention') <> 'boolean' then
      perform app.invalid('reportingLineNeedsAttention', 'Must be true or false.');
    end if;
    v_attention := (v_filter ->> 'reportingLineNeedsAttention')::boolean;
  end if;

  with matched as (
    select p as person,
      case v_sort
        when 'username' then lower(p.username)
        when 'division' then lower(coalesce(d.name, ''))
        else lower(p.display_name)
      end as sort_key
    from app.people p
    left join app.org_units d
      on d.workspace_id = p.workspace_id and d.id = p.division_id
    left join app.people m
      on m.workspace_id = p.workspace_id and m.id = p.manager_id
    where p.workspace_id = ws
      and (v_status = 'ALL' or p.is_active = (v_status = 'ACTIVE'))
      and (
        v_search is null
        or position(v_search in lower(p.display_name)) > 0
        or position(v_search in lower(p.username)) > 0
        or position(v_search in p.email) > 0
      )
      and (v_role is null or p.role = v_role)
      and (v_division is null or p.division_id = v_division)
      and (v_manager is null or p.manager_id = v_manager)
      and (v_attention is null or (coalesce(m.is_active, false) = false) = v_attention)
  ), paged as (
    select app.person_summary(x.person) as item,
      row_number() over (
        order by
          case when not v_descending then x.sort_key end asc,
          case when v_descending then x.sort_key end desc,
          (x.person).id
      ) as n
    from matched x
  )
  select (select count(*) from matched),
    (
      select coalesce(jsonb_agg(g.item order by g.n), '[]'::jsonb)
      from paged g
      where g.n > (v_page - 1) * v_size and g.n <= v_page * v_size
    )
  into v_total, v_items;

  return app.ok(jsonb_build_object(
    'items', v_items,
    'total', v_total,
    'page', v_page,
    'pageSize', v_size
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'people');
end
$$;

comment on function api.people(uuid, text) is
  'The people of the workspace, filtered, sorted and paged, for its administrators.';

create function api.people_overview(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  return app.ok(jsonb_build_object(
    'totalCount', (select count(*) from app.people p where p.workspace_id = ws),
    'deactivatedCount', (
      select count(*) from app.people p where p.workspace_id = ws and not p.is_active
    ),
    'pendingCount', (
      select count(*) from app.people p where p.workspace_id = ws and p.user_id is null
    ),
    'divisions', (
      select coalesce(jsonb_agg(
        jsonb_build_object('id', o.id, 'name', o.name, 'code', o.code, 'isActive', o.is_active)
        order by lower(o.name), o.id
      ), '[]'::jsonb)
      from app.org_units o
      where o.workspace_id = ws and o.level = 'DIVISION'
    ),
    'creatableRoles', (
      select coalesce(jsonb_agg(r.role order by r.n), '[]'::jsonb)
      from (values (1, 'SUPER_ADMIN'), (2, 'HR_ADMIN'), (3, 'MANAGER'), (4, 'STAFF')) as r(n, role)
      where app.manages(v_actor.role, r.role)
    )
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'people_overview');
end
$$;

comment on function api.people_overview(uuid) is
  'What the people pages need about the directory as a whole: counts, the Divisions and the roles the reader may give.';

create function api.person(ws uuid, person_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  return app.ok(app.person_detail(app.person_in(ws, person_id), v_actor));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'person');
end
$$;

comment on function api.person(uuid, uuid) is
  'One person of the workspace in full, for its administrators.';

-- ─── create_person ──────────────────────────────────────────────────────────

create function api.create_person(ws uuid, body text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_body jsonb;
  v_plan app.plans;
  v_username text;
  v_display text;
  v_email text;
  v_role text;
  v_job text;
  v_division uuid;
  v_branch uuid;
  v_unit uuid;
  v_manager_id uuid;
  v_manager app.people;
  v_person app.people;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_body := app.json_object(body, 4000, array[
    'username', 'displayName', 'email', 'role', 'divisionId', 'branchId',
    'unitId', 'jobTitle', 'managerId'
  ]);
  v_username := app.text_of(v_body, 'username', 64, true);
  if v_username !~ '^[A-Za-z0-9._-]{3,64}$' then
    perform app.invalid('username', 'Use 3 to 64 letters, digits, full stops, hyphens or underscores.');
  end if;
  v_display := app.text_of(v_body, 'displayName', 100, true);
  v_email := lower(app.text_of(v_body, 'email', 254, true));
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    perform app.invalid('email', 'Enter an e-mail address.');
  end if;
  v_role := app.text_of(v_body, 'role', 20, true);
  if app.role_rank(v_role) is null then
    perform app.invalid('role', 'Must be one of the four roles.');
  end if;
  v_job := app.text_of(v_body, 'jobTitle', 100, false);
  v_division := app.id_of(v_body, 'divisionId');
  v_branch := app.id_of(v_body, 'branchId');
  v_unit := app.id_of(v_body, 'unitId');
  v_manager_id := app.id_of(v_body, 'managerId');

  perform app.judge_account(v_actor, null, 'CREATE', v_role);

  -- The usage row is the lock of everything that grows the workspace; it also
  -- makes the count below exact.
  perform app.lock_usage(ws);
  v_plan := app.plan_of(ws);
  perform app.limit_reached(
    'people',
    (select count(*) from app.people p where p.workspace_id = ws),
    v_plan.max_people
  );
  if exists (
    select 1 from app.people p
    where p.workspace_id = ws and lower(p.username) = lower(v_username)
  ) then
    perform app.refuse('USERNAME_TAKEN', 'That username is already in use.');
  end if;
  if exists (
    select 1 from app.people p where p.workspace_id = ws and p.email = v_email
  ) then
    perform app.refuse(
      'PERSON_EMAIL_TAKEN', 'That e-mail address belongs to another person.',
      jsonb_build_object('field', 'email')
    );
  end if;
  if v_manager_id is not null then
    v_manager := app.check_manager(ws, null, v_manager_id);
  end if;
  perform app.check_place(ws, v_division, v_branch, v_unit);

  perform app.charge(ws, app.cost('person'), 'grow');
  insert into app.people as p (
    workspace_id, username, email, display_name, job_title, role,
    manager_id, division_id, branch_id, unit_id, added_by,
    created_at, updated_at
  ) values (
    ws, v_username, v_email, v_display, v_job, v_role,
    v_manager.id, v_division, v_branch, v_unit, v_actor.id,
    app.now_ms(), app.now_ms()
  )
  returning p.* into v_person;

  perform app.audit(
    ws, v_actor.id, 'USER_CREATED', 'USER', v_person.id, v_person.display_name,
    jsonb_build_object(
      'username', v_person.username,
      'role', v_person.role,
      'displayName', v_person.display_name,
      'email', v_person.email,
      'division', app.unit_label(ws, v_division),
      'branch', app.unit_label(ws, v_branch),
      'unit', app.unit_label(ws, v_unit),
      'jobTitle', v_person.job_title,
      'manager', v_manager.username
    ),
    'grow'
  );
  return app.ok(jsonb_build_object(
    'person', app.person_detail(v_person, v_actor),
    'temporaryPassword', ''
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'create_person');
end
$$;

comment on function api.create_person(uuid, text) is
  'Adds a person to the workspace. The person is pending, and is an invitation to whoever holds the address at Google.';

-- ─── update_person ──────────────────────────────────────────────────────────

create function api.update_person(ws uuid, person_id uuid, body text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_body jsonb;
  v_person app.people;
  v_next app.people;
  v_manager app.people;
  v_facts jsonb := '{}'::jsonb;
  v_place_keys int;
  v_text text;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_body := app.json_object(body, 4000, array[
    'expectedUpdatedAt', 'displayName', 'email', 'divisionId', 'branchId',
    'unitId', 'jobTitle', 'managerId'
  ]);
  if jsonb_typeof(v_body -> 'expectedUpdatedAt') is distinct from 'string' then
    perform app.invalid('expectedUpdatedAt', 'Must be the updatedAt of the person as it was read.');
  end if;

  -- The usage row serialises the changes of a workspace's people, and with
  -- them the reporting line and the guard of the last super administrator.
  perform app.lock_usage(ws);
  v_person := app.person_in(ws, person_id, true);
  perform app.judge_account(v_actor, v_person, 'CHANGE_DETAILS');
  if app.iso(v_person.updated_at) <> v_body ->> 'expectedUpdatedAt' then
    perform app.refuse(
      'PERSON_CHANGED', 'Someone else has changed this person since this copy was read.'
    );
  end if;
  v_next := v_person;

  if v_body ? 'displayName' then
    v_text := app.text_of(v_body, 'displayName', 100, true);
    if v_text <> v_person.display_name then
      v_facts := v_facts || jsonb_build_object(
        'displayNameBefore', v_person.display_name, 'displayNameAfter', v_text
      );
      v_next.display_name := v_text;
    end if;
  end if;

  if v_body ? 'email' then
    v_text := lower(app.text_of(v_body, 'email', 254, true));
    if v_text !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
      perform app.invalid('email', 'Enter an e-mail address.');
    end if;
    if v_text <> v_person.email then
      -- An account holds this person by the address it accepted with.
      if v_person.user_id is not null then
        perform app.refuse(
          'PERSON_LINKED',
          'This person has accepted with a Google account. Unlink them before changing the address.'
        );
      end if;
      if exists (
        select 1 from app.people p
        where p.workspace_id = ws and p.email = v_text and p.id <> v_person.id
      ) then
        perform app.refuse(
          'PERSON_EMAIL_TAKEN', 'That e-mail address belongs to another person.',
          jsonb_build_object('field', 'email')
        );
      end if;
      v_facts := v_facts || jsonb_build_object(
        'emailBefore', v_person.email, 'emailAfter', v_text
      );
      v_next.email := v_text;
    end if;
  end if;

  if v_body ? 'jobTitle' then
    v_text := app.text_of(v_body, 'jobTitle', 100, false);
    if v_text is distinct from v_person.job_title then
      v_facts := v_facts || jsonb_build_object(
        'jobTitleBefore', v_person.job_title, 'jobTitleAfter', v_text
      );
      v_next.job_title := v_text;
    end if;
  end if;

  -- The place in the organisation is sent whole: all three, or none of them.
  v_place_keys := (v_body ? 'divisionId')::int + (v_body ? 'branchId')::int + (v_body ? 'unitId')::int;
  if v_place_keys not in (0, 3) then
    perform app.invalid('divisionId', 'Send the Division, Branch and Unit together.');
  end if;
  if v_place_keys = 3 then
    v_next.division_id := app.id_of(v_body, 'divisionId');
    v_next.branch_id := app.id_of(v_body, 'branchId');
    v_next.unit_id := app.id_of(v_body, 'unitId');
    if (v_next.division_id, v_next.branch_id, v_next.unit_id)
      is distinct from (v_person.division_id, v_person.branch_id, v_person.unit_id)
    then
      perform app.check_place(ws, v_next.division_id, v_next.branch_id, v_next.unit_id, v_person);
      if v_next.division_id is distinct from v_person.division_id then
        v_facts := v_facts || jsonb_build_object(
          'divisionBefore', app.unit_label(ws, v_person.division_id),
          'divisionAfter', app.unit_label(ws, v_next.division_id)
        );
      end if;
      if v_next.branch_id is distinct from v_person.branch_id then
        v_facts := v_facts || jsonb_build_object(
          'branchBefore', app.unit_label(ws, v_person.branch_id),
          'branchAfter', app.unit_label(ws, v_next.branch_id)
        );
      end if;
      if v_next.unit_id is distinct from v_person.unit_id then
        v_facts := v_facts || jsonb_build_object(
          'unitBefore', app.unit_label(ws, v_person.unit_id),
          'unitAfter', app.unit_label(ws, v_next.unit_id)
        );
      end if;
    end if;
  end if;

  if v_body ? 'managerId' then
    v_next.manager_id := app.id_of(v_body, 'managerId');
    if v_next.manager_id is distinct from v_person.manager_id then
      if v_next.manager_id is not null then
        v_manager := app.check_manager(ws, v_person.id, v_next.manager_id);
      end if;
      v_facts := v_facts || jsonb_build_object(
        'managerBefore', (
          select m.username from app.people m
          where m.workspace_id = ws and m.id = v_person.manager_id
        ),
        'managerAfter', v_manager.username
      );
    end if;
  end if;

  -- A save that changes nothing writes nothing.
  if v_next is not distinct from v_person then
    return app.ok(app.person_detail(v_person, v_actor));
  end if;

  update app.people p set
    display_name = v_next.display_name,
    email = v_next.email,
    job_title = v_next.job_title,
    division_id = v_next.division_id,
    branch_id = v_next.branch_id,
    unit_id = v_next.unit_id,
    manager_id = v_next.manager_id,
    updated_at = app.touched(v_person)
  where p.id = v_person.id
  returning p.* into v_next;

  perform app.audit(
    ws, v_actor.id, 'USER_CHANGED', 'USER', v_next.id, v_next.display_name, v_facts, 'light'
  );
  return app.ok(app.person_detail(v_next, v_actor));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'update_person');
end
$$;

comment on function api.update_person(uuid, uuid, text) is
  'Changes the details and the manager of a person. Only the fields sent are changed. The address of a person who has accepted cannot be changed.';

-- ─── set_role, deactivate_person, reactivate_person ─────────────────────────

create function api.set_role(ws uuid, person_id uuid, role text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_person app.people;
  v_role text;
  v_before text;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_role := set_role.role;
  if v_role is null or app.role_rank(v_role) is null then
    perform app.invalid('role', 'Must be one of the four roles.');
  end if;
  perform app.lock_usage(ws);
  v_person := app.person_in(ws, person_id, true);
  perform app.judge_account(v_actor, v_person, 'CHANGE_ROLE', v_role);
  if v_person.role = v_role then
    return app.ok(app.person_detail(v_person, v_actor));
  end if;
  if v_person.role = 'SUPER_ADMIN' and v_person.is_active
    and not app.another_super_admin(ws, v_person.id)
  then
    perform app.refuse(
      'LAST_SUPER_ADMIN', 'Another active super administrator must exist first.'
    );
  end if;
  v_before := v_person.role;
  update app.people p
  set role = v_role, updated_at = app.touched(v_person)
  where p.id = v_person.id
  returning p.* into v_person;
  perform app.audit(
    ws, v_actor.id, 'ROLE_CHANGED', 'USER', v_person.id, v_person.display_name,
    jsonb_build_object('roleBefore', v_before, 'roleAfter', v_role),
    'light'
  );
  return app.ok(app.person_detail(v_person, v_actor));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'set_role');
end
$$;

comment on function api.set_role(uuid, uuid, text) is
  'Changes the role of a person, never the caller''s own, and never leaving the workspace without an active super administrator.';

create function api.deactivate_person(ws uuid, person_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_person app.people;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  perform app.lock_usage(ws);
  v_person := app.person_in(ws, person_id, true);
  perform app.judge_account(v_actor, v_person, 'DEACTIVATE');
  if not v_person.is_active then
    return app.ok(app.person_detail(v_person, v_actor));
  end if;
  if v_person.role = 'SUPER_ADMIN' and not app.another_super_admin(ws, v_person.id) then
    perform app.refuse(
      'LAST_SUPER_ADMIN', 'Another active super administrator must exist first.'
    );
  end if;
  -- Deactivating does not unlink: the workspace is simply not offered to them.
  update app.people p
  set is_active = false, updated_at = app.touched(v_person)
  where p.id = v_person.id
  returning p.* into v_person;
  perform app.audit(
    ws, v_actor.id, 'USER_DEACTIVATED', 'USER', v_person.id, v_person.display_name,
    jsonb_build_object('isActiveBefore', true, 'isActiveAfter', false), 'light'
  );
  return app.ok(app.person_detail(v_person, v_actor));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'deactivate_person');
end
$$;

comment on function api.deactivate_person(uuid, uuid) is
  'Deactivates a person. Their account keeps its link but the workspace is no longer offered to it.';

create function api.reactivate_person(ws uuid, person_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_person app.people;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  perform app.lock_usage(ws);
  v_person := app.person_in(ws, person_id, true);
  perform app.judge_account(v_actor, v_person, 'REACTIVATE');
  if not v_person.is_active then
    update app.people p
    set is_active = true, updated_at = app.touched(v_person)
    where p.id = v_person.id
    returning p.* into v_person;
    perform app.audit(
      ws, v_actor.id, 'USER_REACTIVATED', 'USER', v_person.id, v_person.display_name,
      jsonb_build_object('isActiveBefore', false, 'isActiveAfter', true), 'light'
    );
  end if;
  return app.ok(jsonb_build_object(
    'person', app.person_detail(v_person, v_actor),
    'temporaryPassword', null
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'reactivate_person');
end
$$;

comment on function api.reactivate_person(uuid, uuid) is
  'Reactivates a person. There are no passwords, so none is issued.';

-- ─── unlink_person ──────────────────────────────────────────────────────────

create function api.unlink_person(ws uuid, person_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_person app.people;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  perform app.lock_usage(ws);
  v_person := app.person_in(ws, person_id, true);
  perform app.judge_account(v_actor, v_person, 'UNLINK');
  -- Sealing happens inside: every assignment of theirs in a run that has
  -- left draft stays with the departing Google account, whoever accepts next.
  perform app.detach_person(ws, v_person.id, 'MEMBERSHIP_UNLINKED', v_actor.id);
  return app.ok(app.person_detail(app.person_in(ws, person_id), v_actor));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'unlink_person');
end
$$;

comment on function api.unlink_person(uuid, uuid) is
  'Parts a person from the Google account that holds them, so that the address can be corrected and accepted afresh. Never hands over answers.';

-- ─── Kinds and grants ───────────────────────────────────────────────────────

insert into app.function_kinds (name, kind, max_body_bytes) values
  ('me', 'read', 8000),
  ('people', 'read', 8000),
  ('people_overview', 'read', 8000),
  ('person', 'read', 8000),
  ('create_person', 'write', 8000),
  ('update_person', 'write', 8000),
  ('set_role', 'write', 8000),
  ('deactivate_person', 'write', 8000),
  ('reactivate_person', 'write', 8000),
  ('unlink_person', 'write', 8000);

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function
  api.me(uuid),
  api.people(uuid, text),
  api.people_overview(uuid),
  api.person(uuid, uuid),
  api.create_person(uuid, text),
  api.update_person(uuid, uuid, text),
  api.set_role(uuid, uuid, text),
  api.deactivate_person(uuid, uuid),
  api.reactivate_person(uuid, uuid),
  api.unlink_person(uuid, uuid)
from public, anon, authenticated;

grant execute on function
  api.me(uuid),
  api.people(uuid, text),
  api.people_overview(uuid),
  api.person(uuid, uuid),
  api.create_person(uuid, text),
  api.update_person(uuid, uuid, text),
  api.set_role(uuid, uuid, text),
  api.deactivate_person(uuid, uuid),
  api.reactivate_person(uuid, uuid),
  api.unlink_person(uuid, uuid)
to authenticated;
