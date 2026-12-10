-- Runs ("cycles"), their reviewer groups, reviewees, assignments and answers.
-- The checks here hold even if a function is wrong: an anonymous group never
-- has a minimum under three; an assignment's answers belong to the one Google
-- account that first opened it, and that account never changes.

create table app.cycles (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references app.workspaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 500 and app.one_line(name)),
  description text null check (description is null or char_length(description) <= 2000),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'ACTIVE', 'CLOSED', 'ARCHIVED')),
  start_date date not null,
  end_date date not null,
  survey_version_id uuid not null,
  report_template_version_id uuid not null references app.report_template_versions (id),
  reserved_bytes bigint not null default 0 check (reserved_bytes >= 0),
  results_status text null check (
    results_status in ('NOT_COMPUTED', 'COMPUTING', 'COMPUTED', 'FAILED')
  ),
  results_computed_at timestamptz null,
  results_failure_reason text null,
  results_excluded_answer_count int null,
  results_excluded_shown_count int null,
  review_flat_bytes bigint not null default 0 check (review_flat_bytes >= 0),
  results_released boolean not null default false,
  results_release_changed_at timestamptz null,
  results_release_changed_by uuid null,
  created_at timestamptz not null default now(),
  created_by uuid not null,
  activated_at timestamptz null,
  activated_by uuid null,
  closed_at timestamptz null,
  closed_by uuid null,
  archived_at timestamptz null,
  archived_by uuid null,
  unique (workspace_id, id),
  foreign key (workspace_id, survey_version_id) references app.survey_versions (workspace_id, id),
  foreign key (workspace_id, created_by) references app.people (workspace_id, id),
  foreign key (workspace_id, activated_by) references app.people (workspace_id, id),
  foreign key (workspace_id, closed_by) references app.people (workspace_id, id),
  foreign key (workspace_id, archived_by) references app.people (workspace_id, id),
  foreign key (workspace_id, results_release_changed_by) references app.people (workspace_id, id),
  check (end_date >= start_date),
  -- Each stamp is present exactly from its state on.
  check ((activated_at is not null) = (status in ('ACTIVE', 'CLOSED', 'ARCHIVED'))),
  check ((activated_at is null) = (activated_by is null)),
  check ((closed_at is not null) = (status in ('CLOSED', 'ARCHIVED'))),
  check ((closed_at is null) = (closed_by is null)),
  check ((archived_at is not null) = (status = 'ARCHIVED')),
  check ((archived_at is null) = (archived_by is null)),
  check ((results_status is not null) = (status in ('CLOSED', 'ARCHIVED'))),
  check (
    not results_released
    or (status in ('CLOSED', 'ARCHIVED') and results_status = 'COMPUTED')
  ),
  check (reserved_bytes = 0 or status = 'ACTIVE')
);
alter table app.cycles enable row level security;
create unique index cycles_name_idx on app.cycles (workspace_id, lower(name));

comment on table app.cycles is
  'A run: one frozen questionnaire version put to a list of reviewees for a period. DRAFT, then ACTIVE, then CLOSED; reserved_bytes is what activation set aside for its answers. review_flat_bytes is what one submitted review counts as wherever its real size must not show (app.review_bytes). results_excluded_answer_count is every stored row that was not an answer, as the engine counts them, and is never returned; results_excluded_shown_count is the part of it that lies in shown groups, which administrators read.';

-- A run is bound to a template version of the platform or of its own
-- workspace, never of another.
create function app.cycles_template() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from app.report_template_versions v
    where v.id = new.report_template_version_id
      and (v.workspace_id is null or v.workspace_id = new.workspace_id)
  ) then
    raise exception 'A run cannot be bound to another workspace''s template.'
      using errcode = 'ORBCY';
  end if;
  return new;
end
$$;

create trigger cycles_template
  before insert or update of report_template_version_id on app.cycles
  for each row execute function app.cycles_template();

create table app.cycle_rater_groups (
  cycle_id uuid not null,
  group_type text not null check (group_type in ('SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT')),
  workspace_id uuid not null references app.workspaces (id) on delete cascade,
  is_anonymous boolean not null,
  min_responses int null,
  primary key (cycle_id, group_type),
  foreign key (workspace_id, cycle_id) references app.cycles (workspace_id, id) on delete cascade,
  -- SELF and MANAGER are never anonymous and have no minimum; PEER and
  -- DIRECT_REPORT are always anonymous; an anonymous group never has a
  -- minimum under three.
  check (is_anonymous = (group_type in ('PEER', 'DIRECT_REPORT'))),
  check (is_anonymous or min_responses is null),
  check (not is_anonymous or (min_responses is not null and min_responses >= 3))
);
alter table app.cycle_rater_groups enable row level security;

comment on table app.cycle_rater_groups is
  'The reviewer groups a run uses. An anonymous group carries the least number of responses under which nothing of it is shown, never below three.';

create table app.cycle_ratees (
  cycle_id uuid not null,
  person_id uuid not null,
  workspace_id uuid not null references app.workspaces (id) on delete cascade,
  manager_at_close uuid null,
  ratee_sub text null,
  manager_sub text null,
  primary key (cycle_id, person_id),
  foreign key (workspace_id, cycle_id) references app.cycles (workspace_id, id) on delete cascade,
  foreign key (workspace_id, person_id) references app.people (workspace_id, id),
  foreign key (workspace_id, manager_at_close) references app.people (workspace_id, id),
  check (manager_sub is null or manager_at_close is not null)
);
alter table app.cycle_ratees enable row level security;

comment on table app.cycle_ratees is
  'The reviewees of a run. manager_at_close is the reviewee''s manager when the run closed: who may read the report later, whatever the reporting line becomes. ratee_sub and manager_sub are the Google subjects of the accounts the report belongs to: a person row can pass to another account, a report never does.';

-- A report is about one human and is read by two: the reviewee and the
-- manager at close. A person row is not a human: an administrator can unlink
-- it, change its address and have another account accept it. So the report
-- records the Google subject of each of its two readers, and once recorded
-- neither changes, as the account an assignment belongs to never changes.
--   ratee_sub    the account that held the reviewee when the run started, or
--                failing that the first account to accept the person since;
--   manager_sub  the account that held the manager when the run closed, or
--                failing that the first to accept that person since.
create function app.cycle_ratees_readers() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (old.ratee_sub is not null and new.ratee_sub is distinct from old.ratee_sub)
    or (old.manager_sub is not null and new.manager_sub is distinct from old.manager_sub)
    or (old.manager_sub is not null and new.manager_at_close is distinct from old.manager_at_close)
  then
    raise exception 'The accounts a report belongs to never change.'
      using errcode = 'ORBRH';
  end if;
  return new;
end
$$;

create trigger cycle_ratees_readers
  before update on app.cycle_ratees
  for each row execute function app.cycle_ratees_readers();

create table app.assignments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references app.workspaces (id) on delete cascade,
  cycle_id uuid not null,
  rater_id uuid not null,
  ratee_id uuid not null,
  rater_group_type text not null,
  status text not null default 'PENDING' check (status in ('PENDING', 'IN_PROGRESS', 'SUBMITTED')),
  answerer_sub text null,
  opened_at timestamptz null,
  text_bytes int not null default 0 check (text_bytes >= 0),
  submitted_at timestamptz null,
  save_counter int not null default 0 check (save_counter >= 0),
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  unique (cycle_id, rater_id, ratee_id),
  foreign key (workspace_id, cycle_id) references app.cycles (workspace_id, id) on delete cascade,
  foreign key (workspace_id, rater_id) references app.people (workspace_id, id),
  foreign key (cycle_id, ratee_id) references app.cycle_ratees (cycle_id, person_id)
    on delete cascade,
  foreign key (cycle_id, rater_group_type) references app.cycle_rater_groups (cycle_id, group_type)
    on delete cascade,
  check ((rater_group_type = 'SELF') = (rater_id = ratee_id)),
  check ((submitted_at is not null) = (status = 'SUBMITTED')),
  -- Answers exist only under the account that opened the review.
  check (status = 'PENDING' or answerer_sub is not null)
);
alter table app.assignments enable row level security;
create index assignments_rater_idx on app.assignments (workspace_id, rater_id);
create index assignments_ratee_idx on app.assignments (cycle_id, ratee_id);

comment on table app.assignments is
  'Who reviews whom in a run. answerer_sub is the Google subject of the account that first opened the review, or the one it was sealed to when its holder left; only that account reads, saves or submits.';

create function app.assignments_answerer() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.answerer_sub is not null and new.answerer_sub is distinct from old.answerer_sub then
    raise exception 'The account an assignment belongs to never changes.'
      using errcode = 'ORBAS';
  end if;
  return new;
end
$$;

create trigger assignments_answerer
  before update on app.assignments
  for each row execute function app.assignments_answerer();

create table app.responses (
  assignment_id uuid not null,
  question_id text not null check (char_length(question_id) <= 64),
  workspace_id uuid not null references app.workspaces (id) on delete cascade,
  numeric_value int null,
  text_value text null check (text_value is null or char_length(text_value) <= 5000),
  selected_option_ids text null check (
    selected_option_ids is null or char_length(selected_option_ids) <= 2000
  ),
  saved_at timestamptz not null default now(),
  primary key (assignment_id, question_id),
  foreign key (workspace_id, assignment_id) references app.assignments (workspace_id, id)
    on delete cascade,
  check (num_nonnulls(numeric_value, text_value, selected_option_ids) = 1)
);
alter table app.responses enable row level security;

comment on table app.responses is
  'One answer of one review. No function returns a row of this table to anyone but the account the assignment belongs to.';

create function app.responses_opened() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from app.assignments a
    where a.id = new.assignment_id and a.workspace_id = new.workspace_id
      and a.answerer_sub is not null
  ) then
    raise exception 'An answer needs an assignment that an account has opened.'
      using errcode = 'ORBRS';
  end if;
  return new;
end
$$;

create trigger responses_opened
  before insert or update on app.responses
  for each row execute function app.responses_opened();

-- What the bytes of one answer count as, beside the fixed cost of its row.
create function app.answer_bytes(r app.responses) returns int
language sql immutable
set search_path = ''
as $$
  select octet_length(coalesce(r.text_value, r.selected_option_ids, ''))
$$;

-- The counted bytes of a workspace, now with the rows of the domain. The
-- answers of a run in progress are not in it: they are paid for by the run's
-- reservation and enter the count when the run closes.
create or replace function app.counted_bytes(ws uuid) returns bigint
language plpgsql stable
set search_path = ''
as $$
declare
  v_total bigint := 0;
begin
  select v_total + count(*) * app.cost('person') into v_total
  from app.people p where p.workspace_id = ws;
  select v_total + count(*) * app.cost('org_unit') into v_total
  from app.org_units o where o.workspace_id = ws;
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
  select v_total + count(*) * app.cost('report_template') into v_total
  from app.report_templates t where t.workspace_id = ws;
  select v_total + coalesce(sum(
    app.cost('report_template_version') + octet_length(v.definition::text)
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
  select v_total + coalesce(sum(app.cost('answer') + app.answer_bytes(r)), 0) into v_total
  from app.responses r
  join app.assignments a on a.id = r.assignment_id
  join app.cycles c on c.id = a.cycle_id
  where r.workspace_id = ws and c.status <> 'ACTIVE';
  return v_total;
end
$$;

revoke all on all functions in schema app from public, anon, authenticated;
