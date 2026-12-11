-- Orbit platform, migration 0070: Singapore only.
--
-- This service is offered to organisations in Singapore. Three things hold
-- that, and this migration brings the third and the settings of all three:
--
--   1. a declaration at registration, recorded (migration 0071);
--   2. the terms, which say so (the web);
--   3. the country the gateway in front of the Data API gives for the
--      request, in the header cf-ipcountry.
--
-- What the third is worth is stated plainly. A country worked out from a
-- network address is an estimate, and a VPN defeats it both ways. On the
-- hosted project the header is written by the gateway and a caller's own copy
-- is replaced; that is documented by the host and was NOT observed from
-- inside the database when this was written. On any other installation, the
-- local harness among them, nothing writes the header and a caller can send
-- whatever they like. So the migration leaves the rule OBSERVING: nothing is
-- refused, and the gate notes which countries it saw, by day, with no account
-- and no address. The operator reads the notes (select app.geo_watch()), and
-- only then turns refusal on (select app.set_geo('registration')).
--
--   geo_mode    'observe'       nobody is refused for a country;
--               'registration'  registering an organisation is refused where
--                               the country is not SG (OUTSIDE_SINGAPORE) or
--                               cannot be told (COUNTRY_UNKNOWN), unless the
--                               address is on the operator's list;
--   abroad_use  'any'           a signed-in member may use Orbit from
--                               anywhere (staff travel);
--               'sg'            every signed-in call from outside is stopped
--                               at the gate, except the five with which a
--                               person reads their session, takes their data
--                               and leaves.
--
-- The operator's own contact is a setting too. Until it is set nobody can
-- register: an organisation that hands personal data to the operator must be
-- told whom to ask.

alter table app.platform_settings
  add column geo_mode text not null default 'observe'
    check (geo_mode in ('observe', 'registration')),
  add column abroad_use text not null default 'any'
    check (abroad_use in ('any', 'sg')),
  add column operator_name text null check (
    operator_name is null
    or (char_length(operator_name) between 1 and 100 and app.one_line(operator_name))
  ),
  add column operator_email text null check (
    operator_email is null
    or (
      char_length(operator_email) <= 254
      and operator_email = lower(btrim(operator_email))
      and operator_email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'
    )
  ),
  add constraint platform_settings_operator_whole
    check ((operator_name is null) = (operator_email is null));

comment on column app.platform_settings.geo_mode is
  'observe: no call is refused for its country. registration: an organisation can be registered from Singapore only.';
comment on column app.platform_settings.abroad_use is
  'any: signed-in use from any country. sg: signed-in calls from outside Singapore are stopped at the gate.';
comment on column app.platform_settings.operator_name is
  'Whom to ask about personal data at the operator: a name or a title. Shown to everyone, signed in or not.';

insert into app.error_status (code, status) values
  ('OUTSIDE_SINGAPORE', 403),
  ('COUNTRY_UNKNOWN', 403),
  ('NOTICE_NOT_SEEN', 409),
  ('AGREEMENT_REQUIRED', 409);

-- ─── The country of a request ───────────────────────────────────────────────

create function app.request_country() returns text
language plpgsql stable
set search_path = ''
as $$
declare
  v_headers jsonb;
  v_country text;
begin
  -- The header the gateway writes, and no other: not x-forwarded-for, not
  -- anything a function is handed as an argument. Two letters or nothing.
  -- XX is the gateway's word for "unknown" and T1 its word for Tor.
  begin
    v_headers := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  exception when others then
    return null;
  end;
  if jsonb_typeof(v_headers -> 'cf-ipcountry') is distinct from 'string' then
    return null;
  end if;
  v_country := upper(v_headers ->> 'cf-ipcountry');
  if v_country !~ '^[A-Z]{2}$' or v_country in ('XX', 'T1') then
    return null;
  end if;
  return v_country;
end
$$;

comment on function app.request_country() is
  'The country the gateway gives for this request, two capital letters, or null where it gives none, an unknown one or something that is not a country code. Never raises.';

create table app.geo_seen (
  day date not null,
  country text not null check (country ~ '^([A-Z]{2}|--)$'),
  calls int not null default 0 check (calls >= 0),
  registrations int not null default 0 check (registrations >= 0),
  primary key (day, country)
);
alter table app.geo_seen enable row level security;

comment on table app.geo_seen is
  'Which countries the gate saw, by day: every attempt to register and one other signed-in call in fifty. "--" is a request with no country. No account, no address, nothing of any organisation. Kept 90 days. Operator only.';

create function app.note_country(registration boolean) returns void
language plpgsql
set search_path = ''
as $$
begin
  insert into app.geo_seen as g (day, country, calls, registrations)
  values (
    app.today(), coalesce(app.request_country(), '--'), 1,
    case when registration then 1 else 0 end
  )
  on conflict (day, country) do update
  set calls = g.calls + 1, registrations = g.registrations + excluded.registrations;
  if random() < 0.02 then
    delete from app.geo_seen g where g.day < app.today() - 90;
  end if;
end
$$;

comment on function app.note_country(boolean) is
  'Adds this request to the day''s count of its country.';

create function app.country_refusal(v_caller app.caller_t) returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  v_settings app.platform_settings := app.settings();
  v_country text;
begin
  -- Why this request may not register an organisation for where it comes
  -- from, or null. An address on the operator's list passes: it is how an
  -- organisation in Singapore whose network leaves through another country
  -- is let in, by the operator's own act.
  if v_settings.geo_mode <> 'registration' then
    return null;
  end if;
  if exists (select 1 from app.preview_addresses a where a.email = v_caller.email) then
    return null;
  end if;
  v_country := app.request_country();
  if v_country is null then
    return jsonb_build_object(
      'code', 'COUNTRY_UNKNOWN',
      'message', 'Orbit is offered in Singapore only, and could not tell where this request comes from.'
    );
  end if;
  if v_country <> 'SG' then
    return jsonb_build_object(
      'code', 'OUTSIDE_SINGAPORE',
      'message', 'Orbit is offered in Singapore only.'
    );
  end if;
  return null;
end
$$;

comment on function app.country_refusal(app.caller_t) is
  'Why the caller may not register an organisation from where the request comes, as the parts of a refusal, or null. Null always while geo_mode is observe.';

-- ─── Who may register ───────────────────────────────────────────────────────

-- As migration 0061 wrote it, with one refusal in front (no operator contact)
-- and one behind (the country).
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
  if v_settings.operator_email is null then
    return jsonb_build_object(
      'code', 'SERVICE_UNAVAILABLE',
      'message', 'Registration is closed: the operator has not yet named a contact for personal data.',
      'details', jsonb_build_object('reason', 'NO_OPERATOR_CONTACT')
    );
  end if;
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
  return app.country_refusal(v_caller);
end
$$;

comment on function app.creation_refusal(app.caller_t) is
  'Why the caller may not register an organisation now, as the parts of a refusal, or null where they may. The first reason is an operator who has named no contact; the last is the country of the request.';

-- ─── The gate ───────────────────────────────────────────────────────────────

-- The hook of migration 0005 keeps its body under another name, and a new
-- gate.check calls it and then the country rule. The role's setting
-- (pgrst.db_pre_request = gate.check) is not touched: a changed role setting
-- is read by the Data API only when it reconnects.
alter function gate.check() rename to count_calls;
revoke all on function gate.count_calls() from public, anon, authenticated;

comment on function gate.count_calls() is
  'The body of the pre-request hook as migration 0005 wrote it: the function exists, the body is bounded, the account is within its rates. Called by gate.check and by nothing else.';

create function gate.check() returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text := coalesce(current_setting('request.path', true), '');
  v_method text := upper(coalesce(current_setting('request.method', true), ''));
  v_claims jsonb := coalesce(
    nullif(current_setting('request.jwt.claims', true), ''), '{}'
  )::jsonb;
  v_name text;
  v_settings app.platform_settings;
  v_country text;
begin
  perform gate.count_calls();

  -- From here the request names a function of api and is within its bounds.
  -- The country rule is for signed-in calls that can write. platform_status
  -- is stable and runs in a read-only transaction: nothing is noted for it,
  -- and it answers everyone everywhere.
  v_name := substring(v_path from 6);
  if v_method <> 'POST'
    or v_name = 'platform_status'
    or (v_claims ->> 'role') is distinct from 'authenticated'
  then
    return;
  end if;
  v_settings := app.settings();
  v_country := app.request_country();

  -- A refusal here undoes this call's count, as a refusal for a rate does.
  -- What a person needs for their own data stays open from anywhere: to see
  -- who answers for it, to read and acknowledge a notice, to ask, to take a
  -- copy, to leave. And an account on the operator's list passes, as it does
  -- at registration: it is how an organisation in Singapore whose network
  -- leaves through another country is let in.
  if v_settings.abroad_use = 'sg' and v_country is distinct from 'SG'
    and v_name not in (
      'session', 'my_data', 'leave_workspace', 'delete_my_account',
      'data_protection', 'my_notices', 'cycle_notice', 'acknowledge_notice',
      'request_data', 'my_data_requests'
    )
    and not exists (
      select 1 from auth.users u
      join app.preview_addresses a on a.email = lower(u.email)
      where u.id = app.uuid_or_null(v_claims ->> 'sub')
    )
  then
    if v_country is null then
      raise sqlstate 'PT403' using
        message = 'COUNTRY_UNKNOWN',
        hint = 'Orbit is used in Singapore only, and could not tell where this request comes from.';
    end if;
    raise sqlstate 'PT403' using
      message = 'OUTSIDE_SINGAPORE',
      hint = 'Orbit is used in Singapore only.';
  end if;

  if v_name = 'create_workspace' or random() < 0.02 then
    perform app.note_country(v_name = 'create_workspace');
  end if;
end
$$;

comment on function gate.check() is
  'The pre-request hook of the Data API: the checks and counts of gate.count_calls, then the country of the request (noted; refused only where the operator has said so). Not callable as an RPC: gate is not an exposed schema.';

revoke all on function gate.check() from public;
grant execute on function gate.check() to anon, authenticated;

-- ─── The operator ───────────────────────────────────────────────────────────

create function app.set_operator_contact(name text, email text) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_name text := nullif(btrim(coalesce(name, '')), '');
  v_email text := nullif(lower(btrim(coalesce(email, ''))), '');
begin
  if (v_name is null) <> (v_email is null) then
    raise exception 'Give a name and an address, or neither to take the contact away.';
  end if;
  update app.platform_settings s
  set operator_name = v_name, operator_email = v_email, updated_at = now()
  where s.id;
  -- The record says that it was set, not to what: the contact itself is
  -- public and is read from the settings.
  perform app.platform_audit(
    'PLATFORM_OPERATOR_CONTACT_SET', 'PLATFORM', null, null,
    jsonb_build_object('set', v_email is not null)
  );
end
$$;

comment on function app.set_operator_contact(text, text) is
  'Operator: whom to ask about personal data at the operator, shown on the public privacy page. Until it is set nobody can register an organisation. Both null takes it away.';

create function app.set_geo(mode text) returns void
language plpgsql
set search_path = ''
as $$
begin
  if mode is null or mode not in ('observe', 'registration') then
    raise exception 'The mode is observe or registration.';
  end if;
  update app.platform_settings s set geo_mode = mode, updated_at = now() where s.id;
  perform app.platform_audit(
    'PLATFORM_GEO_SET', 'PLATFORM', null, null, jsonb_build_object('mode', mode)
  );
end
$$;

comment on function app.set_geo(text) is
  'Operator: observe (nobody is refused for a country) or registration (an organisation can be registered from Singapore only). Read app.geo_watch() first: turn it on only where the gateway is seen to give SG.';

create function app.set_abroad_use(mode text) returns void
language plpgsql
set search_path = ''
as $$
begin
  if mode is null or mode not in ('any', 'sg') then
    raise exception 'The mode is any or sg.';
  end if;
  -- With no country on a request everybody is stopped. So the setting is
  -- refused until the gate has been seen to name Singapore lately: proof
  -- that the gateway of this project passes a country at all.
  if mode = 'sg' and not exists (
    select 1 from app.geo_seen g
    where g.country = 'SG' and g.day >= app.today() - 7 and g.calls > 0
  ) then
    raise exception 'The gate has not yet seen a request from SG in the last 7 days (app.geo_watch()). Switching this on now would stop everybody.';
  end if;
  update app.platform_settings s set abroad_use = mode, updated_at = now() where s.id;
  perform app.platform_audit(
    'PLATFORM_ABROAD_USE_SET', 'PLATFORM', null, null, jsonb_build_object('mode', mode)
  );
end
$$;

comment on function app.set_abroad_use(text) is
  'Operator: any (members may use Orbit from anywhere) or sg (signed-in calls from outside Singapore are stopped, except for accounts on the operator''s list and except the calls a person uses for their own data: session, data_protection, my_notices, cycle_notice, acknowledge_notice, request_data, my_data_requests, my_data, leave_workspace and delete_my_account). Refused until the gate has seen a request from SG in the last 7 days.';

create function app.geo_watch() returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'geoMode', s.geo_mode,
    'abroadUse', s.abroad_use,
    'days', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'day', g.day, 'country', g.country, 'calls', g.calls,
        'registrations', g.registrations
      ) order by g.day desc, g.calls desc, g.country), '[]'::jsonb)
      from app.geo_seen g where g.day > app.today() - 14
    )
  )
  from app.platform_settings s where s.id
$$;

comment on function app.geo_watch() is
  'Operator: the two modes and what the gate noted in the last 14 days, by day and country ("--" is no country). Expect SG for your own use before turning refusal on; a day of nothing but "--" means the gateway gives no country and the mode must stay observe.';

revoke all on all functions in schema app from public, anon, authenticated;
