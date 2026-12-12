-- Orbit platform, migration 0092: a person's place is one entry.
--
-- A person holds one entry of the organisation list, at any level, or none.
-- The entries above it are read from the list, so nothing is stored twice.
-- Where three identifiers were sent (`divisionId`, `branchId`, `unitId`) one
-- is: `unitId`.

create function app.check_unit(ws uuid, unit_id uuid, held_id uuid default null) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_unit app.org_units;
begin
  -- An entry of this organisation; a retired one only where the person
  -- already holds it.
  if unit_id is null then
    return;
  end if;
  select o.* into v_unit from app.org_units o
  where o.workspace_id = ws and o.id = unit_id;
  if v_unit.id is null then
    perform app.refuse(
      'PERSON_ORG_NOT_VALID', 'Choose an entry from the organisation list.',
      jsonb_build_object('field', 'unitId')
    );
  end if;
  if not v_unit.is_active and held_id is distinct from unit_id then
    perform app.refuse(
      'PERSON_ORG_NOT_VALID',
      'That ' || (app.org_level_in(ws, v_unit.level_id)).singular || ' is retired.',
      jsonb_build_object('field', 'unitId')
    );
  end if;
end
$$;

comment on function app.check_unit(uuid, uuid, uuid) is
  'Refuses an entry that is not of the organisation, or a retired one newly chosen.';

create or replace function app.person_detail(p app.people, reader app.people) returns jsonb
language sql stable
set search_path = ''
as $$
  select app.person_summary(p) || jsonb_build_object(
    'place', app.unit_place(p.workspace_id, p.org_unit_id),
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

create or replace function api.people(ws uuid, filter text DEFAULT NULL::text)
returns jsonb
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
  v_unit uuid;
  v_manager uuid;
  v_attention boolean;
  v_total bigint;
  v_items jsonb;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  v_filter := app.json_object(coalesce(filter, '{}'), 2000, array[
    'page', 'pageSize', 'sort', 'direction', 'search', 'role', 'status',
    'unitId', 'managerId', 'reportingLineNeedsAttention'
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
  if v_sort not in ('displayName', 'username', 'unit') then
    perform app.invalid('sort', 'Must be displayName, username or unit.');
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
  v_unit := app.id_of(v_filter, 'unitId');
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
        when 'unit' then lower(coalesce(d.name, ''))
        else lower(p.display_name)
      end as sort_key
    from app.people p
    left join app.org_units d
      on d.workspace_id = p.workspace_id
      and d.id = app.name_unit(p.workspace_id, p.org_unit_id)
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
      -- An entry chosen finds the people who hold it or anything below it.
      and (v_unit is null or p.org_unit_id in (select app.unit_tree(ws, v_unit)))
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
create or replace function api.people_overview(ws uuid)
returns jsonb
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
    -- The whole list in the order it is shown, each entry with its level
    -- and its parent: what the filter and the place of a person offer.
    'units', (
      select coalesce(jsonb_agg(
        app.unit_ref(ws, o.id) || jsonb_build_object('parentId', o.parent_id)
        order by t.n
      ), '[]'::jsonb)
      from app.unit_order(ws) t
      join app.org_units o on o.workspace_id = ws and o.id = t.id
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
create or replace function api.create_person(ws uuid, body text)
returns jsonb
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
  v_unit uuid;
  v_manager_id uuid;
  v_manager app.people;
  v_person app.people;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_body := app.json_object(body, 4000, array[
    'username', 'displayName', 'email', 'role', 'unitId', 'jobTitle', 'managerId'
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
  perform app.check_unit(ws, v_unit);

  perform app.charge(ws, app.cost('person'), 'grow');
  insert into app.people as p (
    workspace_id, username, email, display_name, job_title, role,
    manager_id, org_unit_id, added_by,
    created_at, updated_at
  ) values (
    ws, v_username, v_email, v_display, v_job, v_role,
    v_manager.id, v_unit, v_actor.id,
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
create or replace function api.update_person(ws uuid, person_id uuid, body text)
returns jsonb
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
  v_text text;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_body := app.json_object(body, 4000, array[
    'expectedUpdatedAt', 'displayName', 'email', 'unitId', 'jobTitle', 'managerId'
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

  if v_body ? 'unitId' then
    v_next.org_unit_id := app.id_of(v_body, 'unitId');
    if v_next.org_unit_id is distinct from v_person.org_unit_id then
      perform app.check_unit(ws, v_next.org_unit_id, v_person.org_unit_id);
      v_facts := v_facts || jsonb_build_object(
        'unitBefore', app.unit_label(ws, v_person.org_unit_id),
        'unitAfter', app.unit_label(ws, v_next.org_unit_id)
      );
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
    org_unit_id = v_next.org_unit_id,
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
create or replace function api.add_people(ws uuid, body text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_body jsonb;
  v_plan app.plans;
  v_list jsonb;
  v_count int;
  v_held bigint;
  v_at int;
  v_other int;
  v_steps int;
  v_row jsonb;
  v_refusal jsonb;
  v_problem jsonb;
  v_problems jsonb := '[]'::jsonb;
  v_failed boolean[] := '{}';
  v_displays text[] := '{}';
  v_emails text[] := '{}';
  v_roles text[] := '{}';
  v_jobs text[] := '{}';
  v_usernames text[] := '{}';
  v_manager_emails text[] := '{}';
  v_manager_ids uuid[] := '{}';
  v_unit_ids uuid[] := '{}';
  v_unit uuid;
  v_unit_row app.org_units;
  v_ids uuid[] := '{}';
  v_display text;
  v_email text;
  v_role text;
  v_job text;
  v_username text;
  v_manager_email text;
  v_base text;
  v_suffix int;
  v_manager app.people;
  v_person app.people;
  v_now timestamptz;
  v_added jsonb := '[]'::jsonb;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  -- 50 people with every field at its longest, in letters of four bytes, are
  -- about 75,000 bytes.
  v_body := app.json_object(body, 100000, array['people']);
  v_list := v_body -> 'people';
  if jsonb_typeof(v_list) is distinct from 'array' then
    perform app.invalid('people', 'Must be a list of people.');
  end if;
  v_count := jsonb_array_length(v_list);
  if v_count not between 1 and 50 then
    perform app.invalid('people', 'Send 1 to 50 people at a time.');
  end if;

  -- The usage row is the lock of everything that grows the workspace; under
  -- it the people already there cannot change while the list is judged.
  perform app.lock_usage(ws);
  v_plan := app.plan_of(ws);

  -- 1. Each row by itself. The first thing wrong with a row is its problem.
  for v_at in 0 .. v_count - 1 loop
    v_display := null; v_email := null; v_role := null;
    v_job := null; v_username := null; v_manager_email := null; v_unit := null;
    begin
      v_row := v_list -> v_at;
      if jsonb_typeof(v_row) is distinct from 'object' then
        perform app.invalid('', 'Must be a person: a name, an address and a role.');
      end if;
      v_row := app.json_object(v_row::text, 100000, array[
        'displayName', 'email', 'role', 'managerEmail', 'jobTitle', 'username', 'unitId'
      ]);
      v_display := app.text_of(v_row, 'displayName', 100, true);
      v_email := lower(app.text_of(v_row, 'email', 254, true));
      if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
        perform app.invalid('email', 'Enter an e-mail address.');
      end if;
      v_role := app.text_of(v_row, 'role', 20, true);
      if app.role_rank(v_role) is null then
        perform app.invalid('role', 'Must be one of the four roles.');
      end if;
      v_job := app.text_of(v_row, 'jobTitle', 100, false);
      v_username := app.text_of(v_row, 'username', 64, false);
      if v_username is not null and v_username !~ '^[A-Za-z0-9._-]{3,64}$' then
        perform app.invalid('username', 'Use 3 to 64 letters, digits, full stops, hyphens or underscores.');
      end if;
      v_manager_email := lower(app.text_of(v_row, 'managerEmail', 254, false));
      v_unit := app.id_of(v_row, 'unitId');
      v_failed := v_failed || false;
    exception when sqlstate 'ORBIT' then
      v_refusal := sqlerrm::jsonb;
      v_problems := v_problems || jsonb_build_object(
        'row', v_at,
        'path', coalesce(v_refusal -> 'details' -> 'fields' -> 0 ->> 'path', ''),
        'code', v_refusal ->> 'code',
        'message', v_refusal ->> 'message'
      );
      v_failed := v_failed || true;
    end;
    -- Arrays are indexed from 1: row n of the list is element n + 1.
    v_displays := v_displays || v_display;
    v_emails := v_emails || v_email;
    v_roles := v_roles || v_role;
    v_jobs := v_jobs || v_job;
    v_usernames := v_usernames || v_username;
    v_manager_emails := v_manager_emails || v_manager_email;
    v_manager_ids := v_manager_ids || null::uuid;
    v_unit_ids := v_unit_ids || v_unit;
  end loop;

  -- 2. Each row against the caller, the workspace and the rest of the list.
  for v_at in 1 .. v_count loop
    continue when v_failed[v_at];
    v_problem := case
      when not app.manages(v_actor.role, v_roles[v_at]) then jsonb_build_object(
        'row', v_at - 1, 'path', 'role', 'code', 'ACCOUNT_NOT_MANAGEABLE',
        'message', 'Only a super administrator can give this role.')
      when exists (
        select 1 from app.people p
        where p.workspace_id = ws and p.email = v_emails[v_at]
      ) then jsonb_build_object(
        'row', v_at - 1, 'path', 'email', 'code', 'PERSON_EMAIL_TAKEN',
        'message', 'That e-mail address belongs to a person already here.')
      when array_position(v_emails, v_emails[v_at]) < v_at then jsonb_build_object(
        'row', v_at - 1, 'path', 'email', 'code', 'PERSON_EMAIL_TAKEN',
        'message', 'That e-mail address is in this list twice.')
      when v_usernames[v_at] is not null and exists (
        select 1 from app.people p
        where p.workspace_id = ws and lower(p.username) = lower(v_usernames[v_at])
      ) then jsonb_build_object(
        'row', v_at - 1, 'path', 'username', 'code', 'USERNAME_TAKEN',
        'message', 'That username is already in use.')
      when v_usernames[v_at] is not null and exists (
        select 1 from unnest(v_usernames) with ordinality as u(name, n)
        where u.n < v_at and lower(u.name) = lower(v_usernames[v_at])
      ) then jsonb_build_object(
        'row', v_at - 1, 'path', 'username', 'code', 'USERNAME_TAKEN',
        'message', 'That username is in this list twice.')
    end;
    if v_problem is not null then
      v_problems := v_problems || v_problem;
      v_failed[v_at] := true;
    end if;
  end loop;

  -- The place of each: an active entry of this organisation's list.
  for v_at in 1 .. v_count loop
    continue when v_failed[v_at] or v_unit_ids[v_at] is null;
    select o.* into v_unit_row from app.org_units o
    where o.workspace_id = ws and o.id = v_unit_ids[v_at];
    if v_unit_row.id is null or not v_unit_row.is_active then
      v_problems := v_problems || jsonb_build_object(
        'row', v_at - 1, 'path', 'unitId', 'code', 'PERSON_ORG_NOT_VALID',
        'message', 'Choose an active entry from the organisation list.');
      v_failed[v_at] := true;
    end if;
  end loop;

  -- 3. The managers. One of the list, or an active person already here.
  for v_at in 1 .. v_count loop
    continue when v_failed[v_at] or v_manager_emails[v_at] is null;
    if v_manager_emails[v_at] = v_emails[v_at] then
      v_problems := v_problems || jsonb_build_object(
        'row', v_at - 1, 'path', 'managerEmail', 'code', 'PERSON_MANAGER_LOOP',
        'message', 'A person cannot manage themselves.');
      continue;
    end if;
    v_other := array_position(v_emails, v_manager_emails[v_at]);
    if v_other is not null then
      -- Follow the line upwards through the list. People already here have
      -- no manager in the list, so a circle can only be made of its rows.
      v_steps := 0;
      while v_other is not null and v_other <> v_at and v_steps <= v_count loop
        v_steps := v_steps + 1;
        v_other := case when v_manager_emails[v_other] is not null
          then array_position(v_emails, v_manager_emails[v_other])
        end;
      end loop;
      if v_other = v_at then
        v_problems := v_problems || jsonb_build_object(
          'row', v_at - 1, 'path', 'managerEmail', 'code', 'PERSON_MANAGER_LOOP',
          'message', 'The managers of this list go round in a circle.');
      end if;
      continue;
    end if;
    select p.* into v_manager from app.people p
    where p.workspace_id = ws and p.email = v_manager_emails[v_at];
    if v_manager.id is null then
      v_problems := v_problems || jsonb_build_object(
        'row', v_at - 1, 'path', 'managerEmail', 'code', 'VALIDATION_FAILED',
        'message', 'Nobody here or in this list has that address.');
    elsif not v_manager.is_active then
      v_problems := v_problems || jsonb_build_object(
        'row', v_at - 1, 'path', 'managerEmail', 'code', 'PERSON_MANAGER_NOT_ACTIVE',
        'message', 'The manager named is deactivated.');
    else
      v_manager_ids[v_at] := v_manager.id;
    end if;
  end loop;

  if jsonb_array_length(v_problems) > 0 then
    perform app.refuse(
      'VALIDATION_FAILED', 'Some rows of the list cannot be added. Nobody was added.',
      jsonb_build_object('rows', (
        select jsonb_agg(p.item order by (p.item ->> 'row')::int)
        from jsonb_array_elements(v_problems) as p(item)
      ))
    );
  end if;

  -- 4. The ceilings, once for the whole list.
  select count(*) into v_held from app.people p where p.workspace_id = ws;
  if v_held + v_count > v_plan.max_people then
    perform app.refuse(
      'QUOTA_EXCEEDED', 'This would pass a limit of the plan.',
      jsonb_build_object(
        'limit', 'people', 'held', v_held, 'most', v_plan.max_people, 'needed', v_count
      )
    );
  end if;
  perform app.count_people_added(v_actor.user_id, v_count);

  -- 5. A username for whoever came without one: from the address, and made
  --    unique among the people here and the rest of the list.
  for v_at in 1 .. v_count loop
    continue when v_usernames[v_at] is not null;
    v_base := app.username_from(v_emails[v_at]);
    v_username := v_base;
    v_suffix := 1;
    while exists (
      select 1 from app.people p
      where p.workspace_id = ws and lower(p.username) = lower(v_username)
    ) or exists (
      select 1 from unnest(v_usernames) as u(name) where lower(u.name) = lower(v_username)
    ) loop
      v_suffix := v_suffix + 1;
      v_username := left(v_base, 64 - char_length('-' || v_suffix)) || '-' || v_suffix;
    end loop;
    v_usernames[v_at] := v_username;
  end loop;

  -- 6. The people, then their managers, then the trail.
  perform app.charge(ws, v_count * app.cost('person'), 'grow');
  v_now := app.now_ms();
  for v_at in 1 .. v_count loop
    insert into app.people as p (
      workspace_id, username, email, display_name, job_title, role,
      org_unit_id, added_by, created_at, updated_at
    ) values (
      ws, v_usernames[v_at], v_emails[v_at], v_displays[v_at], v_jobs[v_at], v_roles[v_at],
      v_unit_ids[v_at], v_actor.id, v_now, v_now
    )
    returning p.id into v_person.id;
    v_ids := v_ids || v_person.id;
  end loop;
  for v_at in 1 .. v_count loop
    continue when v_manager_emails[v_at] is null;
    if v_manager_ids[v_at] is null then
      v_manager_ids[v_at] := v_ids[array_position(v_emails, v_manager_emails[v_at])];
    end if;
    -- Judged above already; asked once more of the rule every other change
    -- of a manager goes through, now that the rows exist.
    v_manager := app.check_manager(ws, v_ids[v_at], v_manager_ids[v_at]);
    update app.people p set manager_id = v_manager.id
    where p.workspace_id = ws and p.id = v_ids[v_at];
  end loop;
  for v_at in 1 .. v_count loop
    select p.* into v_person from app.people p
    where p.workspace_id = ws and p.id = v_ids[v_at];
    perform app.audit(
      ws, v_actor.id, 'USER_CREATED', 'USER', v_person.id, v_person.display_name,
      jsonb_build_object(
        'username', v_person.username,
        'role', v_person.role,
        'displayName', v_person.display_name,
        'email', v_person.email,
        'unit', app.unit_label(ws, v_person.org_unit_id),
        'jobTitle', v_person.job_title,
        'manager', (
          select m.username from app.people m
          where m.workspace_id = ws and m.id = v_person.manager_id
        )
      ),
      'grow'
    );
    v_added := v_added || app.person_summary(v_person);
  end loop;
  return app.ok(jsonb_build_object('added', v_added));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'add_people');
end
$$;
create or replace function app.report_of(c app.cycles, ratee uuid)
returns jsonb
language sql
stable
set search_path = ''
set extra_float_digits = '1'
as $$
  select jsonb_build_object(
    'head', jsonb_build_object(
      'cycle', app.report_cycle(c),
      'ratee', jsonb_build_object(
        'id', p.id, 'displayName', p.display_name, 'jobTitle', p.job_title,
        'unit', app.unit_label(p.workspace_id, app.name_unit(p.workspace_id, p.org_unit_id)),
        -- The organisation's own word for the level of that entry.
        'unitLevel', (
          select l.singular from app.org_units u
          join app.org_levels l on l.id = u.level_id
          where u.workspace_id = p.workspace_id
            and u.id = app.name_unit(p.workspace_id, p.org_unit_id)
        )
      ),
      'resultsComputedAt', app.iso(c.results_computed_at),
      'resultsReleased', c.results_released,
      'recordedManager', (
        select jsonb_build_object('id', m.id, 'displayName', m.display_name)
        from app.people m where m.workspace_id = r.workspace_id and m.id = r.manager_at_close
      )
    ),
    'results', jsonb_build_object(
      'groups', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'raterGroupType', g.rater_group_type,
          'outcome', g.outcome,
          'responseCount', g.response_count,
          'attributedRater', (
            select jsonb_build_object('id', a.id, 'displayName', a.display_name)
            from app.people a
            where a.workspace_id = g.workspace_id and a.id = g.attributed_rater_id
          )
        ) order by array_position(
          array['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'], g.rater_group_type
        )), '[]'::jsonb)
        from app.result_groups g where g.cycle_id = c.id and g.ratee_id = r.person_id
      ),
      'cells', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'questionId', x.question_id,
          'raterGroupType', x.rater_group_type,
          'withheld', x.withheld,
          'answerCount', x.answer_count,
          'mean', x.mean,
          'median', x.median,
          'mode', x.mode,
          'ratingCounts', x.rating_counts,
          'optionCounts', x.option_counts,
          'comments', x.comments
        ) order by x.question_id, array_position(
          array['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'], x.rater_group_type
        )), '[]'::jsonb)
        from app.result_cells x where x.cycle_id = c.id and x.ratee_id = r.person_id
      )
    )
  )
  from app.cycle_ratees r
  join app.people p on p.workspace_id = r.workspace_id and p.id = r.person_id
  where r.cycle_id = c.id and r.person_id = ratee
$$;
create or replace function api.my_data(ws uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
set extra_float_digits = '1'
as $$
declare
  v_actor app.people;
begin
  -- A read: it works while the platform is read-only, and (by the gate) from
  -- anywhere. Everything is found by the caller's own person AND the
  -- caller's own Google subject, the way each thing is read elsewhere: a
  -- person row that passed from one account to another brings the later
  -- account nothing the earlier one wrote or was shown.
  v_actor := app.actor(ws, 'STAFF');
  return app.ok(jsonb_build_object(
    'format', 'orbit-my-data',
    'formatVersion', 2,
    'exportedAt', app.iso(app.now_ms()),
    'organisation', (
      select jsonb_build_object('name', w.name, 'slug', w.slug)
      from app.workspaces w where w.id = ws
    ),
    'person', jsonb_build_object(
      'id', v_actor.id,
      'username', v_actor.username,
      'email', v_actor.email,
      'displayName', v_actor.display_name,
      'jobTitle', v_actor.job_title,
      'role', v_actor.role,
      'isActive', v_actor.is_active,
      'manager', app.person_ref_of(ws, v_actor.manager_id),
      -- Their place, from the top down, in the organisation's own words.
      'place', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'level', (app.org_level_in(ws, u.level_id)).singular,
          'unit', app.unit_label(ws, u.id)
        ) order by u.depth desc), '[]'::jsonb)
        from app.unit_path(ws, v_actor.org_unit_id) u
      ),
      'acceptedAt', app.iso(v_actor.accepted_at),
      'createdAt', app.iso(v_actor.created_at)
    ),
    -- The reviews the caller wrote, saved or submitted: their own words
    -- about a colleague, which the colleague never sees under their name
    -- unless the group is an identified one.
    'answers', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'assignmentId', a.id,
        'cycle', app.cycle_ref(c),
        'ratee', app.person_ref_of(ws, a.ratee_id),
        'raterGroupType', a.rater_group_type,
        'status', a.status,
        'submittedAt', app.iso(a.submitted_at),
        'answers', (
          select coalesce(jsonb_agg(app.answer_json(r) order by r.question_id), '[]'::jsonb)
          from app.responses r where r.assignment_id = a.id
        )
      ) order by c.created_at, c.id, a.created_at, a.id), '[]'::jsonb)
      from app.assignments a
      join app.cycles c on c.id = a.cycle_id
      where a.workspace_id = ws and a.rater_id = v_actor.id
        and a.answerer_sub = v_actor.google_sub
    ),
    -- The reports about the caller that have been released to them: the
    -- stored, already withheld results, by the one function every report is
    -- read through. The conditions are those of report_cells for a reviewee.
    'reports', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'cycle', jsonb_build_object('id', c.id, 'name', c.name),
        'report', app.report_frame(c) || app.report_of(c, v_actor.id)
      ) order by c.closed_at, c.id), '[]'::jsonb)
      from app.cycle_ratees r
      join app.cycles c on c.id = r.cycle_id
      where r.workspace_id = ws and r.person_id = v_actor.id
        and r.ratee_sub = v_actor.google_sub
        and c.status in ('CLOSED', 'ARCHIVED')
        and c.results_released
        and c.results_status = 'COMPUTED'
        and c.results_computed_at is not null
    ),
    'requests', (
      select coalesce(jsonb_agg(app.request_json(q, false) order by q.made_at desc, q.id), '[]'::jsonb)
      from app.data_requests q
      where q.workspace_id = ws and q.person_id = v_actor.id
        and q.requester_sub = v_actor.google_sub
    ),
    -- What the caller's data was used for: each started run they were in.
    'uses', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'cycle', jsonb_build_object('id', c.id, 'name', c.name, 'status', c.status),
        'purpose', c.purpose,
        'asReviewer', exists (
          select 1 from app.assignments a where a.cycle_id = c.id and a.rater_id = v_actor.id
        ),
        'asReviewee', exists (
          select 1 from app.cycle_ratees r where r.cycle_id = c.id and r.person_id = v_actor.id
        ),
        'noticeSeenAt', app.iso(app.notice_seen_by(c, v_actor.id))
      ) order by c.created_at, c.id), '[]'::jsonb)
      from app.cycles c
      where c.workspace_id = ws and c.status <> 'DRAFT' and (
        exists (select 1 from app.assignments a where a.cycle_id = c.id and a.rater_id = v_actor.id)
        or exists (
          select 1 from app.cycle_ratees r where r.cycle_id = c.id and r.person_id = v_actor.id
        )
      )
    )
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'my_data');
end
$$;
create or replace function app.retire_due(most integer DEFAULT 3)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_most int := least(greatest(coalesce(most, 3), 0), 50);
  v_cycle app.cycles;
  v_request app.data_requests;
  v_person app.people;
  v_bytes bigint;
  v_assignments bigint;
  v_cycles int := 0;
  v_requests int := 0;
  v_people int := 0;
begin
  -- 1. Closed runs past their organisation's period, the oldest first. A run
  --    another call holds is left for the next sweep. Lock order as
  --    everywhere: the run's row, then the usage row.
  for v_cycle in
    select c.* from app.cycles c
    where c.status in ('CLOSED', 'ARCHIVED')
      and c.closed_at + make_interval(months => app.cycle_retention(c)) < now()
      and app.hold_of(c.workspace_id, c.id) is null
    order by c.closed_at, c.id
    limit v_most
    for update of c skip locked
  loop
    perform app.lock_usage(v_cycle.workspace_id);
    v_bytes := app.cycle_bytes(v_cycle);
    select count(*) into v_assignments from app.assignments a where a.cycle_id = v_cycle.id;
    delete from app.cycles c where c.id = v_cycle.id;
    perform app.credit(v_cycle.workspace_id, v_bytes);
    perform app.audit_system(
      v_cycle.workspace_id, 'CYCLE_RETIRED', 'CYCLE', v_cycle.id, v_cycle.name,
      jsonb_build_object(
        'closedAt', app.iso(v_cycle.closed_at),
        'retentionMonths', app.cycle_retention(v_cycle),
        'assignments', v_assignments, 'bytesGivenBack', v_bytes
      )
    );
    v_cycles := v_cycles + 1;
  end loop;

  -- 2. Requests closed longer ago than the period.
  for v_request in
    select q.* from app.data_requests q
    where q.status <> 'OPEN'
      and q.closed_at + make_interval(months => app.retention_months(q.workspace_id)) < now()
      and (q.keep_until is null or q.keep_until < app.today())
    order by q.closed_at, q.id
    limit 20
    for update of q skip locked
  loop
    perform app.lock_usage(v_request.workspace_id);
    delete from app.data_requests q where q.id = v_request.id;
    perform app.credit(v_request.workspace_id, app.request_bytes(v_request));
    v_requests := v_requests + 1;
  end loop;

  -- 3. People who are in nothing any more: deactivated for longer than the
  --    period, or invited 180 days ago and never joined. updated_at moves
  --    with every change to a person, so this is never early.
  for v_person in
    select p.* from app.people p
    where p.forgotten_at is null
      and (
        (not p.is_active
          and p.updated_at < now() - make_interval(months => app.retention_months(p.workspace_id)))
        or (p.is_active and p.user_id is null
          and p.created_at < now() - interval '180 days'
          and p.updated_at < now() - interval '180 days')
      )
      and not exists (
        select 1 from app.cycle_ratees r
        where r.workspace_id = p.workspace_id
          and (r.person_id = p.id or r.manager_at_close = p.id)
      )
      and not exists (
        select 1 from app.assignments a
        where a.workspace_id = p.workspace_id and a.rater_id = p.id
      )
      and not exists (
        select 1 from app.data_requests q
        where q.workspace_id = p.workspace_id and q.person_id = p.id
      )
      and not app.deletion_held(p.workspace_id)
    order by p.updated_at, p.id
    limit 20
    for update of p skip locked
  loop
    perform app.lock_usage(v_person.workspace_id);
    delete from app.declined_invitations d where d.person_id = v_person.id;
    update app.people p
    set username = 'removed-' || replace(p.id::text, '-', ''),
        email = 'removed-' || replace(p.id::text, '-', '') || '@removed.invalid',
        display_name = 'Former member',
        job_title = null, manager_id = null,
        org_unit_id = null,
        user_id = null, is_active = false,
        forgotten_at = app.now_ms(),
        updated_at = greatest(app.now_ms(), p.updated_at + interval '1 millisecond')
    where p.id = v_person.id;
    -- The trail of the organisation is emptied of them as well: the rows
    -- about the person keep what was done and when, and lose the label and
    -- the facts, which is where a name, a username or an address was written.
    perform set_config('app.forgetting', v_person.id::text, true);
    with emptied as (
      select a.id, octet_length(a.facts::text) as bytes
      from app.audit_logs a
      where a.workspace_id = v_person.workspace_id
        and (
          a.entity_id = v_person.id::text
          or a.entity_label in (v_person.display_name, v_person.username, v_person.email)
          or position(lower(v_person.email) in lower(a.facts::text)) > 0
          or position(v_person.username in a.facts::text) > 0
          or position(to_jsonb(v_person.display_name)::text in a.facts::text) > 0
        )
    ), done as (
      update app.audit_logs a
      set entity_label = null, facts = '{}'::jsonb
      from emptied e where a.id = e.id
      returning e.bytes
    )
    select coalesce(sum(d.bytes - octet_length('{}')), 0) into v_bytes from done d;
    perform set_config('app.forgetting', '', true);
    perform app.credit(v_person.workspace_id, v_bytes);
    -- The row of the trail says that it happened, and holds no name.
    perform app.audit_system(
      v_person.workspace_id, 'PERSON_FORGOTTEN', 'USER', v_person.id, null,
      jsonb_build_object(
        'reason', case when v_person.is_active then 'NEVER_JOINED' else 'DEACTIVATED' end
      )
    );
    v_people := v_people + 1;
  end loop;

  return jsonb_build_object('cycles', v_cycles, 'requests', v_requests, 'people', v_people);
end
$$;
create or replace function app.counted_bytes(ws uuid)
returns bigint
language plpgsql
stable
set search_path = ''
as $$
declare
  v_total bigint := 0;
begin
  select v_total + count(*) * app.cost('person') into v_total
  from app.people p where p.workspace_id = ws;
  select v_total + count(*) * app.cost('org_unit') into v_total
  from app.org_units o where o.workspace_id = ws;
  -- A level is counted as an entry is.
  select v_total + count(*) * app.cost('org_unit') into v_total
  from app.org_levels l where l.workspace_id = ws;
  select v_total + coalesce(sum(octet_length(s.site::text)), 0) into v_total
  from app.workspace_settings s where s.workspace_id = ws;
  select v_total + coalesce(sum(octet_length(l.png)), 0) into v_total
  from app.workspace_logos l where l.workspace_id = ws;
  select v_total + coalesce(sum(app.cost('audit') + octet_length(a.facts::text)), 0) into v_total
  from app.audit_logs a where a.workspace_id = ws;
  select v_total + coalesce(sum(
    app.cost('survey') + coalesce(octet_length(s.draft::text), 0)
  ), 0) into v_total
  from app.surveys s where s.workspace_id = ws;
  select v_total + coalesce(sum(
    app.cost('survey_version') + octet_length(v.canonical_text)
  ), 0) into v_total
  from app.survey_versions v where v.workspace_id = ws;
  select v_total + coalesce(sum(
    app.cost('report_template') + coalesce(octet_length(t.draft_text), 0)
  ), 0) into v_total
  from app.report_templates t where t.workspace_id = ws;
  select v_total + coalesce(sum(
    app.cost('report_template_version') + octet_length(v.definition_text)
  ), 0) into v_total
  from app.report_template_versions v where v.workspace_id = ws;
  select v_total + coalesce(sum(
    app.cost('cycle') + coalesce(octet_length(c.description), 0)
  ), 0) into v_total
  from app.cycles c where c.workspace_id = ws;
  select v_total + count(*) * app.cost('rater_group') into v_total
  from app.cycle_rater_groups g where g.workspace_id = ws;
  select v_total + count(*) * app.cost('ratee') into v_total
  from app.cycle_ratees r where r.workspace_id = ws;
  select v_total + count(*) * app.cost('assignment') into v_total
  from app.assignments a where a.workspace_id = ws;
  select v_total + coalesce(sum(app.review_bytes(c.id) + app.result_bytes(c.id)), 0) into v_total
  from app.cycles c where c.workspace_id = ws;
  select v_total + coalesce(sum(app.request_bytes(q)), 0) into v_total
  from app.data_requests q where q.workspace_id = ws;
  return v_total;
end
$$;

comment on function api.people_overview(uuid) is
  'What the people pages need about the directory as a whole: counts, the organisation list and the roles the reader may give.';

revoke all on all functions in schema app from public, anon, authenticated;
