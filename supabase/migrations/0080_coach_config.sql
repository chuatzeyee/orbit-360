-- Orbit platform, migration 0080: the AI coach, its one switch and its counters.
--
-- A person reading their own released report may talk it through with an AI
-- model. The model is called from one Edge Function (supabase/functions/coach)
-- on a provider's free allowance: nothing is paid for, so the allowance is
-- small and can go. This migration holds what keeps that honest:
--
--   * one row, app.coach_config: off until the operator has named a provider,
--     stored the digest of a proof only the function holds, recorded that the
--     evaluation suite passed on that provider, model and prompt, and switched
--     the coach on. Each is a function of app the owner runs in the SQL
--     editor; no browser role can reach any of them;
--   * the ceilings: the whole service in a day (tokens and requests) and in
--     any 60 seconds, an organisation in a day, a person in a day. They sit
--     below the provider's free limits, so a reader meets Orbit's plain
--     refusal and never a bill;
--   * the counters behind the ceilings. They hold numbers and nothing that
--     was said. A person is counted under a digest salted for the day; the
--     salt is deleted when the day has passed, after which no row can be tied
--     to a person, by the operator either. app.coach_sweep does the deleting
--     and is run by every call of the coach and by ordinary traffic
--     (app.sweep_if_due, migration 0081), since Orbit has no scheduled job:
--     a service nobody calls at all deletes nothing until somebody does.
--
-- Nothing here stores a message, a reply, a report or a provider key.

create table app.coach_config (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  provider text null check (provider in ('groq', 'cloudflare')),
  provider_name text null check (
    provider_name is null or (char_length(provider_name) between 1 and 60 and app.plain_name(provider_name))
  ),
  provider_places text null check (
    provider_places is null or (char_length(provider_places) between 1 and 200 and app.plain_name(provider_places))
  ),
  retention_line text null check (
    retention_line is null or (char_length(retention_line) between 1 and 300 and app.plain_name(retention_line))
  ),
  model text null check (model is null or model ~ '^[@A-Za-z0-9][A-Za-z0-9._/@:-]{0,99}$'),
  evaluated_provider text null,
  evaluated_model text null,
  evaluated_prompt text null check (evaluated_prompt is null or evaluated_prompt ~ '^[0-9a-f]{64}$'),
  evaluated_on date null,
  proof_hash bytea null check (proof_hash is null or octet_length(proof_hash) = 32),
  open_to_all boolean not null default false,
  service_tokens_per_day int not null default 160000 check (service_tokens_per_day >= 0),
  service_requests_per_day int not null default 400 check (service_requests_per_day >= 0),
  -- Null lifts the ceiling of 60 seconds, for a provider that has none.
  service_tokens_per_minute int null default 7600 check (service_tokens_per_minute >= 0),
  org_tokens_per_day int not null default 80000 check (org_tokens_per_day >= 0),
  person_turns_per_day int not null default 10 check (person_turns_per_day >= 0),
  request_tokens_max int not null default 7500 check (request_tokens_max between 1 and 100000),
  updated_at timestamptz not null default now(),
  -- on only when whole: a provider, a proof, and an evaluation of exactly
  -- that provider and model
  check (
    not enabled or (
      provider is not null and provider_name is not null and provider_places is not null
      and retention_line is not null and model is not null and proof_hash is not null
      and evaluated_prompt is not null
      and evaluated_provider = provider and evaluated_model = model
    )
  )
);
alter table app.coach_config enable row level security;
insert into app.coach_config default values;

comment on table app.coach_config is
  'The one row of the AI coach: off or on, the provider and model, the words the notices say of the provider, what the evaluation suite last passed on, the digest of the proof the Edge Function holds, and the ceilings. No key is stored here or anywhere in the database.';

create unlogged table app.coach_days (
  day date primary key,
  tokens bigint not null default 0 check (tokens >= 0),
  requests int not null default 0 check (requests >= 0),
  limit_reached boolean not null default false,
  useful_yes int not null default 0,
  useful_no int not null default 0
);
alter table app.coach_days enable row level security;

comment on table app.coach_days is
  'What the coach drew from the provider in one day (UTC), for the whole service, and how many readers said it was useful or not. No person, no organisation.';

create unlogged table app.coach_org_days (
  workspace_id uuid not null references app.workspaces (id) on delete cascade,
  day date not null,
  tokens bigint not null default 0 check (tokens >= 0),
  primary key (workspace_id, day)
);
alter table app.coach_org_days enable row level security;

comment on table app.coach_org_days is
  'The tokens the readers of one organisation drew in one day. Its super administrator is shown yesterday''s as a quarter of the ceiling and nothing finer.';

create unlogged table app.coach_day_salts (
  day date primary key,
  salt bytea not null
);
alter table app.coach_day_salts enable row level security;

comment on table app.coach_day_salts is
  'A random value for each day, mixed into the digest a person is counted under. Deleted when the day has passed: the counts of an earlier day can then be tied to nobody.';

create unlogged table app.coach_person_days (
  day date not null,
  person_key bytea not null,
  turns int not null default 0 check (turns >= 0),
  primary key (day, person_key)
);
alter table app.coach_person_days enable row level security;

comment on table app.coach_person_days is
  'How many turns one person took today, under a digest of the day''s salt and their Google subject. Rows of earlier days are deleted by app.coach_sweep, on the next call of the coach or the next sign-in of anybody.';

create unlogged table app.coach_reservations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references app.workspaces (id) on delete cascade,
  day date not null,
  person_key bytea not null,
  tokens int not null check (tokens >= 0),
  made_at timestamptz not null default clock_timestamp(),
  settled boolean not null default false,
  unique (workspace_id, id)
);
alter table app.coach_reservations enable row level security;
create index coach_reservations_made_idx on app.coach_reservations (made_at);

comment on table app.coach_reservations is
  'The worst case of one call to the provider, taken before the call and lowered after it to what the provider counted. Kept ten minutes: long enough for the ceiling of 60 seconds and for settling, no longer.';

insert into app.error_status (code, status) values
  ('COACH_OFF', 403),
  ('COACH_BUSY', 429),
  ('COACH_LIMIT_SERVICE', 429),
  ('COACH_LIMIT_ORGANISATION', 429),
  ('COACH_LIMIT_PERSON', 429);

-- ─── Reading the row ────────────────────────────────────────────────────────

create function app.coach_ready(c app.coach_config) returns boolean
language sql immutable
set search_path = ''
as $$
  -- Whether the operator has done everything: the same as the table's check,
  -- read where a function needs to say it.
  select coalesce(
    c.enabled
    and c.provider is not null and c.model is not null and c.proof_hash is not null
    and c.evaluated_prompt is not null
    and c.evaluated_provider = c.provider and c.evaluated_model = c.model,
    false
  )
$$;

comment on function app.coach_ready(app.coach_config) is
  'Whether the coach is switched on by the operator with a provider, a proof and an evaluation of that provider and model.';

create function app.coach_person_key(google_sub text, lock_day boolean default false) returns bytea
language plpgsql
set search_path = ''
as $$
declare
  v_salt bytea;
begin
  select s.salt into v_salt from app.coach_day_salts s where s.day = app.today();
  if v_salt is null and lock_day then
    insert into app.coach_day_salts (day, salt)
    values (
      app.today(),
      sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8'))
    )
    on conflict (day) do nothing;
    select s.salt into v_salt from app.coach_day_salts s where s.day = app.today();
  end if;
  if v_salt is null then
    return null;
  end if;
  return sha256(v_salt || convert_to(google_sub, 'UTF8'));
end
$$;

comment on function app.coach_person_key(text, boolean) is
  'The digest a person is counted under today: the day''s salt and their Google subject. Makes the salt of the day when asked to and there is none.';

create function app.coach_sweep() returns void
language plpgsql
set search_path = ''
as $$
declare
  v_day date := app.today();
begin
  -- Yesterday goes: its salt first, so that its counts name nobody.
  delete from app.coach_day_salts s where s.day < v_day;
  delete from app.coach_person_days p where p.day < v_day;
  delete from app.coach_org_days o where o.day < v_day - 2;
  delete from app.coach_days d where d.day < v_day - 30;
  delete from app.coach_reservations r where r.made_at < clock_timestamp() - interval '10 minutes';
end
$$;

comment on function app.coach_sweep() is
  'Deletes what the coach''s counters no longer need: the salts and the per-person rows of earlier days, reservations older than ten minutes, an organisation''s days after two and the service''s after thirty. Run by every call of the coach and by the hourly sweep of ordinary traffic.';

-- ─── What only the operator can do ──────────────────────────────────────────

create function app.coach_set_provider(
  provider text, name text, places text, retention_line text, model text
) returns void
language plpgsql
set search_path = ''
as $$
begin
  if provider is null or provider not in ('groq', 'cloudflare') then
    raise exception 'The provider is groq or cloudflare.';
  end if;
  if coalesce(btrim(name), '') = '' or coalesce(btrim(places), '') = ''
    or coalesce(btrim(retention_line), '') = '' or coalesce(btrim(model), '') = ''
  then
    raise exception 'Give the provider''s name, where it processes, the sentence on what it keeps, and the model.';
  end if;
  -- A changed provider or model has not been evaluated: the coach goes off
  -- until the suite has passed on it and the operator switches it on again.
  -- A run that has started keeps the provider, the places and the sentence
  -- its reviewers were told (app.cycles.coach_told, migration 0081): after
  -- a change of any of the three, the coach is not offered for that run.
  update app.coach_config c
  set provider = coach_set_provider.provider,
      provider_name = btrim(name),
      provider_places = btrim(places),
      retention_line = btrim(coach_set_provider.retention_line),
      model = btrim(coach_set_provider.model),
      enabled = c.enabled
        and c.evaluated_provider is not distinct from coach_set_provider.provider
        and c.evaluated_model is not distinct from btrim(coach_set_provider.model),
      updated_at = now()
  where c.id;
  perform app.platform_audit(
    'PLATFORM_COACH_PROVIDER_SET', 'PLATFORM', null, null,
    jsonb_build_object('provider', provider, 'model', btrim(model))
  );
end
$$;

comment on function app.coach_set_provider(text, text, text, text, text) is
  'Operator: names the model provider of the coach, where it processes, the one sentence the notices say on what it keeps, and the model. A provider or model that was not evaluated turns the coach off. Runs already started were told the earlier provider, places and sentence: the coach is no longer offered for them.';

create function app.coach_set_proof(proof text) returns void
language plpgsql
set search_path = ''
as $$
begin
  if proof is null or char_length(proof) < 32 or char_length(proof) > 200 then
    raise exception 'The proof is 32 to 200 characters. Make it with: openssl rand -hex 32';
  end if;
  update app.coach_config c
  set proof_hash = sha256(convert_to(proof, 'UTF8')), updated_at = now()
  where c.id;
  perform app.platform_audit('PLATFORM_COACH_PROOF_SET');
end
$$;

comment on function app.coach_set_proof(text) is
  'Operator: stores the digest of the proof the Edge Function sends with every reservation. The proof itself is a secret of the function and is not kept.';

create function app.coach_set_evaluated(provider text, model text, prompt_hash text) returns void
language plpgsql
set search_path = ''
as $$
begin
  if provider is null or model is null or prompt_hash is null or prompt_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Give the three values the evaluation suite printed: provider, model and the digest of the prompt.';
  end if;
  update app.coach_config c
  set evaluated_provider = coach_set_evaluated.provider,
      evaluated_model = coach_set_evaluated.model,
      evaluated_prompt = coach_set_evaluated.prompt_hash,
      evaluated_on = app.today(),
      enabled = c.enabled
        and c.provider is not distinct from coach_set_evaluated.provider
        and c.model is not distinct from coach_set_evaluated.model,
      updated_at = now()
  where c.id;
  perform app.platform_audit(
    'PLATFORM_COACH_EVALUATED', 'PLATFORM', null, null,
    jsonb_build_object('provider', provider, 'model', model, 'prompt', left(prompt_hash, 12))
  );
end
$$;

comment on function app.coach_set_evaluated(text, text, text) is
  'Operator: records that the evaluation suite passed on this provider, model and prompt. The function is refused a reservation unless it runs exactly these three.';

create function app.coach_enable(enable boolean) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_config app.coach_config;
begin
  select c.* into v_config from app.coach_config c where c.id for update;
  if coalesce(enable, false) then
    if v_config.provider is null or v_config.model is null then
      raise exception 'Name the provider first: app.coach_set_provider.';
    end if;
    if v_config.proof_hash is null then
      raise exception 'Store the proof first: app.coach_set_proof.';
    end if;
    if v_config.evaluated_prompt is null
      or v_config.evaluated_provider is distinct from v_config.provider
      or v_config.evaluated_model is distinct from v_config.model
    then
      raise exception 'The evaluation suite has not passed on this provider and model: app.coach_set_evaluated.';
    end if;
  end if;
  update app.coach_config c
  set enabled = coalesce(enable, false), updated_at = now()
  where c.id;
  perform app.platform_audit(
    'PLATFORM_COACH_SET', 'PLATFORM', null, null,
    jsonb_build_object('enabled', coalesce(enable, false))
  );
end
$$;

comment on function app.coach_enable(boolean) is
  'Operator: switches the coach on for the service, or off at once for everyone. On is refused until a provider, a proof and a matching evaluation are all set.';

create function app.coach_open_to_all(open boolean) returns void
language plpgsql
set search_path = ''
as $$
begin
  update app.coach_config c
  set open_to_all = coalesce(open, false), updated_at = now()
  where c.id;
  perform app.platform_audit(
    'PLATFORM_COACH_OPEN_SET', 'PLATFORM', null, null,
    jsonb_build_object('openToAll', coalesce(open, false))
  );
end
$$;

comment on function app.coach_open_to_all(boolean) is
  'Operator: while on, every organisation may switch the coach on without being allowed one by one (app.coach_allow). Off as the migrations leave it.';

create function app.coach_set_ceilings(
  service_tokens_per_day int,
  service_requests_per_day int,
  service_tokens_per_minute int,
  org_tokens_per_day int,
  person_turns_per_day int,
  request_tokens_max int default 7500
) returns void
language plpgsql
set search_path = ''
as $$
begin
  if service_tokens_per_day is null or service_requests_per_day is null
    or org_tokens_per_day is null or person_turns_per_day is null or request_tokens_max is null
  then
    raise exception 'Give every ceiling. Only the ceiling of 60 seconds may be null, which lifts it.';
  end if;
  update app.coach_config c
  set service_tokens_per_day = coach_set_ceilings.service_tokens_per_day,
      service_requests_per_day = coach_set_ceilings.service_requests_per_day,
      service_tokens_per_minute = coach_set_ceilings.service_tokens_per_minute,
      org_tokens_per_day = coach_set_ceilings.org_tokens_per_day,
      person_turns_per_day = coach_set_ceilings.person_turns_per_day,
      request_tokens_max = coach_set_ceilings.request_tokens_max,
      updated_at = now()
  where c.id;
  perform app.platform_audit(
    'PLATFORM_COACH_CEILINGS_SET', 'PLATFORM', null, null,
    jsonb_build_object(
      'serviceTokensPerDay', service_tokens_per_day,
      'serviceRequestsPerDay', service_requests_per_day,
      'serviceTokensPerMinute', service_tokens_per_minute,
      'orgTokensPerDay', org_tokens_per_day,
      'personTurnsPerDay', person_turns_per_day,
      'requestTokensMax', request_tokens_max
    )
  );
end
$$;

comment on function app.coach_set_ceilings(int, int, int, int, int, int) is
  'Operator: the ceilings of the coach. Keep the service''s below the provider''s free allowance: nothing else stands between a busy day and the provider''s own refusal.';

create function app.coach_usage() returns table (
  day date,
  tokens bigint,
  requests int,
  limit_reached boolean,
  useful_yes int,
  useful_no int
)
language sql stable
set search_path = ''
as $$
  select d.day, d.tokens, d.requests, d.limit_reached, d.useful_yes, d.useful_no
  from app.coach_days d
  order by d.day desc
$$;

comment on function app.coach_usage() is
  'Operator: what the coach drew on each of the last days, for the whole service, and the yes and no counts. No organisation and no person.';

revoke all on all functions in schema app from public, anon, authenticated;
