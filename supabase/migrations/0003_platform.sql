-- Orbit platform, migration 0003: the platform's own settings, the plan, and
-- the two lists only the operator can change.

create table app.platform_settings (
  id boolean primary key default true check (id),
  preview boolean not null default true,
  workspace_creation_open boolean not null default true,
  read_only boolean not null default false,
  notice text null check (notice is null or char_length(notice) <= 300),
  max_workspaces int not null default 80 check (max_workspaces >= 0),
  max_workspaces_per_day int not null default 10 check (max_workspaces_per_day >= 0),
  db_base_mb int not null default 30,
  db_soft_limit_mb int not null default 350,
  db_hard_limit_mb int not null default 430,
  disk_factor numeric not null default 1.3 check (disk_factor >= 1),
  db_bytes bigint not null default 0,
  db_bytes_at timestamptz null,
  updated_at timestamptz not null default now(),
  check (db_soft_limit_mb <= db_hard_limit_mb)
);
alter table app.platform_settings enable row level security;

comment on table app.platform_settings is
  'One row. The switches the operator holds, the size limits of the whole database, and its size as last measured.';
comment on column app.platform_settings.preview is
  'While true only the addresses of app.preview_addresses may create a workspace, and every page says the instance is a preview.';
comment on column app.platform_settings.db_bytes is
  'pg_database_size as last measured, refreshed by any writing call that finds it older than 60 seconds.';
comment on column app.platform_settings.disk_factor is
  'How many bytes of disk one counted byte may take. Held by the budget tests.';

insert into app.platform_settings (id) values (true);

create table app.plans (
  code text primary key,
  -- the byte budget of a workspace, and the margin above it within which a
  -- change that adds nothing but an audit row is still accepted
  budget_bytes bigint not null check (budget_bytes > 0),
  margin_percent int not null default 5 check (margin_percent between 0 and 100),
  -- ceilings of a workspace: not the protection (the budget is), they keep
  -- single calls small and inside the time limit
  max_people int not null,
  max_org_units int not null,
  max_surveys int not null,
  max_versions_per_survey int not null,
  survey_text_bytes int not null,
  max_questions int not null,
  max_cycles int not null,
  max_open_cycles int not null,
  max_ratees int not null,
  max_assignments int not null,
  assignment_text_bytes int not null,
  settings_bytes int not null,
  logo_bytes int not null check (logo_bytes <= 30000),
  audit_facts_bytes int not null check (audit_facts_bytes <= 1000),
  -- limits of an account
  max_workspaces_owned int not null,
  max_workspaces_created_30d int not null,
  max_memberships int not null,
  -- rates of an account, enforced by the pre-request hook
  calls_per_minute int not null,
  writes_per_minute int not null,
  answers_per_minute int not null,
  logos_per_hour int not null,
  exports_per_day int not null,
  creations_per_day int not null,
  people_added_per_day int not null,
  bytes_out_per_day bigint not null
);
alter table app.plans enable row level security;

comment on table app.plans is
  'One row per plan, one column per limit. A workspace is on one plan; the limits of an account are those of the plan named free.';

insert into app.plans (
  code, budget_bytes, margin_percent,
  max_people, max_org_units, max_surveys, max_versions_per_survey,
  survey_text_bytes, max_questions, max_cycles, max_open_cycles,
  max_ratees, max_assignments, assignment_text_bytes,
  settings_bytes, logo_bytes, audit_facts_bytes,
  max_workspaces_owned, max_workspaces_created_30d, max_memberships,
  calls_per_minute, writes_per_minute, answers_per_minute, logos_per_hour,
  exports_per_day, creations_per_day, people_added_per_day, bytes_out_per_day
) values (
  'free', 8000000, 5,
  50, 60, 6, 5,
  100000, 60, 8, 2,
  40, 400, 3000,
  120000, 30000, 1000,
  2, 3, 10,
  120, 20, 40, 20,
  5, 10, 100, 20000000
);

create table app.preview_addresses (
  email text primary key check (email = lower(btrim(email)) and char_length(email) <= 254),
  added_at timestamptz not null default now()
);
alter table app.preview_addresses enable row level security;

comment on table app.preview_addresses is
  'The verified addresses that may create a workspace while the instance is a preview. Operator only.';

create table app.blocked_subjects (
  google_sub text primary key,
  reason text not null default '' check (char_length(reason) <= 300),
  at timestamptz not null default now()
);
alter table app.blocked_subjects enable row level security;

comment on table app.blocked_subjects is
  'Google accounts the operator has shut out for good. The list outlives the account: deleting it and signing up again does not escape it. Operator only.';

create function app.settings() returns app.platform_settings
language sql stable
set search_path = ''
as $$
  select s from app.platform_settings s where s.id
$$;

create function app.account_plan() returns app.plans
language sql stable
set search_path = ''
as $$
  select p from app.plans p where p.code = 'free'
$$;

comment on function app.account_plan() is
  'The limits of an account. An account is on no plan of its own; it has those of the free plan.';

revoke all on all functions in schema app from public, anon, authenticated;
