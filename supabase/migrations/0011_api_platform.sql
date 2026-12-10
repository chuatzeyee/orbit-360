-- Orbit platform, migration 0011: the functions of the platform itself.
--
-- Every function of api has the same shape. The body is one block; a refusal
-- is raised inside it through app.refuse and caught by the block's handler,
-- which returns it as the answer with its HTTP status (0002). Nothing is
-- assigned in a declaration that could refuse, because a block's handler does
-- not cover its own declarations.
--
-- These functions take no workspace or decide access for themselves. Each
-- acts on the caller only: who that is comes from app.caller(), never from an
-- argument.

-- ─── Helpers ────────────────────────────────────────────────────────────────

create function app.platform_full() returns boolean
language sql stable
set search_path = ''
as $$
  select (select count(*) from app.workspaces) >= s.max_workspaces
      or s.db_bytes > s.db_soft_limit_mb::bigint * 1048576
      or app.committed_mb() > s.db_soft_limit_mb
  from app.platform_settings s
  where s.id
$$;

comment on function app.platform_full() is
  'Whether the platform takes no new workspace: the count is reached, or the measured or the committed size is over the soft limit.';

create function app.membership_count(account uuid) returns bigint
language sql stable
set search_path = ''
as $$
  select count(*) from app.people p where p.user_id = account
$$;

create function app.sub_hash(google_sub text) returns text
language sql immutable
set search_path = ''
as $$
  select encode(sha256(convert_to('orbit:' || google_sub, 'UTF8')), 'hex')
$$;

comment on function app.sub_hash(text) is
  'A Google subject as the platform''s own audit rows keep it: a digest, so that a count survives the account without the subject being kept in the clear.';

create function app.creation_refusal(v_caller app.caller_t) returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  v_settings app.platform_settings := app.settings();
  v_plan app.plans := app.account_plan();
  v_count bigint;
begin
  -- Why this account may not create a workspace now, or null. Read by
  -- session() to say so beforehand and by create_workspace to refuse.
  if not v_caller.email_verified then
    return jsonb_build_object(
      'code', 'EMAIL_NOT_VERIFIED',
      'message', 'Google has not verified the address of this account.'
    );
  end if;
  if v_settings.read_only then
    return jsonb_build_object(
      'code', 'SERVICE_UNAVAILABLE',
      'message', 'Orbit is in read-only mode for the moment. Nothing can be changed.',
      'details', jsonb_build_object('reason', 'READ_ONLY')
    );
  end if;
  if not v_settings.workspace_creation_open then
    return jsonb_build_object(
      'code', 'SERVICE_UNAVAILABLE',
      'message', 'New workspaces are not being taken at the moment.',
      'details', jsonb_build_object('reason', 'CREATION_CLOSED')
    );
  end if;
  if v_settings.preview and not exists (
    select 1 from app.preview_addresses a where a.email = v_caller.email
  ) then
    return jsonb_build_object(
      'code', 'PREVIEW_ONLY',
      'message', 'This is a preview instance. Only listed addresses can create a workspace.'
    );
  end if;
  select count(*) into v_count
  from app.workspaces w where w.created_by_sub = v_caller.google_sub;
  if v_count >= v_plan.max_workspaces_owned then
    return jsonb_build_object(
      'code', 'QUOTA_EXCEEDED',
      'message', 'This account already has as many workspaces as it may create.',
      'details', jsonb_build_object(
        'limit', 'workspacesOwned', 'held', v_count, 'most', v_plan.max_workspaces_owned
      )
    );
  end if;
  select count(*) into v_count
  from app.audit_logs a
  where a.workspace_id is null
    and a.action = 'WORKSPACE_CREATED'
    and a.at > now() - interval '30 days'
    and a.facts ->> 'subHash' = app.sub_hash(v_caller.google_sub);
  if v_count >= v_plan.max_workspaces_created_30d then
    return jsonb_build_object(
      'code', 'QUOTA_EXCEEDED',
      'message', 'This account has created as many workspaces as it may in 30 days.',
      'details', jsonb_build_object(
        'limit', 'workspacesCreated30Days', 'held', v_count,
        'most', v_plan.max_workspaces_created_30d
      )
    );
  end if;
  v_count := app.membership_count(v_caller.user_id);
  if v_count >= v_plan.max_memberships then
    return jsonb_build_object(
      'code', 'QUOTA_EXCEEDED',
      'message', 'This account is in as many workspaces as it may be.',
      'details', jsonb_build_object(
        'limit', 'memberships', 'held', v_count, 'most', v_plan.max_memberships
      )
    );
  end if;
  select count(*) into v_count
  from app.audit_logs a
  where a.workspace_id is null
    and a.action = 'WORKSPACE_CREATED'
    and a.at > now() - interval '1 day';
  if v_count >= v_settings.max_workspaces_per_day or app.platform_full() then
    return jsonb_build_object(
      'code', 'PLATFORM_FULL',
      'message', 'Orbit is taking no new workspaces at the moment.'
    );
  end if;
  return null;
end
$$;

comment on function app.creation_refusal(app.caller_t) is
  'Why the caller may not create a workspace now, as the parts of a refusal, or null where they may.';

create function app.invitation_rows(v_caller app.caller_t, include_declined boolean)
returns jsonb
language sql stable
set search_path = ''
as $$
  -- The pending, active people whose address is the caller's verified one, in
  -- workspaces that are not suspended: oldest first, at most 20. An
  -- unverified address matches nothing, because it is null here.
  select coalesce(jsonb_agg(i.item order by i.created_at, i.id), '[]'::jsonb)
  from (
    select p.id, p.created_at, jsonb_build_object(
      'id', p.id,
      'workspaceName', w.name,
      'role', p.role,
      'invitedByEmail', (
        select b.email from app.people b
        where b.workspace_id = p.workspace_id and b.id = p.added_by and b.user_id is not null
      ),
      'addedAt', app.iso(p.created_at),
      'declined', d.person_id is not null
    ) as item
    from app.people p
    join app.workspaces w on w.id = p.workspace_id
    left join app.declined_invitations d
      on d.person_id = p.id and d.google_sub = v_caller.google_sub
    where p.email = v_caller.email
      and p.user_id is null
      and p.is_active
      and w.suspended_at is null
      and (include_declined or d.person_id is null)
    order by p.created_at, p.id
    limit 20
  ) i
$$;

comment on function app.invitation_rows(app.caller_t, boolean) is
  'The invitations waiting for the caller: workspace name as plain text, the role offered and who added them. No logo, no policy.';

create function app.invitation_for(v_caller app.caller_t, invitation_id uuid)
returns app.people
language plpgsql
set search_path = ''
as $$
declare
  v_person app.people;
begin
  -- The identifier is the pending person's. It is honoured only while that
  -- row is pending, active, in a workspace that is not suspended, and its
  -- address equals the caller's verified address. Anything else is the same
  -- NOT_FOUND. The row is locked for the caller.
  select p.* into v_person
  from app.people p
  join app.workspaces w on w.id = p.workspace_id
  where p.id = invitation_id
    and p.email = v_caller.email
    and p.user_id is null
    and p.is_active
    and w.suspended_at is null
  for update of p;
  if not found then
    perform app.refuse('NOT_FOUND', 'There is no such invitation.');
  end if;
  return v_person;
end
$$;

create function app.forget_account(account uuid, google_sub text) returns void
language plpgsql
set search_path = ''
as $$
begin
  -- What goes with an account besides its memberships. The package that
  -- brings answering replaces this to delete answers saved but not submitted.
  delete from app.declined_invitations d where d.google_sub = forget_account.google_sub;
  delete from app.rate_minutes m where m.user_id = account;
  delete from app.rate_days r where r.user_id = account;
end
$$;

comment on function app.forget_account(uuid, text) is
  'Removes what belongs to an account alone when it is deleted.';

create function app.drop_workspace(ws uuid, reason text) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_usage app.workspace_usage;
  v_people bigint;
begin
  v_usage := app.lock_usage(ws);
  select count(*) into v_people from app.people p where p.workspace_id = ws;
  delete from app.workspaces w where w.id = ws;
  -- Counts only: the platform's own record keeps no name of a workspace that
  -- is gone.
  perform app.platform_audit(
    'WORKSPACE_DELETED', 'WORKSPACE', ws, null,
    jsonb_build_object(
      'reason', reason,
      'people', v_people,
      'usedBytes', v_usage.used_bytes,
      'auditRows', v_usage.audit_seq
    )
  );
end
$$;

comment on function app.drop_workspace(uuid, text) is
  'Deletes a workspace and everything in it by cascade, and writes one audit row of the platform with counts.';

-- ─── platform_status ────────────────────────────────────────────────────────

create function api.platform_status() returns jsonb
language plpgsql stable
security definer
set search_path = ''
as $$
declare
  v_settings app.platform_settings;
begin
  -- The only function anon may execute. One row read; nothing of any
  -- workspace. Stable, so a GET is answered from a read-only transaction and
  -- may be kept for a minute by whoever asked.
  v_settings := app.settings();
  perform set_config(
    'response.headers', '[{"Cache-Control": "public, max-age=60"}]', true
  );
  return jsonb_build_object(
    'open', v_settings.workspace_creation_open,
    'readOnly', v_settings.read_only,
    'preview', v_settings.preview,
    'full', app.platform_full(),
    'notice', v_settings.notice
  );
end
$$;

comment on function api.platform_status() is
  'Whether the platform is open, read-only, a preview or full, and the operator''s notice. Public.';

-- ─── session ────────────────────────────────────────────────────────────────

create function api.session() returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller app.caller_t;
  v_refusal jsonb;
begin
  -- Reads only. Nothing is bound at sign-in.
  v_caller := app.caller();
  v_refusal := app.creation_refusal(v_caller);
  return app.ok(jsonb_build_object(
    'email', v_caller.email,
    'emailVerified', v_caller.email_verified,
    'displayName', v_caller.display_name,
    'memberships', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', w.id,
        'name', w.name,
        'role', p.role,
        'suspended', w.suspended_at is not null
      ) order by lower(w.name), w.id), '[]'::jsonb)
      from app.people p
      join app.workspaces w on w.id = p.workspace_id
      where p.user_id = v_caller.user_id
        and p.google_sub = v_caller.google_sub
        and p.is_active
    ),
    'invitations', app.invitation_rows(v_caller, false),
    'declinedCount', (
      select count(*)
      from app.declined_invitations d
      join app.people p on p.id = d.person_id
      join app.workspaces w on w.id = p.workspace_id
      where d.google_sub = v_caller.google_sub
        and p.email = v_caller.email
        and p.user_id is null
        and p.is_active
        and w.suspended_at is null
    ),
    'canCreateWorkspace', v_refusal is null,
    'cannotCreateReason', v_refusal ->> 'code'
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'session');
end
$$;

comment on function api.session() is
  'The signed-in account: its verified address, the workspaces it is a member of, the invitations waiting, and whether it may create a workspace.';

-- ─── invitations ────────────────────────────────────────────────────────────

create function api.invitations(include_declined boolean default false) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller app.caller_t;
begin
  v_caller := app.caller();
  return app.ok(jsonb_build_object(
    'items', app.invitation_rows(v_caller, coalesce(include_declined, false))
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'invitations');
end
$$;

comment on function api.invitations(boolean) is
  'The invitations waiting for the caller, with those declined earlier when asked.';

create function api.accept_invitation(invitation_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller app.caller_t;
  v_plan app.plans;
  v_person app.people;
  v_name text;
begin
  v_caller := app.caller();
  perform app.writable();
  v_person := app.invitation_for(v_caller, invitation_id);
  if exists (
    select 1 from app.people p
    where p.workspace_id = v_person.workspace_id
      and (p.user_id = v_caller.user_id or p.google_sub = v_caller.google_sub)
  ) then
    perform app.refuse(
      'CONFLICT', 'This account is already a member of that workspace.'
    );
  end if;
  v_plan := app.account_plan();
  perform app.limit_reached(
    'memberships', app.membership_count(v_caller.user_id), v_plan.max_memberships
  );

  update app.people p
  set user_id = v_caller.user_id,
      google_sub = v_caller.google_sub,
      accepted_at = now(),
      updated_at = greatest(app.now_ms(), p.updated_at + interval '1 millisecond')
  where p.id = v_person.id;
  delete from app.declined_invitations d
  where d.person_id = v_person.id and d.google_sub = v_caller.google_sub;
  perform app.audit(
    v_person.workspace_id, v_person.id, 'MEMBERSHIP_ACCEPTED',
    'USER', v_person.id, v_person.display_name, null, 'light'
  );
  select w.name into v_name from app.workspaces w where w.id = v_person.workspace_id;
  return app.ok(jsonb_build_object(
    'id', v_person.workspace_id, 'name', v_name, 'role', v_person.role
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'accept_invitation');
end
$$;

comment on function api.accept_invitation(uuid) is
  'Binds the caller''s Google account to the pending person who was invited by the caller''s verified address. The only moment a workspace learns that an address uses Orbit.';

create function api.decline_invitation(invitation_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller app.caller_t;
  v_person app.people;
begin
  v_caller := app.caller();
  perform app.writable();
  v_person := app.invitation_for(v_caller, invitation_id);
  -- Nothing changes in the workspace and no audit row is written there.
  insert into app.declined_invitations (google_sub, person_id)
  values (v_caller.google_sub, v_person.id)
  on conflict do nothing;
  return app.ok(jsonb_build_object('declined', true));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'decline_invitation');
end
$$;

comment on function api.decline_invitation(uuid) is
  'Hides an invitation from the caller for good. Invisible to the workspace.';

-- ─── create_workspace ───────────────────────────────────────────────────────

create function api.create_workspace(name text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller app.caller_t;
  v_refusal jsonb;
  v_name text;
  v_ws uuid;
  v_person uuid;
  v_site jsonb;
  v_username text;
  v_display text;
begin
  v_caller := app.caller();
  v_name := btrim(coalesce(create_workspace.name, ''));
  if octet_length(v_name) > 400
    or char_length(v_name) not between 1 and 80
    or not app.one_line(v_name)
  then
    perform app.refuse(
      'VALIDATION_FAILED', 'Enter a name of 1 to 80 characters on one line.',
      jsonb_build_object('fields', jsonb_build_array(jsonb_build_object(
        'path', 'name', 'message', 'Must be 1 to 80 characters on one line.'
      )))
    );
  end if;

  -- One creation at a time, so that the counts below cannot be raced.
  perform 1 from app.platform_settings s where s.id for update;
  perform app.measure();
  v_refusal := app.creation_refusal(v_caller);
  if v_refusal is not null then
    perform app.refuse(
      v_refusal ->> 'code', v_refusal ->> 'message', v_refusal -> 'details'
    );
  end if;

  insert into app.workspaces as w (name, created_by, created_by_sub)
  values (v_name, v_caller.user_id, v_caller.google_sub)
  returning w.id into v_ws;
  insert into app.workspace_usage (workspace_id) values (v_ws);

  v_site := app.default_site(v_name);
  insert into app.workspace_settings (workspace_id, site) values (v_ws, v_site);
  perform app.charge(v_ws, octet_length(v_site::text), 'grow');

  -- The creator is the first super administrator, accepted, with their subject.
  v_username := left(
    regexp_replace(split_part(v_caller.email, '@', 1), '[^A-Za-z0-9._-]', '-', 'g'), 64
  );
  if char_length(v_username) < 3 then
    v_username := rpad(v_username, 3, '-');
  end if;
  v_display := coalesce(
    case when app.one_line(v_caller.display_name) then v_caller.display_name end,
    left(v_username, 100)
  );
  insert into app.people as p (
    workspace_id, username, email, display_name, role,
    user_id, google_sub, accepted_at
  ) values (
    v_ws, v_username, v_caller.email, v_display, 'SUPER_ADMIN',
    v_caller.user_id, v_caller.google_sub, now()
  )
  returning p.id into v_person;
  perform app.charge(v_ws, app.cost('person'), 'grow');

  perform app.audit(
    v_ws, v_person, 'WORKSPACE_CREATED', 'WORKSPACE', v_ws, v_name, null, 'grow'
  );
  perform app.platform_audit(
    'WORKSPACE_CREATED', 'WORKSPACE', v_ws, null,
    jsonb_build_object('subHash', app.sub_hash(v_caller.google_sub))
  );
  return app.ok(jsonb_build_object('id', v_ws, 'name', v_name, 'role', 'SUPER_ADMIN'));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'create_workspace');
end
$$;

comment on function api.create_workspace(text) is
  'Creates a workspace with the caller as its first super administrator. Needs a verified address, and in preview a listed one.';

-- ─── leave_workspace ────────────────────────────────────────────────────────

create function api.leave_workspace(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'STAFF', true);
  perform app.lock_usage(ws);
  if v_actor.role = 'SUPER_ADMIN' and not app.another_super_admin(ws, v_actor.id, true) then
    perform app.refuse(
      'LAST_SUPER_ADMIN',
      'Another active super administrator who has accepted must exist first.'
    );
  end if;
  perform app.detach_person(ws, v_actor.id, 'MEMBERSHIP_LEFT', v_actor.id);
  return app.ok(jsonb_build_object('left', true));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'leave_workspace');
end
$$;

comment on function api.leave_workspace(uuid) is
  'Parts the caller''s account from their person in the workspace. Refused for the only super administrator who has accepted.';

-- ─── delete_workspace ───────────────────────────────────────────────────────

create function api.delete_workspace(ws uuid, confirm_name text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_name text;
begin
  v_actor := app.actor(ws, 'SUPER_ADMIN', true);
  select w.name into v_name from app.workspaces w where w.id = ws;
  if confirm_name is null or octet_length(confirm_name) > 400 or btrim(confirm_name) <> v_name then
    perform app.refuse(
      'VALIDATION_FAILED', 'Type the name of the workspace exactly to delete it.',
      jsonb_build_object('fields', jsonb_build_array(jsonb_build_object(
        'path', 'confirmName', 'message', 'Must be the name of the workspace.'
      )))
    );
  end if;
  perform app.drop_workspace(ws, 'DELETED_BY_OWNER');
  return app.ok(jsonb_build_object('deleted', true));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'delete_workspace');
end
$$;

comment on function api.delete_workspace(uuid, text) is
  'Deletes the workspace and everything in it. The name must be typed.';

-- ─── delete_my_account ──────────────────────────────────────────────────────

create function api.delete_my_account() returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller app.caller_t;
  v_person app.people;
  v_others bigint;
begin
  v_caller := app.caller();
  perform app.writable();

  for v_person in
    select p.* from app.people p
    where p.user_id = v_caller.user_id
    order by p.workspace_id
    for update
  loop
    select count(*) into v_others
    from app.people o
    where o.workspace_id = v_person.workspace_id and o.id <> v_person.id;
    if v_others = 0 then
      -- Nobody else is in it: the workspace goes with its only person.
      perform app.drop_workspace(v_person.workspace_id, 'ACCOUNT_DELETED');
    elsif v_person.role = 'SUPER_ADMIN' and v_person.is_active
      and not app.another_super_admin(v_person.workspace_id, v_person.id, true)
    then
      perform app.refuse(
        'LAST_SUPER_ADMIN',
        'You are the only super administrator of a workspace that has other people. Hand it over or delete it first.',
        jsonb_build_object('workspaceId', v_person.workspace_id)
      );
    else
      perform app.detach_person(
        v_person.workspace_id, v_person.id, 'MEMBERSHIP_LEFT', v_person.id,
        jsonb_build_object('reason', 'ACCOUNT_DELETED')
      );
    end if;
  end loop;

  perform app.forget_account(v_caller.user_id, v_caller.google_sub);
  delete from auth.users u where u.id = v_caller.user_id;
  return jsonb_build_object('deleted', true);
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'delete_my_account');
end
$$;

comment on function api.delete_my_account() is
  'Deletes the caller''s account: parts it from every person it holds, deletes a workspace it alone is in, and removes the account. Refused while it is the only super administrator of a workspace with other people.';

-- ─── Kinds and grants ───────────────────────────────────────────────────────

insert into app.function_kinds (name, kind, max_body_bytes) values
  ('platform_status', 'read', 8000),
  ('session', 'read', 8000),
  ('invitations', 'read', 8000),
  ('accept_invitation', 'write', 8000),
  ('decline_invitation', 'write', 8000),
  ('create_workspace', 'create', 8000),
  ('leave_workspace', 'write', 8000),
  ('delete_workspace', 'write', 8000),
  ('delete_my_account', 'write', 8000);

-- New functions are executable by PUBLIC until that is taken away. In app
-- nobody but the owner executes anything; in api each function is granted by
-- name, and anon is granted exactly one.
revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function
  api.platform_status(),
  api.session(),
  api.invitations(boolean),
  api.accept_invitation(uuid),
  api.decline_invitation(uuid),
  api.create_workspace(text),
  api.leave_workspace(uuid),
  api.delete_workspace(uuid, text),
  api.delete_my_account()
from public, anon, authenticated;

grant execute on function api.platform_status() to anon, authenticated;
grant execute on function
  api.session(),
  api.invitations(boolean),
  api.accept_invitation(uuid),
  api.decline_invitation(uuid),
  api.create_workspace(text),
  api.leave_workspace(uuid),
  api.delete_workspace(uuid, text),
  api.delete_my_account()
to authenticated;
