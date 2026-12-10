-- Orbit platform, migration 0007: the audit trail.
--
-- A row is written in the same transaction as the change it records, so the
-- two stand or fall together. Rows are numbered per workspace and identified
-- by a random value: nothing in a row a workspace can read counts anything
-- platform-wide. A row is never changed, and never deleted except with its
-- workspace.

create table app.audit_logs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid null references app.workspaces (id) on delete cascade,
  seq int null,
  at timestamptz not null default now(),
  actor_person_id uuid null,
  actor_user_id uuid null,
  action text not null,
  entity_type text null,
  entity_id text null check (entity_id is null or char_length(entity_id) <= 64),
  entity_label text null check (entity_label is null or char_length(entity_label) <= 200),
  facts jsonb not null default '{}'::jsonb check (octet_length(facts::text) <= 1000),
  unique (workspace_id, seq),
  check ((workspace_id is null) = (seq is null)),
  check (
    entity_type is null or entity_type in (
      'USER', 'SURVEY', 'CYCLE', 'EXPORT_JOB', 'ORG_UNIT', 'REPORT_TEMPLATE',
      'SITE_SETTINGS', 'WORKSPACE', 'PLATFORM'
    )
  ),
  check (
    -- an event of the platform itself, which no browser role is ever sent
    (workspace_id is null and action ~ '^(PLATFORM|WORKSPACE)_[A-Z_]+$')
    or action in (
      -- the contract's closed set
      'SIGN_IN_SUCCEEDED', 'SIGN_IN_FAILED', 'ACCOUNT_LOCKED', 'ACCOUNT_UNLOCKED',
      'PASSWORD_CHANGED', 'PASSWORD_RESET', 'USER_DEACTIVATED', 'USER_REACTIVATED',
      'ROLE_CHANGED', 'USER_CREATED', 'USER_CHANGED', 'PEOPLE_IMPORTED',
      'ORG_UNIT_ADDED', 'ORG_UNIT_CHANGED', 'ORG_UNIT_REMOVED',
      'SURVEY_CREATED', 'SURVEY_PUBLISHED', 'SURVEY_DRAFT_DELETED',
      'SURVEY_DRAFT_STARTED', 'SURVEY_DRAFT_DISCARDED', 'SURVEY_ARCHIVED',
      'SURVEY_RESTORED', 'SURVEY_VERSION_WITHDRAWN', 'SURVEY_VERSION_RETURNED',
      'SURVEY_IMAGE_ADDED', 'SURVEY_IMAGE_CHANGED', 'SURVEY_IMAGES_REORDERED',
      'SURVEY_IMAGE_REMOVED',
      'CYCLE_CREATED', 'CYCLE_DRAFT_DELETED', 'CYCLE_CONFIGURATION_CHANGED',
      'CYCLE_END_DATE_CHANGED', 'CYCLE_RATEES_CHANGED', 'ASSIGNMENTS_GENERATED',
      'ASSIGNMENTS_UPLOAD_APPLIED', 'ASSIGNMENT_ADDED', 'ASSIGNMENT_REMOVED',
      'CYCLE_ACTIVATED', 'CYCLE_CLOSED', 'CYCLE_ARCHIVED', 'RESULTS_RELEASED',
      'RESULTS_WITHDRAWN', 'REVIEW_SESSIONS_GENERATED', 'REVIEW_SESSIONS_CHANGED',
      'RESULTS_RECOMPUTED', 'REPORT_READ', 'EXPORT_REQUESTED', 'EXPORT_DOWNLOADED',
      'REPORT_TEMPLATE_CREATED', 'REPORT_TEMPLATE_PUBLISHED',
      'REPORT_TEMPLATE_VERSION_WITHDRAWN', 'REPORT_TEMPLATE_VERSION_RESTORED',
      'REPORT_TEMPLATE_ARCHIVED', 'REPORT_TEMPLATE_RESTORED',
      'CYCLE_REPORT_TEMPLATE_CHANGED', 'REPORT_PREVIEWED', 'SITE_SETTINGS_CHANGED',
      -- added by the multi-tenant platform; there is none for a decline or a sign-in
      'MEMBERSHIP_ACCEPTED', 'MEMBERSHIP_UNLINKED', 'MEMBERSHIP_LEFT',
      'WORKSPACE_CREATED', 'WORKSPACE_DELETED', 'WORKSPACE_SUSPENDED',
      'WORKSPACE_EXPORTED', 'CYCLE_DELETED'
    )
  )
);
alter table app.audit_logs enable row level security;
create index audit_logs_platform_idx on app.audit_logs (action, at) where workspace_id is null;

comment on table app.audit_logs is
  'What was done, by whom and when. Numbered per workspace. Rows with no workspace are events of the platform and are never returned to a browser role.';

create function app.audit_logs_frozen() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE'
    and old.workspace_id is not null
    and not exists (select 1 from app.workspaces w where w.id = old.workspace_id)
  then
    -- The cascade from the deletion of its workspace: the one way a row goes.
    return old;
  end if;
  raise exception 'The audit trail is never changed (% on app.audit_logs).', tg_op
    using errcode = 'ORBAU';
end
$$;

create trigger audit_logs_no_update_or_delete
  before update or delete on app.audit_logs
  for each row execute function app.audit_logs_frozen();

create trigger audit_logs_no_truncate
  before truncate on app.audit_logs
  for each statement execute function app.audit_logs_frozen();

create function app.fit_facts(facts jsonb, most int default 1000) returns jsonb
language plpgsql immutable
set search_path = ''
as $$
declare
  v_facts jsonb := jsonb_strip_nulls(coalesce(facts, '{}'::jsonb));
  v_fitted jsonb := '{}'::jsonb;
  v_next jsonb;
  v_key text;
  v_value jsonb;
begin
  if octet_length(v_facts::text) <= most then
    return v_facts;
  end if;
  -- Too long to keep whole: long texts are cut, then facts are kept in order
  -- while they fit, and the row says that something was left out.
  for v_key, v_value in select * from jsonb_each(v_facts) loop
    if jsonb_typeof(v_value) = 'string' and char_length(v_value #>> '{}') > 60 then
      v_value := to_jsonb(left(v_value #>> '{}', 60) || '...');
    end if;
    v_next := v_fitted || jsonb_build_object(v_key, v_value);
    if octet_length(v_next::text) <= most - 20 then
      v_fitted := v_next;
    end if;
  end loop;
  return v_fitted || '{"truncated": true}'::jsonb;
end
$$;

comment on function app.fit_facts(jsonb, int) is
  'The facts of an audit row, made to fit the bound on their size.';

create function app.audit(
  ws uuid,
  actor_person uuid,
  action text,
  entity_type text,
  entity_id uuid,
  entity_label text,
  facts jsonb default null,
  mode text default 'light'
) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_facts jsonb := app.fit_facts(facts);
  v_seq int;
begin
  perform app.charge(ws, app.cost('audit') + octet_length(v_facts::text), mode);
  update app.workspace_usage u
  set audit_seq = u.audit_seq + 1
  where u.workspace_id = ws
  returning u.audit_seq into v_seq;
  insert into app.audit_logs (
    workspace_id, seq, actor_person_id, actor_user_id,
    action, entity_type, entity_id, entity_label, facts
  ) values (
    ws, v_seq, actor_person,
    app.uuid_or_null(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'),
    action, entity_type, entity_id::text, left(entity_label, 200), v_facts
  );
end
$$;

comment on function app.audit(uuid, uuid, text, text, uuid, text, jsonb, text) is
  'Writes one audit row of a workspace with the next number of its trail, and charges it to the budget in the mode given.';

create function app.platform_audit(
  action text,
  entity_type text default 'PLATFORM',
  entity_id uuid default null,
  entity_label text default null,
  facts jsonb default null
) returns void
language plpgsql
set search_path = ''
as $$
begin
  insert into app.audit_logs (
    workspace_id, seq, actor_person_id, actor_user_id,
    action, entity_type, entity_id, entity_label, facts
  ) values (
    null, null, null,
    app.uuid_or_null(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'),
    action, entity_type, entity_id::text, left(entity_label, 200), app.fit_facts(facts)
  );
end
$$;

comment on function app.platform_audit(text, text, uuid, text, jsonb) is
  'Writes one audit row of the platform itself. Such rows belong to no workspace and are read by the operator only.';

revoke all on all functions in schema app from public, anon, authenticated;
