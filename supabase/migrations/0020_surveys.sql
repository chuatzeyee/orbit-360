-- Questionnaires. A questionnaire is a draft, kept as one document with an
-- edit counter, and the versions published from it. A version is frozen: its
-- canonical text is stored exactly as it was sent, with the checksum taken
-- over those bytes, and nothing but its withdrawal can ever change.

-- New limits of the plan, for the report templates of 0023. They sit here so
-- that every later migration can read them.
alter table app.plans
  add column max_report_templates int not null default 4,
  add column max_versions_per_template int not null default 5,
  add column report_template_bytes int not null default 60000;

create table app.surveys (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references app.workspaces (id) on delete cascade,
  status text not null default 'DRAFT' check (status in ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  title text not null check (char_length(title) between 1 and 500),
  draft jsonb null check (draft is null or octet_length(draft::text) <= 100000),
  edit_counter int not null default 0 check (edit_counter >= 0),
  created_at timestamptz not null default now(),
  created_by uuid not null,
  updated_at timestamptz not null default now(),
  updated_by uuid not null,
  unique (workspace_id, id),
  foreign key (workspace_id, created_by) references app.people (workspace_id, id),
  foreign key (workspace_id, updated_by) references app.people (workspace_id, id),
  check (status <> 'DRAFT' or draft is not null)
);
alter table app.surveys enable row level security;
create unique index surveys_title_idx on app.surveys (workspace_id, lower(title));

comment on table app.surveys is
  'A questionnaire: its draft as one document, and the counter every save must quote. The title is that of the draft, or of the latest version when there is no draft.';

create table app.survey_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references app.workspaces (id) on delete cascade,
  survey_id uuid not null,
  version_number int not null check (version_number >= 1),
  canonical_text text not null check (octet_length(canonical_text) <= 100000),
  checksum text not null check (
    checksum = encode(sha256(convert_to(canonical_text, 'UTF8')), 'hex')
  ),
  question_count int not null check (question_count >= 1),
  text_question_count int not null check (text_question_count between 0 and question_count),
  published_at timestamptz not null default now(),
  published_by uuid not null,
  withdrawn_at timestamptz null,
  withdrawn_by uuid null,
  unique (workspace_id, id),
  unique (survey_id, version_number),
  foreign key (workspace_id, survey_id) references app.surveys (workspace_id, id),
  foreign key (workspace_id, published_by) references app.people (workspace_id, id),
  foreign key (workspace_id, withdrawn_by) references app.people (workspace_id, id),
  check ((withdrawn_at is null) = (withdrawn_by is null))
);
alter table app.survey_versions enable row level security;

comment on table app.survey_versions is
  'A published questionnaire, frozen. The canonical text is the engine''s, byte for byte as the browser sent it; the checksum is taken over those bytes and the table checks it on every insert. There is no second copy of the definition.';

create function app.survey_versions_frozen() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    -- Only the cascade from a workspace's deletion removes a version.
    if not exists (select 1 from app.workspaces w where w.id = old.workspace_id) then
      return old;
    end if;
  elsif tg_op = 'UPDATE'
    and (to_jsonb(new) - 'withdrawn_at' - 'withdrawn_by')
      = (to_jsonb(old) - 'withdrawn_at' - 'withdrawn_by')
  then
    return new;
  end if;
  raise exception 'A published version is frozen (% on app.survey_versions).', tg_op
    using errcode = 'ORBSV';
end
$$;

create trigger survey_versions_frozen
  before update or delete on app.survey_versions
  for each row execute function app.survey_versions_frozen();

create trigger survey_versions_no_truncate
  before truncate on app.survey_versions
  for each statement execute function app.survey_versions_frozen();

-- The cost of a row of every kind the domain brings. The questionnaire, the
-- version, the template and the run are charged their text on top.
create or replace function app.cost(kind text) returns int
language plpgsql immutable
set search_path = ''
as $$
begin
  return case kind
    when 'person' then 1000
    when 'org_unit' then 550
    when 'survey' then 400
    when 'survey_version' then 400
    when 'report_template' then 400
    when 'report_template_version' then 400
    when 'cycle' then 1200
    when 'rater_group' then 150
    when 'ratee' then 250
    when 'assignment' then 450
    when 'answer' then 220
    when 'result_group' then 150
    when 'result_cell' then 300
    when 'audit' then 350
  end;
end
$$;

revoke all on all functions in schema app from public, anon, authenticated;
