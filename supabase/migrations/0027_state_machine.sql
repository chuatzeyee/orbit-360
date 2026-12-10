-- The state machine of a run: readiness, activation with the reservation that
-- pays for its answers in advance, and closing. DRAFT to ACTIVE to CLOSED, and
-- no way back. The words for these states live in the browser; the rules live
-- here.

-- The most bytes the option lists of one review can hold, from the frozen
-- questionnaire: a list of every option where several may be chosen, one
-- identifier otherwise.
create function app.version_option_bytes(canonical_text text) returns bigint
language sql immutable
set search_path = ''
as $$
  select coalesce(sum(case
    when (q.value ->> 'allowsMultiple')::boolean
      then 2 + 40 * jsonb_array_length(q.value -> 'options')
    else 42
  end), 0)
  from jsonb_array_elements(canonical_text::jsonb -> 'sections') s,
       jsonb_array_elements(s.value -> 'questions') q
  where q.value ->> 'type' = 'MCQ'
$$;

-- The most the answers of one review can count as: every question answered,
-- every option list full, the whole allowance of comments. Fixed when the run
-- starts. It is what a submitted review is counted as wherever its real size
-- would say something of answers that are not shown (app.review_bytes).
create function app.review_flat_of(c app.cycles) returns bigint
language sql stable
set search_path = ''
as $$
  select v.question_count * app.cost('answer')
       + app.version_option_bytes(v.canonical_text)
       + case when v.text_question_count > 0 then p.assignment_text_bytes else 0 end
  from app.survey_versions v
  cross join app.plan_of(c.workspace_id) p
  where v.workspace_id = c.workspace_id and v.id = c.survey_version_id
$$;

-- What activation sets aside: the worst case of the run's answers and of the
-- results computed from them at close (design 4.7).
create function app.reservation_of(c app.cycles) returns bigint
language sql stable
set search_path = ''
as $$
  select n.assignments * (
           app.cost('assignment') + app.cost('audit') + v.question_count * app.cost('answer')
           + app.version_option_bytes(v.canonical_text)
           + 2 * case when v.text_question_count > 0 then p.assignment_text_bytes else 0 end
         )
       + n.ratees * v.question_count * 4 * app.cost('result_cell')
       + n.ratees * 4 * app.cost('result_group')
  from app.survey_versions v
  cross join app.plan_of(c.workspace_id) p
  cross join lateral (
    select (select count(*) from app.assignments a where a.cycle_id = c.id) as assignments,
           (select count(*) from app.cycle_ratees r where r.cycle_id = c.id) as ratees
  ) n
  where v.workspace_id = c.workspace_id and v.id = c.survey_version_id
$$;

comment on function app.reservation_of(app.cycles) is
  'The bytes a run must set aside at activation, so that answering is never refused for the budget and never unbounded.';

create function app.cycle_readiness_of(c app.cycles) returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  v_invalid jsonb;
  v_small jsonb;
  v_without jsonb;
  v_overlap jsonb;
  v_assignments bigint;
  v_survey_status text;
  v_withdrawn boolean;
  v_usage app.workspace_usage;
  v_plan app.plans;
  v_reserve bigint;
  v_blocked boolean;
begin
  select count(*) into v_assignments from app.assignments a where a.cycle_id = c.id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'assignment', app.assignment_json(x.a), 'reasons', to_jsonb(x.reasons)
  )), '[]'::jsonb) into v_invalid
  from (
    select a, array_remove(array[
      case when not rr.is_active then 'RATER_DEACTIVATED' end,
      case when not re.is_active then 'RATEE_DEACTIVATED' end,
      case when (a.rater_group_type = 'MANAGER' and re.manager_id is distinct from rr.id)
        or (a.rater_group_type = 'DIRECT_REPORT' and rr.manager_id is distinct from re.id)
        then 'RELATIONSHIP_NOT_HELD' end
    ], null) as reasons
    from app.assignments a
    join app.people rr on rr.id = a.rater_id
    join app.people re on re.id = a.ratee_id
    where a.cycle_id = c.id
  ) x
  where cardinality(x.reasons) > 0;

  -- An anonymous group that has reviewers, but fewer than its minimum: its
  -- figures can never be shown, and the administrator must say so knowingly.
  select coalesce(jsonb_agg(jsonb_build_object(
    'ratee', app.person_ref_of(c.workspace_id, x.ratee_id),
    'raterGroupType', x.group_type,
    'assignedCount', x.assigned,
    'minimum', x.min_responses
  ) order by x.ratee_id, x.group_type), '[]'::jsonb) into v_small
  from (
    select a.ratee_id, g.group_type, g.min_responses, count(*) as assigned
    from app.assignments a
    join app.cycle_rater_groups g on g.cycle_id = a.cycle_id and g.group_type = a.rater_group_type
    where a.cycle_id = c.id and g.is_anonymous
    group by a.ratee_id, g.group_type, g.min_responses
    having count(*) < g.min_responses
  ) x;

  select coalesce(jsonb_agg(app.person_ref_of(c.workspace_id, r.person_id)), '[]'::jsonb)
  into v_without
  from app.cycle_ratees r
  where r.cycle_id = c.id and not exists (
    select 1 from app.assignments a where a.cycle_id = c.id and a.ratee_id = r.person_id
  );

  -- The same reviewee in another run that has started and whose dates
  -- overlap, with an anonymous group that differs from this run's by some
  -- reviewers but fewer than the minimum. Each result is under the rule; the
  -- difference of the two is not: with one reviewer more, it is that one
  -- person's rating and comment, if the others answered alike both times.
  -- Nothing can prevent this once both results exist, so it is said before.
  select coalesce(jsonb_agg(jsonb_build_object(
    'ratee', app.person_ref_of(c.workspace_id, x.ratee_id),
    'raterGroupType', x.group_type,
    'cycle', jsonb_build_object('id', x.other_id, 'name', x.other_name),
    'reviewersNotShared', x.apart,
    'minimum', x.minimum
  ) order by x.other_start, x.other_id, x.ratee_id, x.group_type), '[]'::jsonb) into v_overlap
  from (
    select mine.ratee_id, mine.group_type, o.id as other_id, o.name as other_name,
           o.start_date as other_start,
           greatest(mine.min_responses, og.min_responses) as minimum,
           (
             select count(*) from (
               select a.rater_id, count(*) as runs
               from app.assignments a
               where a.cycle_id in (c.id, o.id) and a.ratee_id = mine.ratee_id
                 and a.rater_group_type = mine.group_type
               group by a.rater_id
             ) both_runs
             where both_runs.runs = 1
           ) as apart
    from (
      select distinct a.ratee_id, g.group_type, g.min_responses
      from app.assignments a
      join app.cycle_rater_groups g on g.cycle_id = a.cycle_id and g.group_type = a.rater_group_type
      where a.cycle_id = c.id and g.is_anonymous
    ) mine
    join app.cycles o on o.workspace_id = c.workspace_id and o.id <> c.id
      and o.status <> 'DRAFT' and o.start_date <= c.end_date and c.start_date <= o.end_date
    join app.cycle_rater_groups og on og.cycle_id = o.id and og.group_type = mine.group_type
    where exists (
      select 1 from app.assignments b
      where b.cycle_id = o.id and b.ratee_id = mine.ratee_id and b.rater_group_type = mine.group_type
    )
  ) x
  where x.apart between 1 and x.minimum - 1;

  select s.status, v.withdrawn_at is not null into v_survey_status, v_withdrawn
  from app.survey_versions v
  join app.surveys s on s.id = v.survey_id
  where v.id = c.survey_version_id;

  select u.* into v_usage from app.workspace_usage u where u.workspace_id = c.workspace_id;
  v_plan := app.plan_of(c.workspace_id);
  v_reserve := app.reservation_of(c);
  v_blocked := v_assignments = 0 or c.end_date < app.today() or jsonb_array_length(v_invalid) > 0;

  return jsonb_build_object(
    'canActivate', c.status = 'DRAFT' and not v_blocked,
    'blockers', jsonb_build_object(
      'hasNoAssignments', v_assignments = 0,
      'endDateHasPassed', c.end_date < app.today(),
      'invalidAssignments', v_invalid
    ),
    'smallGroups', v_small,
    'warnings', jsonb_build_object(
      'rateesWithoutAssignments', v_without,
      'isBeforeStartDate', app.today() < c.start_date,
      'isSurveyArchived', v_survey_status = 'ARCHIVED',
      'isSurveyVersionWithdrawn', v_withdrawn,
      'overlappingGroups', v_overlap
    ),
    'raterCount', (
      select count(distinct a.rater_id) from app.assignments a where a.cycle_id = c.id
    ),
    'rateeCount', (select count(*) from app.cycle_ratees r where r.cycle_id = c.id),
    'assignmentCount', v_assignments,
    'storage', jsonb_build_object(
      'reserveBytes', v_reserve,
      'usedBytes', v_usage.used_bytes,
      'reservedBytes', v_usage.reserved_bytes,
      'budgetBytes', v_plan.budget_bytes,
      'fits', v_usage.used_bytes + v_usage.reserved_bytes + v_reserve <= v_plan.budget_bytes
    )
  );
end
$$;

comment on function app.cycle_readiness_of(app.cycles) is
  'Whether a run can start: what blocks it, the small anonymous groups that must be confirmed, the warnings (among them an anonymous group that differs by fewer than the minimum from the same reviewee''s group in an overlapping run), and the bytes it would set aside.';

-- The results of a closed run. This package only records that nothing has
-- been computed; the package of the anonymity wall replaces this function
-- with the real computation.
create function app.compute_results(cycle uuid) returns void
language plpgsql
set search_path = ''
as $$
begin
  update app.cycles c
  set results_status = 'NOT_COMPUTED', results_computed_at = null
  where c.id = cycle and c.status in ('CLOSED', 'ARCHIVED');
end
$$;

comment on function app.compute_results(uuid) is
  'Computes the results of a closed run. Until the anonymity wall is built it records NOT_COMPUTED and reads no answer.';


create function api.cycle_readiness(ws uuid, cycle_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  return app.ok(app.cycle_readiness_of(app.cycle_in(ws, cycle_id)));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'cycle_readiness');
end
$$;

comment on function api.cycle_readiness(uuid, uuid) is
  'What stands between a draft run and its start, and the bytes its start would set aside.';


create function api.activate_cycle(ws uuid, cycle_id uuid, confirmed text default '[]')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
  v_confirmed jsonb;
  v_readiness jsonb;
  v_unconfirmed jsonb;
  v_usage app.workspace_usage;
  v_plan app.plans;
  v_settings app.platform_settings;
  v_reserve bigint;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  if confirmed is null or octet_length(confirmed) > 60000 then
    perform app.invalid('confirmed', 'Send the small groups you confirm, at most 60000 bytes.');
  end if;
  begin
    v_confirmed := confirmed::jsonb;
  exception when others then
    perform app.invalid('confirmed', 'Must be a list.');
  end;
  perform app.doc_list(v_confirmed, 'confirmed', 400);

  v_cycle := app.cycle_in(ws, cycle_id, 'update');
  if v_cycle.status <> 'DRAFT' then
    perform app.refuse(
      'CYCLE_TRANSITION_NOT_ALLOWED', 'Only a draft run can be started.',
      jsonb_build_object('status', v_cycle.status)
    );
  end if;
  v_usage := app.lock_usage(ws);
  if not exists (select 1 from app.cycle_ratees r where r.cycle_id = v_cycle.id) then
    perform app.refuse('CYCLE_HAS_NO_RATEES', 'The run has no reviewees.');
  end if;
  v_readiness := app.cycle_readiness_of(v_cycle);
  if not (v_readiness ->> 'canActivate')::boolean then
    perform app.refuse(
      'CYCLE_NOT_READY', 'The run is not ready to start.',
      jsonb_build_object('readiness', v_readiness)
    );
  end if;
  select coalesce(jsonb_agg(g.value), '[]'::jsonb) into v_unconfirmed
  from jsonb_array_elements(v_readiness -> 'smallGroups') g
  where not exists (
    select 1 from jsonb_array_elements(v_confirmed) k
    where k.value ->> 'rateeId' = g.value -> 'ratee' ->> 'id'
      and k.value ->> 'raterGroupType' = g.value ->> 'raterGroupType'
  );
  if jsonb_array_length(v_unconfirmed) > 0 then
    perform app.refuse(
      'CYCLE_SMALL_GROUPS_NOT_CONFIRMED',
      'Some anonymous groups have fewer reviewers than the minimum. Confirm each to start.',
      jsonb_build_object('smallGroups', v_unconfirmed)
    );
  end if;

  -- The reservation: the run's worst case must fit the workspace's budget
  -- and the platform's disk before a single answer is promised room.
  v_plan := app.plan_of(ws);
  v_reserve := app.reservation_of(v_cycle);
  if v_usage.used_bytes + v_usage.reserved_bytes + v_reserve > v_plan.budget_bytes then
    perform app.refuse(
      'QUOTA_EXCEEDED',
      'This run would need more storage than the workspace has left. Export and delete an old run, or make this one smaller.',
      jsonb_build_object(
        'limit', 'workspaceBytes', 'used', v_usage.used_bytes,
        'reserved', v_usage.reserved_bytes, 'budget', v_plan.budget_bytes, 'needed', v_reserve
      )
    );
  end if;
  v_settings := app.settings();
  if app.committed_mb() + v_reserve * v_settings.disk_factor / 1048576.0
    > v_settings.db_hard_limit_mb
  then
    perform app.refuse(
      'PLATFORM_FULL',
      'Orbit''s database has no room to promise this run. Nothing new can start until the operator makes room.'
    );
  end if;
  update app.workspace_usage u
  set reserved_bytes = u.reserved_bytes + v_reserve
  where u.workspace_id = ws;
  update app.cycles c
  set status = 'ACTIVE', activated_at = app.now_ms(), activated_by = v_actor.id,
      reserved_bytes = v_reserve, review_flat_bytes = app.review_flat_of(v_cycle)
  where c.id = v_cycle.id
  returning c.* into v_cycle;
  -- From here each report belongs to the account that holds its reviewee
  -- today. A reviewee nobody holds yet is bound when an account accepts.
  update app.cycle_ratees r
  set ratee_sub = p.google_sub
  from app.people p
  where r.cycle_id = v_cycle.id and p.workspace_id = r.workspace_id and p.id = r.person_id
    and p.google_sub is not null;
  perform app.audit(
    ws, v_actor.id, 'CYCLE_ACTIVATED', 'CYCLE', v_cycle.id, v_cycle.name,
    jsonb_build_object(
      'assignments', v_readiness -> 'assignmentCount', 'ratees', v_readiness -> 'rateeCount',
      'reservedBytes', v_reserve,
      'confirmedSmallGroups', jsonb_array_length(v_readiness -> 'smallGroups')
    ),
    'light'
  );
  return app.ok(app.cycle_detail(v_cycle));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'activate_cycle');
end
$$;

comment on function api.activate_cycle(uuid, uuid, text) is
  'Starts a draft run: from here its reviewees, assignments and template are frozen and its reviewers may answer. Sets aside the bytes its answers and results can take, or refuses.';


create function api.close_cycle(ws uuid, cycle_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
  v_bytes bigint;
  v_assignments bigint;
  v_submitted bigint;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_cycle := app.cycle_in(ws, cycle_id, 'update');
  if v_cycle.status <> 'ACTIVE' then
    perform app.refuse(
      'CYCLE_TRANSITION_NOT_ALLOWED', 'Only a run in progress can be closed.',
      jsonb_build_object('status', v_cycle.status)
    );
  end if;
  perform app.lock_usage(ws);

  -- Answers that were saved but never submitted count for nothing and are
  -- not kept: after close a run holds submitted reviews only.
  delete from app.responses r
  using app.assignments a
  where a.id = r.assignment_id and a.cycle_id = v_cycle.id and a.status <> 'SUBMITTED';
  update app.assignments a set text_bytes = 0
  where a.cycle_id = v_cycle.id and a.status <> 'SUBMITTED' and a.text_bytes <> 0;

  -- Who managed each reviewee today is who may read the report later: the
  -- person, and the account that holds that person today. A manager nobody
  -- holds yet is bound when an account accepts.
  update app.cycle_ratees r
  set manager_at_close = p.manager_id, manager_sub = m.google_sub
  from app.people p
  left join app.people m on m.workspace_id = p.workspace_id and m.id = p.manager_id
  where r.cycle_id = v_cycle.id and p.workspace_id = r.workspace_id and p.id = r.person_id;

  select count(*), count(*) filter (where a.status = 'SUBMITTED')
  into v_assignments, v_submitted
  from app.assignments a where a.cycle_id = v_cycle.id;

  -- The reservation gives way to what the run now counts as. Never refused.
  -- The answers are counted by app.review_bytes: with no result yet, every
  -- submitted review at the flat rate; the computation that follows brings
  -- down to their real size the reviews whose every answer the results show.
  -- The counter is read by administrators, so it must not move with what a
  -- withheld group wrote.
  update app.workspace_usage u
  set reserved_bytes = greatest(u.reserved_bytes - v_cycle.reserved_bytes, 0)
  where u.workspace_id = ws;
  update app.cycles c
  set status = 'CLOSED', closed_at = app.now_ms(), closed_by = v_actor.id,
      reserved_bytes = 0, results_status = 'NOT_COMPUTED'
  where c.id = v_cycle.id;
  v_bytes := app.review_bytes(v_cycle.id);
  perform app.charge(ws, v_bytes, 'always');
  perform app.compute_results(v_cycle.id);
  select c.* into v_cycle from app.cycles c where c.id = v_cycle.id;
  perform app.audit(
    ws, v_actor.id, 'CYCLE_CLOSED', 'CYCLE', v_cycle.id, v_cycle.name,
    jsonb_build_object('assignments', v_assignments, 'submitted', v_submitted),
    'always'
  );
  return app.ok(app.cycle_detail(v_cycle));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'close_cycle');
end
$$;

comment on function api.close_cycle(uuid, uuid) is
  'Closes a run in progress: no answer can change from here. Records each reviewee''s manager and the account that holds that manager, drops what was never submitted, turns the reservation into what the run counts as and computes the results.';


insert into app.function_kinds (name, kind, max_body_bytes) values
  ('cycle_readiness', 'read', 8000),
  ('activate_cycle', 'write', 60000),
  ('close_cycle', 'write', 8000);

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function
  api.cycle_readiness(uuid, uuid),
  api.activate_cycle(uuid, uuid, text),
  api.close_cycle(uuid, uuid)
from public, anon, authenticated;

grant execute on function
  api.cycle_readiness(uuid, uuid),
  api.activate_cycle(uuid, uuid, text),
  api.close_cycle(uuid, uuid)
to authenticated;
