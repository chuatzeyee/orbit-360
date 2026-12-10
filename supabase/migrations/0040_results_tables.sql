-- The results of a closed run, stored already under the minimum: what must
-- not be shown is not in these tables at all. A group that too few answered
-- for keeps no count and no figure; a question too few answered keeps a
-- marker and nothing else.
--
-- The rule is applied by app.compute_results. The checks and triggers here
-- hold it again, on the rows themselves, so that a function that is wrong
-- fails instead of storing something that should not exist:
--   * an anonymous group is shown only with three or more responses, and
--     never with fewer than the minimum it records;
--   * the minimum a group records is never below the run's own or the bound
--     template's;
--   * a group that is not shown has no count, no name and no cell;
--   * a withheld cell has no value at all;
--   * a released cell of an anonymous group has three or more answers, never
--     fewer than its group's minimum and never more than its group's count;
--   * an anonymous group never carries a name;
--   * results exist only for a run that is closed, and are never edited:
--     they are replaced whole or not at all.

create table app.result_groups (
  cycle_id uuid not null,
  ratee_id uuid not null,
  rater_group_type text not null,
  workspace_id uuid not null references app.workspaces (id) on delete cascade,
  outcome text not null check (outcome in ('SHOWN', 'WITHHELD', 'NO_RESPONSE')),
  response_count int null,
  attributed_rater_id uuid null,
  min_applied int null,
  primary key (cycle_id, ratee_id, rater_group_type),
  foreign key (workspace_id, cycle_id) references app.cycles (workspace_id, id) on delete cascade,
  foreign key (cycle_id, ratee_id) references app.cycle_ratees (cycle_id, person_id)
    on delete cascade,
  foreign key (cycle_id, rater_group_type)
    references app.cycle_rater_groups (cycle_id, group_type) on delete cascade,
  foreign key (workspace_id, attributed_rater_id) references app.people (workspace_id, id),
  -- An anonymous group always records the minimum it was held to, three or
  -- more; an identified group has none.
  constraint result_groups_minimum check (
    (rater_group_type in ('PEER', 'DIRECT_REPORT')) = (min_applied is not null)
    and (min_applied is null or min_applied >= 3)
  ),
  -- An anonymous group is shown or withheld; an identified one is shown or
  -- has no response. Too few is never said of a named person, and "nobody
  -- answered" is never said of a group whose number must stay unknown.
  constraint result_groups_outcome check (
    case when rater_group_type in ('PEER', 'DIRECT_REPORT')
      then outcome in ('SHOWN', 'WITHHELD')
      else outcome in ('SHOWN', 'NO_RESPONSE')
    end
  ),
  -- The count is held exactly when the group is shown.
  constraint result_groups_count_only_when_shown check (
    (outcome = 'SHOWN') = (response_count is not null)
  ),
  -- A shown anonymous group has three or more responses and no fewer than its
  -- minimum.
  constraint result_groups_anonymous_shown check (
    rater_group_type not in ('PEER', 'DIRECT_REPORT')
    or outcome <> 'SHOWN'
    or (response_count >= 3 and response_count >= min_applied)
  ),
  -- A shown identified group is one response, attributed.
  constraint result_groups_identified_shown check (
    rater_group_type in ('PEER', 'DIRECT_REPORT')
    or outcome <> 'SHOWN'
    or (response_count = 1 and attributed_rater_id is not null)
  ),
  -- No name on an anonymous group, and none on a group that is not shown.
  constraint result_groups_no_name check (
    attributed_rater_id is null
    or (rater_group_type in ('SELF', 'MANAGER') and outcome = 'SHOWN')
  )
);
alter table app.result_groups enable row level security;

comment on table app.result_groups is
  'What became of each reviewer group of each reviewee when the run closed: shown with its count, withheld with no count, or without a response. min_applied is the minimum the group was held to: the larger of the run''s and the bound template''s.';

create table app.result_cells (
  cycle_id uuid not null,
  ratee_id uuid not null,
  question_id text not null check (char_length(question_id) <= 64),
  rater_group_type text not null,
  -- No foreign key is declared on a cell. Checking one for each of tens of
  -- thousands of cells took a third of the time of a close; the two triggers
  -- below do the same work once for the statement: a cell is refused unless
  -- its group row exists, is shown and is of the same workspace, and the
  -- cells of a group go when the group row goes.
  workspace_id uuid not null,
  withheld boolean not null,
  answer_count int null,
  mean double precision null,
  median double precision null,
  mode int null,
  rating_counts jsonb null,
  option_counts jsonb null,
  comments jsonb null,
  primary key (cycle_id, ratee_id, question_id, rater_group_type),
  -- A withheld cell is a marker: it holds nothing, not even how many answered.
  constraint result_cells_withheld_holds_nothing check (
    not withheld
    or num_nonnulls(answer_count, mean, median, mode, rating_counts, option_counts, comments) = 0
  ),
  -- Only an anonymous group withholds: an identified reviewer's silence is a
  -- cell with nothing in it.
  constraint result_cells_withheld_is_anonymous check (
    not withheld or rater_group_type in ('PEER', 'DIRECT_REPORT')
  ),
  constraint result_cells_released_has_count check (
    withheld or (answer_count is not null and answer_count >= 0)
  ),
  -- A released cell of an anonymous group: three or more answered.
  constraint result_cells_anonymous_released check (
    withheld or rater_group_type not in ('PEER', 'DIRECT_REPORT') or answer_count >= 3
  ),
  -- An identified group is one reviewer.
  constraint result_cells_identified_one check (
    rater_group_type in ('PEER', 'DIRECT_REPORT') or answer_count <= 1
  ),
  -- Nobody answered: no figure, never a nought.
  constraint result_cells_empty_holds_nothing check (
    answer_count is distinct from 0
    or num_nonnulls(mean, median, mode, rating_counts, option_counts, comments) = 0
  ),
  -- A cell is of one kind: a rating with all four figures, a choice with its
  -- counts, or comments.
  constraint result_cells_one_kind check (
    num_nonnulls(rating_counts, option_counts, comments) <= 1
    and num_nonnulls(mean, median, mode) in (0, 3)
    and ((mean is not null) = (rating_counts is not null))
  ),
  -- The comments agree with the count they are given beside, so that a cell
  -- cannot say three answered and carry the comments of two. (The same is
  -- held of the rating counts by the trigger below, which can add them up.)
  constraint result_cells_figures_agree check (
    (comments is null or (
      jsonb_typeof(comments) = 'array' and jsonb_array_length(comments) = answer_count
    ))
    and (rating_counts is null or jsonb_typeof(rating_counts) = 'array')
    and (option_counts is null or jsonb_typeof(option_counts) = 'array')
  )
);
alter table app.result_cells enable row level security;

comment on table app.result_cells is
  'One question of one reviewer group of one reviewee: its figures or comments where enough answered, a marker with nothing in it where too few did. A cell belongs to its group row, and goes with it.';

-- Results are for a closed run only, and the minimum a group records is at
-- least the run's own and the bound template's, read from the tables and not
-- taken on trust from the function that writes the row.
create function app.result_groups_guard() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_bad bigint;
begin
  select count(*) into v_bad
  from added n
  join app.cycles c on c.id = n.cycle_id
  where c.status not in ('CLOSED', 'ARCHIVED');
  if v_bad > 0 then
    raise exception 'Results exist only for a run that is closed.' using errcode = 'ORBRG';
  end if;

  select count(*) into v_bad
  from added n
  join app.cycles c on c.id = n.cycle_id
  join app.cycle_rater_groups g on g.cycle_id = n.cycle_id and g.group_type = n.rater_group_type
  join app.report_template_versions v on v.id = c.report_template_version_id
  where g.is_anonymous
    and (n.min_applied is null or n.min_applied < greatest(g.min_responses, coalesce(v.min_responses, 0)));
  if v_bad > 0 then
    raise exception 'A group cannot be held to less than the minimum of its run and its template.'
      using errcode = 'ORBRG';
  end if;
  return null;
end
$$;

create trigger result_groups_guard
  after insert on app.result_groups
  referencing new table as added
  for each statement execute function app.result_groups_guard();

-- A cell needs a shown group of its own workspace; a released cell of an
-- anonymous group has no fewer answers than the group's minimum and no more
-- than its count; and the counts over a rating scale add up to the number who
-- answered. One check for the whole statement, so that a run of tens of
-- thousands of cells is still written well inside the time a call is given.
create function app.result_cells_guard() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_bad bigint;
begin
  select count(*) into v_bad
  from added n
  left join app.result_groups g
    on g.cycle_id = n.cycle_id and g.ratee_id = n.ratee_id
   and g.rater_group_type = n.rater_group_type
  where g.outcome is distinct from 'SHOWN'
     or g.workspace_id <> n.workspace_id
     or (not n.withheld and g.min_applied is not null and n.answer_count < g.min_applied)
     or (not n.withheld and n.answer_count > g.response_count);
  if v_bad > 0 then
    raise exception 'A cell cannot be stored under a group that is not shown, or with fewer answers than its group''s minimum.'
      using errcode = 'ORBRC';
  end if;

  select count(*) into v_bad
  from added n
  where n.rating_counts is not null
    and (
      select coalesce(sum((e.value ->> 'count')::bigint), 0)
      from jsonb_array_elements(n.rating_counts) e
    ) is distinct from n.answer_count;
  if v_bad > 0 then
    raise exception 'The counts of a rating cell do not add up to the number who answered.'
      using errcode = 'ORBRC';
  end if;
  return null;
end
$$;

create trigger result_cells_guard
  after insert on app.result_cells
  referencing new table as added
  for each statement execute function app.result_cells_guard();

-- The cells of a group go with the group row, however it went: a
-- recomputation, a deleted run, a deleted workspace.
create function app.result_cells_follow() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from app.result_cells c
  using removed d
  where c.cycle_id = d.cycle_id and c.ratee_id = d.ratee_id
    and c.rater_group_type = d.rater_group_type;
  return null;
end
$$;

create trigger result_cells_follow
  after delete on app.result_groups
  referencing old table as removed
  for each statement execute function app.result_cells_follow();

-- Stored results are never edited: a recomputation deletes the run's rows and
-- writes them again. An update could turn a withheld group into a shown one
-- without passing through the checks on insert that read other tables.
create function app.results_frozen() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Stored results are replaced whole, never edited.' using errcode = 'ORBRF';
end
$$;

create trigger result_groups_frozen
  before update on app.result_groups
  for each row execute function app.results_frozen();

create trigger result_cells_frozen
  before update on app.result_cells
  for each row execute function app.results_frozen();

-- A run that is released has results, and a run's reviewer groups and bound
-- template do not change once it has left draft: the functions hold that, and
-- so do these, because the minimum stored on a result row was read from them.
create function app.cycle_rater_groups_frozen() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from app.cycles c
    where c.id = coalesce(new.cycle_id, old.cycle_id) and c.status <> 'DRAFT'
  ) then
    raise exception 'The reviewer groups of a run are fixed once it has started.'
      using errcode = 'ORBGF';
  end if;
  return new;
end
$$;

create trigger cycle_rater_groups_frozen
  before insert or update on app.cycle_rater_groups
  for each row execute function app.cycle_rater_groups_frozen();

create function app.cycles_binding_frozen() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'DRAFT' and (
    new.report_template_version_id is distinct from old.report_template_version_id
    or new.survey_version_id is distinct from old.survey_version_id
  ) then
    raise exception 'The questionnaire and the template of a run are fixed once it has started.'
      using errcode = 'ORBCF';
  end if;
  return new;
end
$$;

create trigger cycles_binding_frozen
  before update on app.cycles
  for each row execute function app.cycles_binding_frozen();

-- (A published template version is frozen whole by its own trigger, so the
-- minimum a result was held to cannot change under it either.)

revoke all on all functions in schema app from public, anon, authenticated;

-- The counted bytes of a result cell, raised to what the close of a run at
-- the plan's ceilings measured on disk (supabase/tests/load): a cell with its
-- key takes between 550 and 620 bytes, of which some 150 are its counts.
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
    when 'result_cell' then 400
    when 'audit' then 350
  end;
end
$$;

revoke all on all functions in schema app from public, anon, authenticated;
