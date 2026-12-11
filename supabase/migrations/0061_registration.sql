-- Orbit platform, migration 0061: registration is open.
--
-- Anyone whose address Google has verified may register an organisation, name
-- it and choose its address, and is its first super administrator. What stood
-- in the way was the preview switch, which meant two things at once: the
-- banner on every page, and "only listed addresses may create". They are now
-- apart:
--
--   * platform_settings.preview is the banner alone. It is not touched here:
--     turning it off is the operator's act.
--   * platform_settings.listed_only is the rule, ON as this migration leaves
--     it, so that applying it never opens an instance by itself: opening
--     registration to everyone is the operator's act
--     (select app.set_listed_only(false)). While on, only the addresses of
--     app.preview_addresses may register, and the refusal is LISTED_ONLY.
--
-- The ceilings stay as they were and are told to anyone who asks:
-- platform_status carries the limits of the free plan.

alter table app.platform_settings
  add column listed_only boolean not null default true;

comment on column app.platform_settings.preview is
  'While true every page says the instance is a preview. Says nothing about who may register: that is listed_only.';
comment on column app.platform_settings.listed_only is
  'While true only the addresses of app.preview_addresses may register an organisation.';
comment on table app.preview_addresses is
  'The verified addresses that may register an organisation while listed_only is on. Operator only.';

insert into app.error_status (code, status) values ('LISTED_ONLY', 403);

-- ─── A name that is what it looks like ──────────────────────────────────────

create function app.plain_name(value text) returns boolean
language sql immutable
set search_path = ''
as $$
  -- The name of an organisation is shown to people who have never heard of
  -- it, on an invitation. It may hold no character that cannot be seen or
  -- that turns the direction of the text: soft hyphen, the zero-width
  -- characters, the marks and overrides of direction, the invisible fillers
  -- and the tag characters.
  select app.one_line(value)
     and value !~ '[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u3164\ufeff\uffa0\ufff9-\ufffb\U000e0000-\U000e007f]'
$$;

comment on function app.plain_name(text) is
  'Whether a text is one line with no invisible character and no character that turns the direction of writing.';

-- ─── Who may register ───────────────────────────────────────────────────────

create or replace function app.creation_refusal(v_caller app.caller_t) returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  v_settings app.platform_settings := app.settings();
  v_plan app.plans := app.account_plan();
  v_count bigint;
begin
  -- Why this account may not register an organisation now, or null. Read by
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
      'message', 'New organisations are not being taken at the moment.',
      'details', jsonb_build_object('reason', 'CREATION_CLOSED')
    );
  end if;
  if v_settings.listed_only and not exists (
    select 1 from app.preview_addresses a where a.email = v_caller.email
  ) then
    return jsonb_build_object(
      'code', 'LISTED_ONLY',
      'message', 'Only listed addresses can register an organisation at the moment.'
    );
  end if;
  select count(*) into v_count
  from app.workspaces w where w.created_by_sub = v_caller.google_sub;
  if v_count >= v_plan.max_workspaces_owned then
    return jsonb_build_object(
      'code', 'QUOTA_EXCEEDED',
      'message', 'This account already has as many organisations as it may register.',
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
      'message', 'This account has registered as many organisations as it may in 30 days.',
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
      'message', 'This account is in as many organisations as it may be.',
      'details', jsonb_build_object(
        'limit', 'memberships', 'held', v_count, 'most', v_plan.max_memberships
      )
    );
  end if;
  -- The day's ceiling counts the organisations that still exist: one that
  -- was registered and deleted today gives its place back. (The account's
  -- own 30 days above count every registration, deleted or not.)
  select count(*) into v_count
  from app.workspaces w
  where w.created_at > now() - interval '1 day';
  if v_count >= v_settings.max_workspaces_per_day or app.platform_full() then
    return jsonb_build_object(
      'code', 'PLATFORM_FULL',
      'message', 'Orbit is taking no new organisations at the moment.'
    );
  end if;
  return null;
end
$$;

comment on function app.creation_refusal(app.caller_t) is
  'Why the caller may not register an organisation now, as the parts of a refusal, or null where they may.';

create function app.set_listed_only(listed_only boolean) returns void
language plpgsql
set search_path = ''
as $$
begin
  update app.platform_settings s
  set listed_only = coalesce(set_listed_only.listed_only, false), updated_at = now()
  where s.id;
  perform app.platform_audit(
    'PLATFORM_LISTED_ONLY_SET', 'PLATFORM', null, null,
    jsonb_build_object('listedOnly', coalesce(set_listed_only.listed_only, false))
  );
end
$$;

comment on function app.set_listed_only(boolean) is
  'Operator: while on, only the addresses given to app.allow_preview_address may register an organisation.';
comment on function app.set_preview(boolean) is
  'Operator: while on, every page says the instance is a preview. Turn off once Orbit has an origin of its own.';
comment on function app.allow_preview_address(text) is
  'Operator: lets the holder of a verified address register an organisation while listed_only is on.';

-- ─── Invitations carry the address ──────────────────────────────────────────

create or replace function app.invitation_rows(v_caller app.caller_t, include_declined boolean)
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
      'workspaceSlug', w.slug,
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
  'The invitations waiting for the caller: the organisation''s name and address as plain text, the role offered and who added them. No logo, no policy.';

-- ─── platform_status ────────────────────────────────────────────────────────

create or replace function api.platform_status() returns jsonb
language plpgsql stable
security definer
set search_path = ''
as $$
declare
  v_settings app.platform_settings;
  v_plan app.plans;
begin
  -- The only function anon may execute. Two rows read, the settings and the
  -- free plan; nothing of any workspace. Stable, so a GET is answered from a
  -- read-only transaction and may be kept for a minute by whoever asked.
  v_settings := app.settings();
  v_plan := app.account_plan();
  perform set_config(
    'response.headers', '[{"Cache-Control": "public, max-age=60"}]', true
  );
  return jsonb_build_object(
    'open', v_settings.workspace_creation_open,
    'readOnly', v_settings.read_only,
    'preview', v_settings.preview,
    'listedOnly', v_settings.listed_only,
    'full', app.platform_full(),
    'notice', v_settings.notice,
    -- What the free service allows an organisation, and an account.
    'limits', jsonb_build_object(
      'people', v_plan.max_people,
      'orgUnits', v_plan.max_org_units,
      'surveys', v_plan.max_surveys,
      'cycles', v_plan.max_cycles,
      'openCycles', v_plan.max_open_cycles,
      'ratees', v_plan.max_ratees,
      'assignments', v_plan.max_assignments,
      'megabytes', v_plan.budget_bytes / 1000000,
      'organisationsPerAccount', v_plan.max_workspaces_owned,
      'registrationsPer30Days', v_plan.max_workspaces_created_30d,
      -- And the service as a whole: every organisation shares these.
      'organisationsInAll', v_settings.max_workspaces,
      'registrationsPerDay', v_settings.max_workspaces_per_day,
      'serviceMegabytes', v_settings.db_soft_limit_mb
    )
  );
end
$$;

comment on function api.platform_status() is
  'Whether the platform is open, read-only, a preview, for listed addresses only or full, the operator''s notice, and the ceilings of the free plan. Public.';

-- ─── session ────────────────────────────────────────────────────────────────

create or replace function api.session() returns jsonb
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
        'slug', w.slug,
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
  'The signed-in account: its verified address, the organisations it is a member of with their addresses, the invitations waiting, and whether it may register one.';

-- ─── accept_invitation ──────────────────────────────────────────────────────

create or replace function api.accept_invitation(invitation_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller app.caller_t;
  v_plan app.plans;
  v_person app.people;
  v_name text;
  v_slug text;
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
  select w.name, w.slug into v_name, v_slug
  from app.workspaces w where w.id = v_person.workspace_id;
  return app.ok(jsonb_build_object(
    'id', v_person.workspace_id, 'name', v_name, 'slug', v_slug, 'role', v_person.role
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'accept_invitation');
end
$$;

comment on function api.accept_invitation(uuid) is
  'Binds the caller''s Google account to the pending person who was invited by the caller''s verified address, and answers with the membership and the organisation''s address. The only moment a workspace learns that an address uses Orbit.';

-- ─── create_workspace ───────────────────────────────────────────────────────

drop function api.create_workspace(text);

create function api.create_workspace(name text, slug text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller app.caller_t;
  v_refusal jsonb;
  v_name text;
  v_slug text;
  v_reason text;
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
    or not app.plain_name(v_name)
  then
    perform app.refuse(
      'VALIDATION_FAILED', 'Enter a name of 1 to 80 characters on one line.',
      jsonb_build_object('fields', jsonb_build_array(jsonb_build_object(
        'path', 'name', 'message', 'Must be 1 to 80 visible characters on one line.'
      )))
    );
  end if;
  -- The shape of the address is a fact of the text alone and is said first.
  -- Whether it is free is looked at under the lock below.
  v_slug := create_workspace.slug;
  if not app.slug_shape(v_slug) then
    perform app.refuse(
      'SLUG_NOT_ALLOWED',
      'An address is 3 to 32 lower-case letters, digits and hyphens, with a letter or digit at each end and no two hyphens together.',
      jsonb_build_object('reason', 'SHAPE')
    );
  end if;

  -- One creation at a time, so that the counts below cannot be raced and two
  -- registrations of one address cannot both pass.
  perform 1 from app.platform_settings s where s.id for update;
  perform app.measure();
  v_refusal := app.creation_refusal(v_caller);
  if v_refusal is not null then
    perform app.refuse(
      v_refusal ->> 'code', v_refusal ->> 'message', v_refusal -> 'details'
    );
  end if;
  v_reason := app.slug_refusal(v_slug);
  if v_reason = 'TAKEN' then
    perform app.refuse('SLUG_TAKEN', 'That address is taken. Choose another.');
  elsif v_reason is not null then
    perform app.refuse(
      'SLUG_NOT_ALLOWED', 'That address is kept for Orbit itself. Choose another.',
      jsonb_build_object('reason', v_reason)
    );
  end if;

  insert into app.workspaces as w (name, slug, created_by, created_by_sub)
  values (v_name, v_slug, v_caller.user_id, v_caller.google_sub)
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
  -- The platform's own record keeps a digest of who, and no name or address.
  perform app.platform_audit(
    'WORKSPACE_CREATED', 'WORKSPACE', v_ws, null,
    jsonb_build_object('subHash', app.sub_hash(v_caller.google_sub))
  );
  return app.ok(jsonb_build_object(
    'id', v_ws, 'name', v_name, 'slug', v_slug, 'role', 'SUPER_ADMIN'
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'create_workspace');
end
$$;

comment on function api.create_workspace(text, text) is
  'Registers an organisation with the name and the address given, the caller as its first super administrator. Needs an address Google has verified, and a slug that is free.';

-- ─── slug_available ─────────────────────────────────────────────────────────

create function api.slug_available(slug text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller app.caller_t;
  v_reason text;
begin
  -- For the registration page, as the address is typed. A signed-in account
  -- only, counted by the gate like any call. It says whether a word is free
  -- and nothing of whoever holds it: a living organisation, one deleted in
  -- the last 90 days and one that never was are TAKEN, TAKEN and free.
  v_caller := app.caller();
  v_reason := app.slug_refusal(slug_available.slug);
  return app.ok(jsonb_build_object(
    'slug', left(slug_available.slug, 64),
    'available', v_reason is null,
    'reason', v_reason
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'slug_available');
end
$$;

comment on function api.slug_available(text) is
  'Whether an address can be taken by a new organisation, and if not whether for its shape, because it is reserved or because it is taken.';

-- ─── Kinds and grants ───────────────────────────────────────────────────────

insert into app.function_kinds (name, kind, max_body_bytes) values
  ('slug_available', 'read', 8000);

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function
  api.platform_status(),
  api.session(),
  api.accept_invitation(uuid),
  api.create_workspace(text, text),
  api.slug_available(text)
from public, anon, authenticated;

grant execute on function api.platform_status() to anon, authenticated;
grant execute on function
  api.session(),
  api.accept_invitation(uuid),
  api.create_workspace(text, text),
  api.slug_available(text)
to authenticated;
