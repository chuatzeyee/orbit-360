-- The anonymity rule, applied once, when a run closes: the results are
-- stored already under the minimum, and what must not be shown is never
-- written. This file holds the only code that reads answers across reviewers.
--
-- The rule, as the engine states it (libs/engine, reporting/results,
-- compute-ratee.ts), with the minimum raised by the bound template:
--   1. Only submitted assignments are read.
--   2. A response is a submitted assignment with at least one answer to a
--      question of the frozen version. A stored row that is not an answer is
--      counted as excluded and otherwise ignored.
--   3. An identified group (self, manager) with a response is shown and
--      attributed; with none it has no response. Two responses end the
--      computation: they are never averaged.
--   4. An anonymous group (peers, direct reports) with fewer responses than
--      its minimum is withheld whole: no count is stored, and no cell.
--      The minimum is the larger of the run's and the bound template's.
--   5. Within a shown anonymous group, a question that fewer than the minimum
--      answered is a marker and nothing else.
--   6. Each group is handled by itself: no value ever holds the answers of
--      two groups together. Comments are kept per group, in an order that
--      depends on their words alone.

-- Every stored row of every submitted assignment of a run, judged against the
-- frozen version: whether it is an answer, and of which kind. The rater is
-- carried for the identified groups only and is dropped before anything is
-- stored for an anonymous one.
create function app.run_answers(cycle uuid)
returns table (
  ratee_id uuid, group_type text, assignment_id uuid, rater_id uuid,
  question_id text, kind text, rating int, comment text, chosen jsonb, is_answer boolean
)
language plpgsql stable
set search_path = ''
as $$
declare
  v_canonical text;
begin
  select v.canonical_text into v_canonical
  from app.cycles c
  join app.survey_versions v on v.workspace_id = c.workspace_id and v.id = c.survey_version_id
  where c.id = cycle;
  -- PL/pgSQL, so that the plan is made for this run and not for any run; and
  -- the questions are read out of the version once, not once for each review.
  return query
  with questions as materialized (
    select * from app.version_question_rows(v_canonical)
  )
  select a.ratee_id, a.rater_group_type, a.id, a.rater_id, r.question_id, q.kind,
         r.numeric_value, r.text_value, o.chosen,
         case q.kind
           when 'RATING' then
             case when r.numeric_value is not null and q.step >= 1
                    and r.numeric_value between q.lo and q.hi
               then (r.numeric_value - q.lo) % q.step = 0
               else false
             end
           when 'MCQ' then o.chosen is not null
           when 'TEXT' then app.says_something(r.text_value)
           else false
         end
  from app.assignments a
  join app.responses r on r.assignment_id = a.id
  left join questions q on q.question_id = r.question_id
  left join lateral (
    select case when q.kind = 'MCQ'
      then app.choice_of(r.selected_option_ids, q.options, q.allows_multiple) end as chosen
  ) o on true
  where a.cycle_id = cycle and a.status = 'SUBMITTED';
end
$$;

comment on function app.run_answers(uuid) is
  'The stored rows of a run''s submitted assignments, each judged an answer or not. Read by app.compute_results and by nothing else.';

-- What the result rows of a run count as in the workspace's bytes.
create function app.result_bytes(cycle uuid) returns bigint
language sql stable
set search_path = ''
as $$
  select (select count(*) from app.result_groups g where g.cycle_id = cycle) * app.cost('result_group')
       + (select coalesce(sum(
            app.cost('result_cell')
            + octet_length(coalesce(c.rating_counts::text, c.option_counts::text, c.comments::text, ''))
          ), 0) from app.result_cells c where c.cycle_id = cycle)
$$;

-- What the answers of a run count as in the workspace's bytes.
--
-- The counter of a workspace is read by its administrators (admin_home,
-- readiness, the refusals of the budget), before a close and after it. Were
-- every answer counted at its real size, the difference would give, to the
-- byte, how much a withheld group wrote: how many questions it answered, how
-- long its comments are, how many options it ticked. With one submitter that
-- is one named person's data.
--
-- So the answers are counted by reviewee and group. Where the results show
-- everything the group stored (the group is shown, no question of it is
-- withheld, and every stored row is an answer in a shown cell), the reviews
-- count as their real size: all of that can be worked out from the report
-- anyway. Everywhere else every submitted review of the group counts as the
-- run's flat rate, which depends on the questionnaire and the plan alone.
-- Who submitted is known to administrators; what they wrote is not.
create function app.review_bytes(cycle uuid) returns bigint
language plpgsql stable
set search_path = ''
as $$
declare
  v_cycle app.cycles;
  v_cost int := app.cost('answer');
  v_bytes bigint;
begin
  select c.* into v_cycle from app.cycles c where c.id = cycle;
  -- The answers of a run in progress are paid for by its reservation.
  if v_cycle.id is null or v_cycle.status in ('DRAFT', 'ACTIVE') then
    return 0;
  end if;
  select coalesce(sum(case when s.plain then u.real_bytes else u.reviews * v_cycle.review_flat_bytes end), 0)
  into v_bytes
  from (
    select a.ratee_id, a.rater_group_type as group_type, count(*) as reviews,
           coalesce(sum(x.answers), 0) as answers, coalesce(sum(x.bytes), 0) as real_bytes
    from app.assignments a
    cross join lateral (
      select count(*) as answers,
             sum(v_cost + octet_length(coalesce(r.text_value, r.selected_option_ids, ''))) as bytes
      from app.responses r where r.assignment_id = a.id
    ) x
    where a.cycle_id = cycle and a.status = 'SUBMITTED'
    group by a.ratee_id, a.rater_group_type
  ) u
  cross join lateral (
    select exists (
             select 1 from app.result_groups g
             where g.cycle_id = cycle and g.ratee_id = u.ratee_id
               and g.rater_group_type = u.group_type and g.outcome = 'SHOWN'
           )
       and not exists (
             select 1 from app.result_cells c
             where c.cycle_id = cycle and c.ratee_id = u.ratee_id
               and c.rater_group_type = u.group_type and c.withheld
           )
       and u.answers = (
             select coalesce(sum(c.answer_count), 0) from app.result_cells c
             where c.cycle_id = cycle and c.ratee_id = u.ratee_id
               and c.rater_group_type = u.group_type
           ) as plain
  ) s;
  return v_bytes;
end
$$;

comment on function app.review_bytes(uuid) is
  'What the answers of a closed run count as: their real size where the results show all of a group''s answers, a flat rate for each submitted review everywhere else, so that the counter administrators read says nothing of what a withheld group wrote.';

create or replace function app.compute_results(cycle uuid) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_cycle app.cycles;
  v_canonical text;
  v_template_minimum int;
  v_group record;
  v_constraint text;
  v_twice_name text;
  v_twice_group text;
  v_excluded bigint;
  v_excluded_shown bigint;
  v_before bigint;
  v_after bigint;
  v_state text;
  v_message text;
  v_reason text;
  v_fault uuid;
begin
  select c.* into v_cycle from app.cycles c where c.id = cycle for update;
  if v_cycle.id is null or v_cycle.status not in ('CLOSED', 'ARCHIVED') then
    -- Nothing of a result exists before a run is closed.
    return;
  end if;

  -- The rows of an earlier computation go first, whatever happens next: a
  -- computation that fails leaves no rows, never the old ones or a part.
  v_before := app.result_bytes(cycle) + app.review_bytes(cycle);
  delete from app.result_groups g where g.cycle_id = cycle;

  begin
    -- The settings are checked before any answer is read.
    for v_group in
      select g.group_type, g.is_anonymous, g.min_responses
      from app.cycle_rater_groups g where g.cycle_id = cycle
    loop
      if v_group.group_type not in ('SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT') then
        raise exception 'This cycle records a rater group that is not one of the four.'
          using errcode = 'ORBR1';
      end if;
      if v_group.group_type in ('SELF', 'MANAGER') and v_group.is_anonymous then
        raise exception 'This cycle records the % group as anonymous; it is always identified.',
          lower(v_group.group_type) using errcode = 'ORBR1';
      end if;
      if v_group.group_type in ('PEER', 'DIRECT_REPORT') then
        if not v_group.is_anonymous then
          raise exception 'This cycle records the % group as identified; it is always anonymous.',
            replace(lower(v_group.group_type), '_', '-') using errcode = 'ORBR1';
        end if;
        if v_group.min_responses is null or v_group.min_responses < 3 then
          raise exception 'The minimum this cycle records for the % group is not a whole number of 3 or more.',
            replace(lower(v_group.group_type), '_', '-') using errcode = 'ORBR1';
        end if;
      end if;
    end loop;

    select v.canonical_text into v_canonical
    from app.survey_versions v
    where v.workspace_id = v_cycle.workspace_id and v.id = v_cycle.survey_version_id;
    if v_canonical is null then
      raise exception 'The survey version this cycle uses could not be read.'
        using errcode = 'ORBR1';
    end if;
    select t.min_responses into v_template_minimum
    from app.report_template_versions t where t.id = v_cycle.report_template_version_id;

    -- One statement reads the answers once and writes every row.
    --
    -- Step 2: `judged` is every stored row of every submitted assignment,
    -- judged an answer or not; `responses` is what each assignment amounts to.
    -- Steps 3 and 4: one group row for each reviewee and each group the run
    -- uses. The count of a group that is not shown is not written anywhere.
    -- Two responses in an identified group are never averaged: the count of
    -- two is offered to the table, which refuses it, and the handler below
    -- names the reviewee.
    -- Steps 5 and 6: one cell for each question of each shown group. The
    -- answers are gathered by reviewee, group and question, so no value is
    -- ever made of two groups; a cell under the minimum is written as a
    -- marker, and its figures are not even worked out.
    with judged as materialized (
      select x.* from app.run_answers(cycle) x
    ),
    responses as materialized (
      select x.ratee_id, x.group_type, x.rater_id,
             count(*) filter (where x.is_answer) as answers,
             count(*) filter (where not x.is_answer) as excluded
      from judged x
      group by x.ratee_id, x.group_type, x.assignment_id, x.rater_id
    ),
    counted as (
      select t.ratee_id, t.group_type, count(*) as responses,
             (array_agg(t.rater_id))[1] as rater_id
      from responses t
      where t.answers > 0
      group by t.ratee_id, t.group_type
    ),
    groups as (
      insert into app.result_groups (
        cycle_id, ratee_id, rater_group_type, workspace_id,
        outcome, response_count, attributed_rater_id, min_applied
      )
      select cycle, r.person_id, g.group_type, v_cycle.workspace_id,
             d.outcome,
             case when d.outcome = 'SHOWN' then n.responses end,
             case when d.outcome = 'SHOWN' and not g.is_anonymous then n.rater_id end,
             m.minimum
      from app.cycle_ratees r
      join app.cycle_rater_groups g on g.cycle_id = r.cycle_id
      cross join lateral (
        select case when g.is_anonymous
          then greatest(g.min_responses, coalesce(v_template_minimum, 0)) end as minimum
      ) m
      left join counted n on n.ratee_id = r.person_id and n.group_type = g.group_type
      cross join lateral (
        select case
          when g.is_anonymous and coalesce(n.responses, 0) >= m.minimum then 'SHOWN'
          when g.is_anonymous then 'WITHHELD'
          when coalesce(n.responses, 0) >= 1 then 'SHOWN'
          else 'NO_RESPONSE'
        end as outcome
      ) d
      where r.cycle_id = cycle
      returning ratee_id, rater_group_type, workspace_id, outcome, min_applied
    ),
    questions as materialized (
      select q.* from app.version_question_rows(v_canonical) q
    ),
    gathered as materialized (
      select x.ratee_id, x.group_type, x.question_id,
             count(*) as answered,
             array_agg(x.rating order by x.rating) filter (where x.kind = 'RATING') as ratings,
             jsonb_agg(x.chosen) filter (where x.kind = 'MCQ') as chosen,
             -- The order of the comments depends on their words alone: not on
             -- who was assigned first, who submitted first or who wrote which.
             jsonb_agg(x.comment order by
               sha256(convert_to(cycle::text || x.question_id || x.comment, 'UTF8')), x.comment
             ) filter (where x.kind = 'TEXT') as comments
      from judged x
      where x.is_answer
      group by x.ratee_id, x.group_type, x.question_id
    ),
    cells as (
      insert into app.result_cells (
        cycle_id, ratee_id, question_id, rater_group_type, workspace_id,
        withheld, answer_count, mean, median, mode, rating_counts, option_counts, comments
      )
      select cycle, g.ratee_id, q.question_id, g.rater_group_type, g.workspace_id,
             w.withheld,
             case when not w.withheld then w.answered end,
             f.mean, f.median, f.mode, f.rating_counts,
             case when w.released and q.kind = 'MCQ' then app.option_counts(s.chosen, q.options) end,
             case when w.released and q.kind = 'TEXT' then s.comments end
      from groups g
      cross join questions q
      left join gathered s
        on s.ratee_id = g.ratee_id and s.group_type = g.rater_group_type
       and s.question_id = q.question_id
      cross join lateral (
        select coalesce(s.answered, 0) as answered,
               g.min_applied is not null and coalesce(s.answered, 0) < g.min_applied as withheld,
               coalesce(s.answered, 0) > 0
                 and not (g.min_applied is not null and coalesce(s.answered, 0) < g.min_applied)
                 as released
      ) w
      left join lateral app.rating_figures(
        case when w.released and q.kind = 'RATING' then s.ratings end, q.lo, q.hi, q.step
      ) f on true
      where g.outcome = 'SHOWN'
      -- In the order of the key, so that its index is written densely.
      order by g.ratee_id, q.question_id, g.rater_group_type
    )
    -- Two counts of the rows that were not answers. Every one of them, as
    -- the engine counts, is kept for the operator and returned to nobody: it
    -- would say of a withheld group that somebody stored something. The
    -- count administrators read takes the shown groups only.
    select coalesce(sum(t.excluded), 0),
           coalesce(sum(t.excluded) filter (where g.outcome = 'SHOWN'), 0)
    into v_excluded, v_excluded_shown
    from responses t
    left join groups g on g.ratee_id = t.ratee_id and g.rater_group_type = t.group_type;

    update app.cycles c
    set results_status = 'COMPUTED', results_computed_at = app.now_ms(),
        results_failure_reason = null, results_excluded_answer_count = v_excluded,
        results_excluded_shown_count = v_excluded_shown
    where c.id = cycle;
  exception when others then
    -- Everything the block wrote is undone. The reason recorded is one of a
    -- closed set of sentences, never built from the text of an error: an
    -- error's text can quote a row, and a row can be an answer.
    get stacked diagnostics
      v_state = returned_sqlstate, v_message = message_text, v_constraint = constraint_name;
    if v_state = '23514' and v_constraint = 'result_groups_identified_shown' then
      -- Step 3: a reviewee with two responses in a group that has at most one.
      select p.display_name, t.group_type into v_twice_name, v_twice_group
      from (
        select x.ratee_id, x.group_type
        from app.run_answers(cycle) x
        where x.group_type in ('SELF', 'MANAGER') and x.is_answer
        group by x.ratee_id, x.group_type
        having count(distinct x.assignment_id) > 1
      ) t
      join app.people p on p.id = t.ratee_id
      order by p.display_name, t.ratee_id, t.group_type desc
      limit 1;
    end if;
    if v_state = 'ORBR1' then
      v_reason := v_message;
    elsif v_twice_name is not null then
      v_reason := left(
        v_twice_name || ' has more than one ' || lower(v_twice_group) || ' response.', 500
      );
    else
      insert into app.faults (function_name, sqlstate, message)
      values ('compute_results', v_state, left(v_message, 500))
      returning id into v_fault;
      v_reason := 'The computation stopped because of an unexpected error. Quote reference '
        || left(v_fault::text, 8) || '.';
    end if;
    -- Results that failed are not results: a release is withdrawn with them.
    update app.cycles c
    set results_status = 'FAILED', results_computed_at = null,
        results_failure_reason = v_reason, results_excluded_answer_count = null,
        results_excluded_shown_count = null,
        results_released = false
    where c.id = cycle;
  end;

  -- The workspace's bytes follow what is really stored. Never refused: a run
  -- must always be able to close.
  -- What the answers count as follows the results too (app.review_bytes).
  v_after := app.result_bytes(cycle) + app.review_bytes(cycle);
  if v_after > v_before then
    perform app.charge(v_cycle.workspace_id, v_after - v_before, 'always');
  elsif v_before > v_after then
    perform app.credit(v_cycle.workspace_id, v_before - v_after);
  end if;
end
$$;

comment on function app.compute_results(uuid) is
  'Computes and stores the results of a closed run under the anonymity rule, replacing any earlier rows. On any error it stores nothing and records FAILED with a reason from a closed list.';

-- The counted bytes of a workspace, now with its stored results, and with the
-- answers of its closed runs as app.review_bytes counts them.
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
  select v_total + coalesce(sum(app.review_bytes(c.id) + app.result_bytes(c.id)), 0) into v_total
  from app.cycles c where c.workspace_id = ws;
  return v_total;
end
$$;

-- What the rows of a run count as, to give back when it is deleted: now with
-- its results.
create or replace function app.cycle_bytes(c app.cycles) returns bigint
language sql stable
set search_path = ''
as $$
  select app.cost('cycle') + coalesce(octet_length(c.description), 0)
    + (select count(*) from app.cycle_rater_groups g where g.cycle_id = c.id) * app.cost('rater_group')
    + (select count(*) from app.cycle_ratees r where r.cycle_id = c.id) * app.cost('ratee')
    + (select count(*) from app.assignments a where a.cycle_id = c.id) * app.cost('assignment')
    + app.review_bytes(c.id)
    + app.result_bytes(c.id)
$$;

revoke all on all functions in schema app from public, anon, authenticated;
