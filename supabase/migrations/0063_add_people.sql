-- Orbit platform, migration 0063: adding several people at once.
--
-- A super administrator (or an HR administrator) pastes a list of their staff
-- and managers. add_people takes the whole list in one call and adds all of
-- it or none of it:
--
--   * every row is held to what create_person holds one person to: the role
--     is one the caller may give, the address is an address and is new to the
--     workspace, the username is free;
--   * a manager is named by address, and may be a person of the same list or
--     an active person already in the workspace. A list in which people
--     manage one another in a circle is refused;
--   * what is wrong is said row by row, every wrong row at once, so that a
--     list is corrected in one go;
--   * the ceiling of the plan is counted once for the whole list, under the
--     lock of the usage row, and the bytes are charged once;
--   * the day's limit on people added by an account counts the rows. The gate
--     counts one for a call of create_person by its name; here the function
--     counts for itself, because only it knows how many rows there are.
--
-- Each person added is pending, and is an invitation to whoever holds the
-- address at Google, exactly as with create_person.

create function app.count_people_added(account uuid, rows_added int) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_plan app.plans := app.account_plan();
  v_held int;
begin
  -- The same counter and the same ceiling as the gate's for create_person.
  -- A refusal undoes the addition with the rest of the call, so the counter
  -- holds the people really added.
  insert into app.rate_days as d (user_id, day, people_added)
  values (account, app.today(), rows_added)
  on conflict (user_id, day) do update
  set people_added = d.people_added + excluded.people_added
  returning d.people_added into v_held;
  if v_held > v_plan.people_added_per_day then
    perform app.refuse(
      'RATE_LIMITED', 'Too many people added today.',
      jsonb_build_object(
        'limit', 'peopleAddedPerDay',
        'held', v_held - rows_added,
        'most', v_plan.people_added_per_day,
        'needed', rows_added
      )
    );
  end if;
end
$$;

comment on function app.count_people_added(uuid, int) is
  'Adds a number of people to what an account has added today, or refuses with RATE_LIMITED where that passes the day''s limit.';

create function app.username_from(email text) returns text
language plpgsql immutable
set search_path = ''
as $$
declare
  v_username text := left(
    regexp_replace(split_part(email, '@', 1), '[^A-Za-z0-9._-]', '-', 'g'), 64
  );
begin
  if char_length(v_username) < 3 then
    v_username := rpad(v_username, 3, '-');
  end if;
  return v_username;
end
$$;

comment on function app.username_from(text) is
  'A username made from an address: the part before the at sign, with what a username cannot hold replaced.';

create function api.add_people(ws uuid, body text) returns jsonb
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
    v_job := null; v_username := null; v_manager_email := null;
    begin
      v_row := v_list -> v_at;
      if jsonb_typeof(v_row) is distinct from 'object' then
        perform app.invalid('', 'Must be a person: a name, an address and a role.');
      end if;
      v_row := app.json_object(v_row::text, 100000, array[
        'displayName', 'email', 'role', 'managerEmail', 'jobTitle', 'username'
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
      added_by, created_at, updated_at
    ) values (
      ws, v_usernames[v_at], v_emails[v_at], v_displays[v_at], v_jobs[v_at], v_roles[v_at],
      v_actor.id, v_now, v_now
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
        'division', null,
        'branch', null,
        'unit', null,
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

comment on function api.add_people(uuid, text) is
  'Adds up to 50 people to the workspace in one call, each with a role and, by address, a manager from the list or from the workspace. All of the list or none of it: what is wrong is said row by row. Each person is pending, and is an invitation to whoever holds the address at Google.';

-- ─── Kinds and grants ───────────────────────────────────────────────────────

insert into app.function_kinds (name, kind, max_body_bytes) values
  ('add_people', 'write', 120000);

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function api.add_people(uuid, text) from public, anon, authenticated;
grant execute on function api.add_people(uuid, text) to authenticated;
