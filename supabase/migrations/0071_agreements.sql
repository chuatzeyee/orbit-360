-- Orbit platform, migration 0071: the agreement, the officer and the period.
--
-- Under Singapore's Personal Data Protection Act each organisation that uses
-- Orbit is the organisation that answers for its people's data, and the
-- operator processes that data on its behalf. That standing needs a contract
-- in writing. So an organisation is registered only together with:
--
--   * a declaration that it is in Singapore;
--   * its acceptance of the terms and of the data processing agreement, each
--     by the name of its version, recorded with who accepted, when, and the
--     country the gateway gave for the request;
--   * the person its members can ask about their data (the data protection
--     officer): a name and a business address;
--   * how long a closed run is kept: 6, 12, 24 or 36 months.
--
-- An organisation registered before this migration has none of these. It
-- keeps working as it was, with two exceptions the tables hold: nobody can be
-- added to it and no run can be created in it until a super administrator has
-- accepted the agreement (AGREEMENT_REQUIRED), and no run starts without an
-- officer (migration 0072).
--
-- The texts themselves live in the web application. The database knows the
-- names of the versions and nothing of the words.

create table app.agreement_versions (
  kind text not null check (kind in ('terms', 'dpa')),
  version text not null check (version ~ '^[a-z0-9][a-z0-9.-]{0,19}$'),
  is_current boolean not null default true,
  added_at timestamptz not null default now(),
  primary key (kind, version)
);
alter table app.agreement_versions enable row level security;
create unique index agreement_versions_current_idx
  on app.agreement_versions (kind) where is_current;

comment on table app.agreement_versions is
  'The names of the versions of the terms and of the data processing agreement, one current for each. A changed text is a new version: every organisation is asked again.';

insert into app.agreement_versions (kind, version) values ('terms', 'sg-2'), ('dpa', 'sg-2');

create function app.agreement_version(kind text) returns text
language sql stable
set search_path = ''
as $$
  select v.version from app.agreement_versions v
  where v.kind = agreement_version.kind and v.is_current
$$;

create table app.workspace_data_protection (
  workspace_id uuid primary key references app.workspaces (id) on delete cascade,
  officer_name text null check (
    officer_name is null
    or (char_length(officer_name) between 1 and 100 and officer_name = btrim(officer_name)
        and app.plain_name(officer_name))
  ),
  officer_email text null check (
    officer_email is null
    or (char_length(officer_email) <= 254 and officer_email = lower(btrim(officer_email))
        and officer_email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$')
  ),
  officer_phone text null check (officer_phone is null or officer_phone ~ '^\+?[0-9][0-9 ()-]{5,28}$'),
  retention_months int not null default 24 check (retention_months in (6, 12, 24, 36)),
  declared_singapore boolean not null default false,
  terms_version text null,
  dpa_version text null,
  accepted_at timestamptz null,
  accepted_by uuid null,
  accepted_country text null check (accepted_country is null or accepted_country ~ '^[A-Z]{2}$'),
  operator_notice text null check (operator_notice is null or char_length(operator_notice) <= 300),
  edit_counter int not null default 0 check (edit_counter >= 0),
  updated_at timestamptz not null default now(),
  foreign key (workspace_id, accepted_by) references app.people (workspace_id, id),
  -- an officer is a name and an address, or nothing
  check ((officer_name is null) = (officer_email is null)),
  check (officer_phone is null or officer_name is not null),
  -- accepted whole or not at all, and never without the declaration
  check (
    (terms_version is null) = (dpa_version is null)
    and (terms_version is null) = (accepted_at is null)
    and (terms_version is null or declared_singapore)
  )
);
alter table app.workspace_data_protection enable row level security;

comment on table app.workspace_data_protection is
  'One row for each organisation: whom its members ask about their data, how many months a closed run is kept, the versions of the terms and the agreement it accepted with who, when and from which country, and the operator''s notice to it.';
comment on column app.workspace_data_protection.accepted_by is
  'The person who accepted. Null where that was the founder at registration and the row was written before the person existed: then the founder is the first audit row of the organisation.';
comment on column app.workspace_data_protection.accepted_country is
  'The country the gateway gave for the request that accepted, or null where it gave none.';

-- Every organisation has a row. One from before this migration has accepted
-- nothing and named nobody.
insert into app.workspace_data_protection (workspace_id)
select w.id from app.workspaces w;

create function app.needs_agreement(ws uuid) returns boolean
language sql stable
set search_path = ''
as $$
  select not exists (
    select 1 from app.workspace_data_protection d
    where d.workspace_id = ws
      and d.declared_singapore
      and d.terms_version = app.agreement_version('terms')
      and d.dpa_version = app.agreement_version('dpa')
  )
$$;

comment on function app.needs_agreement(uuid) is
  'Whether the organisation has yet to accept the current terms and data processing agreement.';

-- Nobody is added to an organisation, and no run is created in it, before it
-- has accepted. Held by the tables, so that no function has to remember.
create function app.agreement_first() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if app.needs_agreement(new.workspace_id) then
    perform app.refuse(
      'AGREEMENT_REQUIRED',
      'A super administrator must accept the current terms and data processing agreement first.'
    );
  end if;
  return new;
end
$$;

create trigger people_agreement_first
  before insert on app.people
  for each row execute function app.agreement_first();

create trigger cycles_agreement_first
  before insert on app.cycles
  for each row execute function app.agreement_first();

-- ─── The audit trail learns the new events ──────────────────────────────────

-- The two closed lists of migration 0007 are table checks without a name of
-- their own; each is found by what it says and written again, longer.
do $$
declare
  v_name text;
  v_definition text;
begin
  select k.conname, pg_get_constraintdef(k.oid) into strict v_name, v_definition
  from pg_constraint k
  where k.conrelid = 'app.audit_logs'::regclass and k.contype = 'c'
    and pg_get_constraintdef(k.oid) like '%SITE_SETTINGS%'
    and pg_get_constraintdef(k.oid) like '%entity_type%'
    and pg_get_constraintdef(k.oid) not like '%SIGN_IN_SUCCEEDED%';
  execute format('alter table app.audit_logs drop constraint %I', v_name);
  execute format(
    'alter table app.audit_logs add constraint audit_logs_entity_types %s',
    replace(v_definition, '''PLATFORM''::text', '''PLATFORM''::text, ''DATA_REQUEST''::text')
  );

  select k.conname, pg_get_constraintdef(k.oid) into strict v_name, v_definition
  from pg_constraint k
  where k.conrelid = 'app.audit_logs'::regclass and k.contype = 'c'
    and pg_get_constraintdef(k.oid) like '%SIGN_IN_SUCCEEDED%';
  execute format('alter table app.audit_logs drop constraint %I', v_name);
  execute format(
    'alter table app.audit_logs add constraint audit_logs_actions %s',
    replace(
      v_definition, '''CYCLE_DELETED''::text',
      '''CYCLE_DELETED''::text, ''DATA_PROTECTION_CHANGED''::text, ''AGREEMENT_ACCEPTED''::text, '
      || '''DATA_REQUEST_MADE''::text, ''DATA_REQUEST_CLOSED''::text, ''CYCLE_RETIRED''::text, '
      || '''PERSON_FORGOTTEN''::text'
    )
  );
end
$$;

do $$
begin
  -- The rewriting above is by text. If the catalogue ever prints a check
  -- differently it must fail here, loudly, and not leave a list unchanged.
  if not exists (
    select 1 from pg_constraint k
    where k.conrelid = 'app.audit_logs'::regclass
      and k.conname = 'audit_logs_actions'
      and pg_get_constraintdef(k.oid) like '%PERSON_FORGOTTEN%'
      and pg_get_constraintdef(k.oid) like '%SIGN_IN_SUCCEEDED%'
  ) or not exists (
    select 1 from pg_constraint k
    where k.conrelid = 'app.audit_logs'::regclass
      and k.conname = 'audit_logs_entity_types'
      and pg_get_constraintdef(k.oid) like '%DATA_REQUEST%'
  ) then
    raise exception 'The closed lists of the audit trail were not extended.';
  end if;
end
$$;

-- ─── Reading the declaration and the officer ───────────────────────────────

create function app.officer_of(value jsonb, path text) returns jsonb
language plpgsql immutable
set search_path = ''
as $$
declare
  v_key text;
  v_name text;
  v_email text;
  v_phone text;
begin
  if jsonb_typeof(value) is distinct from 'object' then
    perform app.invalid(path, 'Name the person your members can ask about their personal data.');
  end if;
  for v_key in select jsonb_object_keys(value) loop
    if v_key not in ('name', 'email', 'phone') then
      perform app.invalid(path, 'An officer has a name, an email address and, if you wish, a telephone number.');
    end if;
  end loop;
  if jsonb_typeof(value -> 'name') is distinct from 'string' then
    perform app.invalid(path || '.name', 'Enter a name or a title.');
  end if;
  v_name := btrim(value ->> 'name');
  if char_length(v_name) not between 1 and 100 or not app.plain_name(v_name) then
    perform app.invalid(path || '.name', 'Must be 1 to 100 visible characters on one line.');
  end if;
  if jsonb_typeof(value -> 'email') is distinct from 'string' then
    perform app.invalid(path || '.email', 'Enter an email address.');
  end if;
  v_email := lower(btrim(value ->> 'email'));
  if char_length(v_email) > 254 or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    perform app.invalid(path || '.email', 'Must be an email address.');
  end if;
  if value -> 'phone' is not null and value -> 'phone' <> 'null'::jsonb then
    if jsonb_typeof(value -> 'phone') <> 'string' then
      perform app.invalid(path || '.phone', 'Must be a telephone number.');
    end if;
    v_phone := nullif(btrim(value ->> 'phone'), '');
    if v_phone is not null and v_phone !~ '^\+?[0-9][0-9 ()-]{5,28}$' then
      perform app.invalid(path || '.phone', 'Must be a telephone number: digits, spaces, brackets and hyphens, with or without a plus in front.');
    end if;
  end if;
  return jsonb_build_object('name', v_name, 'email', v_email, 'phone', v_phone);
end
$$;

comment on function app.officer_of(jsonb, text) is
  'An officer as sent, checked and tidied: name, email, phone or null. Refuses with the path of the field that is wrong.';

create function app.retention_of(value jsonb, path text) returns int
language plpgsql immutable
set search_path = ''
as $$
begin
  if jsonb_typeof(value) is distinct from 'number'
    or (value #>> '{}') not in ('6', '12', '24', '36')
  then
    perform app.invalid(path, 'Must be 6, 12, 24 or 36 months.');
  end if;
  return (value #>> '{}')::int;
end
$$;

create function app.acceptance_of(body jsonb, prefix text) returns void
language plpgsql stable
set search_path = ''
as $$
begin
  -- The three things said by whoever accepts: where the organisation is, and
  -- the versions of the two texts they were shown. A version that is not the
  -- current one is refused: nobody accepts a text they did not see.
  if body -> 'inSingapore' is distinct from 'true'::jsonb then
    perform app.invalid(
      prefix || 'inSingapore', 'Orbit is offered to organisations in Singapore only. Confirm that yours is.'
    );
  end if;
  if jsonb_typeof(body -> 'terms') is distinct from 'string'
    or body ->> 'terms' is distinct from app.agreement_version('terms')
  then
    perform app.invalid(prefix || 'terms', 'Accept the current terms.');
  end if;
  if jsonb_typeof(body -> 'dpa') is distinct from 'string'
    or body ->> 'dpa' is distinct from app.agreement_version('dpa')
  then
    perform app.invalid(prefix || 'dpa', 'Accept the current data processing agreement.');
  end if;
end
$$;

create function app.declaration_of(declaration text) returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  v_body jsonb;
  v_key text;
begin
  if declaration is null then
    perform app.invalid('declaration', 'Send the declaration.');
  end if;
  if octet_length(declaration) > 2000 then
    perform app.invalid('declaration', 'The declaration is at most 2000 bytes.');
  end if;
  begin
    v_body := declaration::jsonb;
  exception when others then
    perform app.invalid('declaration', 'Must be a JSON object.');
  end;
  if jsonb_typeof(v_body) is distinct from 'object' then
    perform app.invalid('declaration', 'Must be a JSON object.');
  end if;
  for v_key in select jsonb_object_keys(v_body) loop
    if v_key not in ('inSingapore', 'terms', 'dpa', 'officer', 'retentionMonths') then
      perform app.invalid('declaration', 'The declaration takes no such field.');
    end if;
  end loop;
  perform app.acceptance_of(v_body, 'declaration.');
  return jsonb_build_object(
    'officer', app.officer_of(v_body -> 'officer', 'declaration.officer'),
    'retentionMonths', case
      when v_body -> 'retentionMonths' is null or v_body -> 'retentionMonths' = 'null'::jsonb then 24
      else app.retention_of(v_body -> 'retentionMonths', 'declaration.retentionMonths')
    end
  );
end
$$;

comment on function app.declaration_of(text) is
  'The declaration of a registration, checked: in Singapore, the current terms and agreement accepted, an officer named, a period chosen (24 months where none is). Answers with the officer and the period.';

-- ─── What a member reads ────────────────────────────────────────────────────

create function app.operator_contact() returns jsonb
language sql stable
set search_path = ''
as $$
  select case when s.operator_email is null then null else jsonb_build_object(
    'name', s.operator_name, 'email', s.operator_email
  ) end
  from app.platform_settings s where s.id
$$;

-- Whether deletions of the organisation are on hold. Nothing holds them until
-- the requests of migration 0073, which replaces this.
create function app.deletion_held(ws uuid) returns boolean
language sql stable
set search_path = ''
as $$
  select false
$$;

-- What is past its period is deleted from ordinary traffic: session calls
-- this. There is nothing to delete until migration 0074, which replaces it.
create function app.sweep_if_due() returns void
language plpgsql
set search_path = ''
as $$
begin
  return;
end
$$;

create function app.officer_json(d app.workspace_data_protection) returns jsonb
language sql immutable
set search_path = ''
as $$
  select case when d.officer_name is null then null else jsonb_build_object(
    'name', d.officer_name, 'email', d.officer_email, 'phone', d.officer_phone
  ) end
$$;

create function app.data_protection_json(ws uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'officer', app.officer_json(d),
    'retentionMonths', d.retention_months,
    'agreement', case when d.accepted_at is null then null else jsonb_build_object(
      'terms', d.terms_version, 'dpa', d.dpa_version, 'acceptedAt', app.iso(d.accepted_at)
    ) end,
    'needsAgreement', app.needs_agreement(ws),
    'deletionHeld', app.deletion_held(ws),
    'operatorContact', app.operator_contact(),
    'editCounter', d.edit_counter
  )
  from app.workspace_data_protection d where d.workspace_id = ws
$$;

comment on function app.data_protection_json(uuid) is
  'What every member of an organisation may read of its data protection: the officer, the period, the agreement accepted, and the operator''s contact.';

-- ─── data_protection, save_data_protection, accept_agreement ───────────────

create function api.data_protection(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'STAFF');
  return app.ok(app.data_protection_json(ws));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'data_protection');
end
$$;

comment on function api.data_protection(uuid) is
  'Whom to ask about personal data in this organisation and at the operator, how long a closed run is kept, and the agreement the organisation accepted. For every member.';

create function api.save_data_protection(ws uuid, body text, edit_counter int) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_body jsonb;
  v_officer jsonb;
  v_months int;
  v_row app.workspace_data_protection;
begin
  v_actor := app.actor(ws, 'SUPER_ADMIN', true);
  v_body := app.json_object(body, 2000, array['officer', 'retentionMonths']);
  v_officer := app.officer_of(v_body -> 'officer', 'officer');
  v_months := app.retention_of(v_body -> 'retentionMonths', 'retentionMonths');
  perform app.lock_usage(ws);
  select d.* into v_row from app.workspace_data_protection d
  where d.workspace_id = ws for update;
  if save_data_protection.edit_counter is distinct from v_row.edit_counter then
    perform app.refuse(
      'CONFLICT', 'Someone else changed this a moment ago. Read it again.',
      jsonb_build_object('reason', 'STALE', 'editCounter', v_row.edit_counter)
    );
  end if;
  update app.workspace_data_protection d
  set officer_name = v_officer ->> 'name', officer_email = v_officer ->> 'email',
      officer_phone = v_officer ->> 'phone', retention_months = v_months,
      edit_counter = d.edit_counter + 1, updated_at = app.now_ms()
  where d.workspace_id = ws;
  -- The trail says what kind of change it was and the period, not the
  -- officer's name: the name is on the page for every member to read.
  perform app.audit(
    ws, v_actor.id, 'DATA_PROTECTION_CHANGED', 'WORKSPACE', ws, null,
    jsonb_build_object(
      'officerChanged', (v_officer ->> 'name', v_officer ->> 'email', v_officer ->> 'phone')
        is distinct from (v_row.officer_name, v_row.officer_email, v_row.officer_phone),
      'retentionMonthsBefore', v_row.retention_months,
      'retentionMonthsAfter', v_months
    ),
    'light'
  );
  return app.ok(app.data_protection_json(ws));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'save_data_protection');
end
$$;

comment on function api.save_data_protection(uuid, text, integer) is
  'Names the organisation''s data protection officer and sets how many months a closed run is kept. A shorter period deletes sooner, at the next sweep. Super administrators only.';

create function api.accept_agreement(ws uuid, body text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_body jsonb;
begin
  v_actor := app.actor(ws, 'SUPER_ADMIN', true);
  v_body := app.json_object(body, 2000, array['inSingapore', 'terms', 'dpa']);
  perform app.acceptance_of(v_body, '');
  perform app.lock_usage(ws);
  if app.needs_agreement(ws) then
    update app.workspace_data_protection d
    set declared_singapore = true,
        terms_version = v_body ->> 'terms', dpa_version = v_body ->> 'dpa',
        accepted_at = app.now_ms(), accepted_by = v_actor.id,
        accepted_country = app.request_country(), updated_at = app.now_ms()
    where d.workspace_id = ws;
    perform app.audit(
      ws, v_actor.id, 'AGREEMENT_ACCEPTED', 'WORKSPACE', ws, null,
      jsonb_build_object(
        'terms', v_body ->> 'terms', 'dpa', v_body ->> 'dpa',
        'declaredSingapore', true, 'country', app.request_country()
      ),
      'light'
    );
  end if;
  return app.ok(app.data_protection_json(ws));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'accept_agreement');
end
$$;

comment on function api.accept_agreement(uuid, text) is
  'Records that the organisation is in Singapore and accepts the current terms and data processing agreement, with who, when and the country of the request. Once for each version. Super administrators only.';

-- ─── create_workspace ───────────────────────────────────────────────────────

drop function api.create_workspace(text, text);

create function api.create_workspace(name text, slug text, declaration text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller app.caller_t;
  v_refusal jsonb;
  v_name text;
  v_slug text;
  v_declared jsonb;
  v_reason text;
  v_ws uuid;
  v_person uuid;
  v_site jsonb;
  v_username text;
  v_display text;
  v_country text := app.request_country();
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
  -- So is the declaration: in Singapore, the two texts accepted, an officer.
  v_declared := app.declaration_of(create_workspace.declaration);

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
  -- The agreement before the first person: the tables allow nobody into an
  -- organisation that has not accepted.
  insert into app.workspace_data_protection (
    workspace_id, officer_name, officer_email, officer_phone, retention_months,
    declared_singapore, terms_version, dpa_version, accepted_at, accepted_country
  ) values (
    v_ws, v_declared -> 'officer' ->> 'name', v_declared -> 'officer' ->> 'email',
    v_declared -> 'officer' ->> 'phone', (v_declared ->> 'retentionMonths')::int,
    true, app.agreement_version('terms'), app.agreement_version('dpa'), app.now_ms(), v_country
  );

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
  update app.workspace_data_protection d set accepted_by = v_person where d.workspace_id = v_ws;

  -- The organisation's own trail records what was accepted with its first row.
  perform app.audit(
    v_ws, v_person, 'WORKSPACE_CREATED', 'WORKSPACE', v_ws, v_name,
    jsonb_build_object(
      'terms', app.agreement_version('terms'), 'dpa', app.agreement_version('dpa'),
      'declaredSingapore', true, 'retentionMonths', (v_declared ->> 'retentionMonths')::int
    ),
    'grow'
  );
  -- The platform's own record keeps a digest of who, and no name or address:
  -- the versions accepted, the declaration and the country the gateway gave.
  perform app.platform_audit(
    'WORKSPACE_CREATED', 'WORKSPACE', v_ws, null,
    jsonb_build_object(
      'subHash', app.sub_hash(v_caller.google_sub),
      'terms', app.agreement_version('terms'), 'dpa', app.agreement_version('dpa'),
      'declaredSingapore', true, 'country', v_country
    )
  );
  return app.ok(jsonb_build_object(
    'id', v_ws, 'name', v_name, 'slug', v_slug, 'role', 'SUPER_ADMIN'
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'create_workspace');
end
$$;

comment on function api.create_workspace(text, text, text) is
  'Registers an organisation in Singapore with the name and the address given, the caller as its first super administrator. Needs an address Google has verified, a slug that is free, and a declaration: in Singapore, the current terms and data processing agreement accepted, a data protection officer named.';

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
  -- The only function anon may execute. Three rows read: the settings, the
  -- free plan and the names of the agreement versions; nothing of any
  -- workspace. Stable, so a GET is answered from a read-only transaction and
  -- may be kept for a minute by whoever asked.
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
    -- The service is for organisations in Singapore; whom to ask at the
    -- operator; what a registration accepts and may choose.
    'singaporeOnly', true,
    'operatorContact', app.operator_contact(),
    'agreements', jsonb_build_object(
      'terms', app.agreement_version('terms'), 'dpa', app.agreement_version('dpa')
    ),
    'retentionChoices', jsonb_build_array(6, 12, 24, 36),
    'retentionDefault', 24,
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
  'Whether the platform is open, read-only, a preview, for listed addresses only or full, the operator''s notice and contact for personal data, that it is offered in Singapore only, the versions of the terms and agreement, and the ceilings of the free plan. Public.';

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
  -- The one thing it may set off: the deletion of what is past its period,
  -- at most once an hour, whoever happens to sign in.
  perform app.sweep_if_due();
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
        'suspended', w.suspended_at is not null,
        'needsAgreement', app.needs_agreement(w.id),
        -- What the operator has to tell this organisation, for those who
        -- administer it.
        'notice', case when p.role in ('SUPER_ADMIN', 'HR_ADMIN') then (
          select d.operator_notice from app.workspace_data_protection d
          where d.workspace_id = w.id
        ) end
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
    -- The code of the refusal, or the one reason that has a name of its own.
    'cannotCreateReason', case
      when v_refusal -> 'details' ->> 'reason' = 'NO_OPERATOR_CONTACT' then 'NO_OPERATOR_CONTACT'
      else v_refusal ->> 'code'
    end
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'session');
end
$$;

comment on function api.session() is
  'The signed-in account: its verified address, the organisations it is a member of with their addresses and whether each has still to accept the agreement, the invitations waiting, and whether it may register one.';

-- ─── Kinds and grants ───────────────────────────────────────────────────────

insert into app.function_kinds (name, kind, max_body_bytes) values
  ('data_protection', 'read', 8000),
  ('save_data_protection', 'write', 8000),
  ('accept_agreement', 'write', 8000);

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function
  api.platform_status(),
  api.session(),
  api.create_workspace(text, text, text),
  api.data_protection(uuid),
  api.save_data_protection(uuid, text, integer),
  api.accept_agreement(uuid, text)
from public, anon, authenticated;

grant execute on function api.platform_status() to anon, authenticated;
grant execute on function
  api.session(),
  api.create_workspace(text, text, text),
  api.data_protection(uuid),
  api.save_data_protection(uuid, text, integer),
  api.accept_agreement(uuid, text)
to authenticated;
