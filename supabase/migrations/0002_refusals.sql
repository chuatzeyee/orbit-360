-- Orbit platform, migration 0002: how a function says no.
--
-- A refusal is raised inside the function and caught by the function's own
-- handler, which RETURNS it as the answer with the HTTP status set through
-- response.status. The function's work is undone (the block is a savepoint)
-- but the call's transaction commits, and with it the count the pre-request
-- hook made. So a refused call is counted like any other.

create table app.error_status (
  code text primary key,
  status int not null check (status between 400 and 599)
);
alter table app.error_status enable row level security;

comment on table app.error_status is
  'The one HTTP status of every refusal code: the contract''s closed set and the platform''s nine additions.';

insert into app.error_status (code, status) values
  -- the platform's registry
  ('VALIDATION_FAILED', 400),
  ('MALFORMED_REQUEST', 400),
  ('UNAUTHENTICATED', 401),
  ('FORBIDDEN', 403),
  ('REQUEST_HEADER_MISSING', 403),
  ('NOT_FOUND', 404),
  ('CONFLICT', 409),
  ('PAYLOAD_TOO_LARGE', 413),
  ('UNSUPPORTED_MEDIA_TYPE', 415),
  ('RATE_LIMITED', 429),
  ('INTERNAL_ERROR', 500),
  ('SERVICE_UNAVAILABLE', 503),
  -- added by the multi-tenant platform
  ('EMAIL_NOT_VERIFIED', 403),
  ('ACCOUNT_BLOCKED', 403),
  ('WORKSPACE_SUSPENDED', 403),
  ('PREVIEW_ONLY', 403),
  ('ASSIGNMENT_HELD', 403),
  ('PERSON_LINKED', 409),
  ('QUOTA_EXCEEDED', 409),
  ('PLATFORM_FULL', 503),
  -- identity and administration
  ('ACCOUNT_NOT_MANAGEABLE', 403),
  ('OWN_ACCOUNT', 403),
  ('LAST_SUPER_ADMIN', 409),
  ('USERNAME_TAKEN', 409),
  ('PERSON_CHANGED', 409),
  ('PERSON_EMAIL_TAKEN', 409),
  ('PERSON_MANAGER_LOOP', 409),
  ('PERSON_MANAGER_NOT_ACTIVE', 409),
  ('PERSON_ORG_NOT_VALID', 422),
  ('ORG_UNIT_IN_USE', 409),
  ('ORG_UNIT_TAKEN', 409),
  -- site settings
  ('SITE_SETTINGS_STALE', 409),
  ('SITE_LOGO_NOT_ACCEPTED', 422),
  ('SITE_POLICY_NOT_ACCEPTED', 422),
  -- questionnaires
  ('SURVEY_CHANGED', 409),
  ('SURVEY_DRAFT_UNCHANGED', 409),
  ('SURVEY_NOT_COMPLETE', 409),
  ('SURVEY_NO_DRAFT', 409),
  ('SURVEY_TITLE_TAKEN', 409),
  ('SURVEY_TRANSITION_NOT_ALLOWED', 409),
  ('SURVEY_VERSION_UNREADABLE', 500),
  -- runs and assignments
  ('ASSIGNMENT_ALREADY_EXISTS', 409),
  ('ASSIGNMENT_RATEE_NOT_IN_CYCLE', 400),
  ('ASSIGNMENT_RATER_GROUP_NOT_IN_USE', 400),
  ('ASSIGNMENT_RELATIONSHIP_NOT_HELD', 400),
  ('ASSIGNMENT_SELF_RULE_BROKEN', 400),
  ('CYCLE_ARCHIVED', 409),
  ('CYCLE_HAS_NO_RATEES', 409),
  ('CYCLE_NAME_TAKEN', 409),
  ('CYCLE_NOT_DRAFT', 409),
  ('CYCLE_NOT_READY', 409),
  ('CYCLE_PERSON_NOT_AVAILABLE', 400),
  ('CYCLE_REPORT_TEMPLATE_FROZEN', 409),
  ('CYCLE_REPORT_TEMPLATE_STALE', 409),
  ('CYCLE_RESULTS_ALREADY_RELEASED', 409),
  ('CYCLE_RESULTS_NOT_READY', 409),
  ('CYCLE_RESULTS_NOT_RELEASED', 409),
  ('CYCLE_SMALL_GROUPS_NOT_CONFIRMED', 409),
  ('CYCLE_SURVEY_VERSION_FIXED', 409),
  ('CYCLE_SURVEY_VERSION_NOT_AVAILABLE', 400),
  ('CYCLE_TRANSITION_NOT_ALLOWED', 409),
  -- answering
  ('ASSIGNMENT_ALREADY_SUBMITTED', 409),
  ('ASSIGNMENT_ANSWERS_NEEDED', 409),
  ('ASSIGNMENT_ANSWERS_NOT_VALID', 409),
  ('ASSIGNMENT_CYCLE_CLOSED', 409),
  ('ASSIGNMENT_OUT_OF_DATE', 409),
  -- reports, templates and exports
  ('REPORT_CYCLE_NOT_CLOSED', 409),
  ('REPORT_NOT_FOUND', 404),
  ('REPORT_NOT_RELEASED', 403),
  ('REPORT_RESULTS_NOT_READY', 409),
  ('REPORT_TEMPLATE_DOES_NOT_FIT', 422),
  ('REPORT_TEMPLATE_NOT_FOUND', 404),
  ('REPORT_TEMPLATE_NOT_ON_OFFER', 409),
  ('REPORT_TEMPLATE_READ_ONLY', 409),
  ('RESULTS_COMPUTATION_IN_PROGRESS', 409),
  ('RESULTS_NOT_RECOMPUTABLE', 409),
  ('EXPORT_CYCLE_NOT_CLOSED', 409),
  ('EXPORT_RATEE_NOT_IN_CYCLE', 409),
  ('EXPORT_RESULTS_NOT_READY', 409);

create table app.faults (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  function_name text not null,
  sqlstate text not null,
  message text not null check (char_length(message) <= 500)
);
alter table app.faults enable row level security;
create index faults_at_idx on app.faults (at desc);

comment on table app.faults is
  'Errors that were not refusals of ours: a bug made visible beyond the one day of logs. No argument of the call is kept. The newest 2,000 rows.';

create function app.refuse(
  code text,
  message text default null,
  details jsonb default null
) returns void
language plpgsql
set search_path = ''
as $$
begin
  -- The whole refusal travels in the message, so that the handler needs
  -- nothing but SQLSTATE and SQLERRM to give it back.
  raise exception using
    errcode = 'ORBIT',
    message = jsonb_build_object(
      'code', code,
      'message', coalesce(message, code),
      'details', details
    )::text;
end
$$;

comment on function app.refuse(text, text, jsonb) is
  'Refuses the call: raises with SQLSTATE ORBIT, to be caught by the calling api function and returned through app.refusal.';

create function app.refusal(
  state text,
  message text,
  function_name text
) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_refusal jsonb;
  v_code text;
  v_status int;
  v_sentence text;
  v_details jsonb;
begin
  if state = 'ORBIT' then
    v_refusal := message::jsonb;
    v_code := v_refusal ->> 'code';
    v_sentence := v_refusal ->> 'message';
    v_details := v_refusal -> 'details';
  elsif state = '23505' then
    -- Two calls raced for the same unique value; the second lost.
    v_code := 'CONFLICT';
    v_sentence := 'Someone else made the same change a moment ago. Read it again.';
  elsif state in ('55P03', '40001', '40P01') then
    v_code := 'SERVICE_UNAVAILABLE';
    v_sentence := 'Orbit is busy. Try again in a moment.';
  else
    v_code := 'INTERNAL_ERROR';
    v_sentence := 'Something went wrong on our side.';
    insert into app.faults (function_name, sqlstate, message)
    values (function_name, state, left(message, 500));
    if (select count(*) from app.faults) > 2000 then
      delete from app.faults f
      where f.at < (
        select f2.at from app.faults f2 order by f2.at desc offset 1999 limit 1
      );
    end if;
  end if;

  select e.status into v_status from app.error_status e where e.code = v_code;
  if v_status is null then
    v_status := 500;
  end if;
  perform set_config('response.status', v_status::text, true);
  return jsonb_build_object(
    'code', v_code,
    'message', v_sentence,
    'details', v_details,
    'hint', v_sentence
  );
end
$$;

comment on function app.refusal(text, text, text) is
  'Turns a caught error into the answer of the call, with its HTTP status. A refusal of ours keeps its code; anything else is INTERNAL_ERROR and a row of app.faults.';

create function app.today() returns date
language sql stable
set search_path = ''
as $$
  select (now() at time zone 'UTC')::date
$$;

comment on function app.today() is
  'The day of the call, in UTC: the window of every daily limit.';

create function app.ok(result jsonb) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_user uuid := app.uuid_or_null(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
  );
begin
  -- What leaves is counted against the account's daily allowance of answers
  -- out, which the pre-request hook enforces (app.rate_days is created with
  -- the hook, in 0005).
  if v_user is not null then
    insert into app.rate_days as d (user_id, day, bytes_out)
    values (v_user, app.today(), octet_length(result::text))
    on conflict (user_id, day)
    do update set bytes_out = d.bytes_out + excluded.bytes_out;
  end if;
  return result;
end
$$;

comment on function app.ok(jsonb) is
  'The answer of a call that succeeded. Adds its length to the bytes the account has drawn today.';

revoke all on all functions in schema app from public, anon, authenticated;
