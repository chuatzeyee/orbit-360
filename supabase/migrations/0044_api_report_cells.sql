-- The door. Stored results leave the database through api.report_cells, one
-- reviewee at a time, and through api.cycle_export_rows, for administrators.
-- Both read the two result tables and nothing behind them: no answer, no
-- assignment's content. What a table does not hold (the count of a withheld
-- group, the figures of a withheld question) cannot be returned. (Who
-- submitted is another matter: administrators see it in the completion of a
-- run, and so can count a withheld group; a reviewee and a manager cannot.)
--
-- api.report_cells decides who is asking by itself, from the caller's token,
-- session and person row:
--   * the reviewee, and the manager recorded when the run closed, once the
--     results are released, each by the Google account recorded for them
--     (app.cycle_ratees), not by the person row alone;
--   * an administrator of the workspace, once they are computed;
--   * anyone else is answered exactly as for a report that does not exist,
--     word for word, whether the run exists, whether the person was reviewed
--     in it, and whether there are results or not.

-- What every report of a run shares: the groups with the minimum each was
-- held to, the frozen questionnaire, and the bound template.
create function app.report_frame(c app.cycles) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'settings', (
      select coalesce(jsonb_agg(
        case when g.is_anonymous
          then jsonb_build_object(
            'raterGroupType', g.group_type,
            'minimum', greatest(g.min_responses, coalesce(t.min_responses, 0))
          )
          else jsonb_build_object('raterGroupType', g.group_type)
        end
        order by array_position(array['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'], g.group_type)
      ), '[]'::jsonb)
      from app.cycle_rater_groups g where g.cycle_id = c.id
    ),
    'surveyVersion', (
      select jsonb_build_object(
        'id', v.id, 'versionNumber', v.version_number,
        'checksum', v.checksum, 'canonicalText', v.canonical_text
      )
      from app.survey_versions v
      where v.workspace_id = c.workspace_id and v.id = c.survey_version_id
    ),
    'template', jsonb_build_object(
      'templateId', t.template_id,
      'templateVersionId', t.id,
      'name', (select m.name from app.report_templates m where m.id = t.template_id),
      'versionNumber', t.version_number,
      'isStandard', (select m.is_standard from app.report_templates m where m.id = t.template_id),
      'minResponses', t.min_responses,
      'definition', t.definition
    )
  )
  from app.report_template_versions t
  where t.id = c.report_template_version_id
$$;

-- One reviewee's head and stored rows, as the engine's report builder takes
-- them. Read from the result tables only.
create function app.report_of(c app.cycles, ratee uuid) returns jsonb
language sql stable
set search_path = ''
set extra_float_digits = 1
as $$
  select jsonb_build_object(
    'head', jsonb_build_object(
      'cycle', app.report_cycle(c),
      'ratee', jsonb_build_object(
        'id', p.id, 'displayName', p.display_name, 'jobTitle', p.job_title,
        'division', app.unit_label(p.workspace_id, p.division_id)
      ),
      'resultsComputedAt', app.iso(c.results_computed_at),
      'resultsReleased', c.results_released,
      'recordedManager', (
        select jsonb_build_object('id', m.id, 'displayName', m.display_name)
        from app.people m where m.workspace_id = r.workspace_id and m.id = r.manager_at_close
      )
    ),
    'results', jsonb_build_object(
      'groups', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'raterGroupType', g.rater_group_type,
          'outcome', g.outcome,
          'responseCount', g.response_count,
          'attributedRater', (
            select jsonb_build_object('id', a.id, 'displayName', a.display_name)
            from app.people a
            where a.workspace_id = g.workspace_id and a.id = g.attributed_rater_id
          )
        ) order by array_position(
          array['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'], g.rater_group_type
        )), '[]'::jsonb)
        from app.result_groups g where g.cycle_id = c.id and g.ratee_id = r.person_id
      ),
      'cells', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'questionId', x.question_id,
          'raterGroupType', x.rater_group_type,
          'withheld', x.withheld,
          'answerCount', x.answer_count,
          'mean', x.mean,
          'median', x.median,
          'mode', x.mode,
          'ratingCounts', x.rating_counts,
          'optionCounts', x.option_counts,
          'comments', x.comments
        ) order by x.question_id, array_position(
          array['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'], x.rater_group_type
        )), '[]'::jsonb)
        from app.result_cells x where x.cycle_id = c.id and x.ratee_id = r.person_id
      )
    )
  )
  from app.cycle_ratees r
  join app.people p on p.workspace_id = r.workspace_id and p.id = r.person_id
  where r.cycle_id = c.id and r.person_id = ratee
$$;

comment on function app.report_of(app.cycles, uuid) is
  'The head and the stored result rows of one reviewee of a run. It reads no answer and no assignment.';


create function api.report_cells(ws uuid, cycle_id uuid, ratee_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
  v_manager uuid;
  v_ratee_sub text;
  v_manager_sub text;
  v_listed boolean := false;
  v_admin boolean;
  v_given boolean;
begin
  v_actor := app.actor(ws, 'STAFF');
  select c.* into v_cycle from app.cycles c
  where c.workspace_id = ws and c.id = report_cells.cycle_id;
  if v_cycle.id is not null then
    select true, r.manager_at_close, r.ratee_sub, r.manager_sub
    into v_listed, v_manager, v_ratee_sub, v_manager_sub
    from app.cycle_ratees r
    where r.workspace_id = ws and r.cycle_id = v_cycle.id and r.person_id = report_cells.ratee_id;
  end if;
  v_admin := app.role_rank(v_actor.role) >= app.role_rank('HR_ADMIN');

  if v_admin and coalesce(v_listed, false) then
    -- An administrator is held to the state of the run, not to the release.
    perform app.require_results(v_cycle, 'REPORT');
    v_given := true;
  else
    -- The reviewee, or the manager recorded at close, and only once released.
    -- Not the manager of today: the reporting line is not read here. And
    -- each by the Google account the report was bound to, not by the person
    -- alone: a person unlinked and accepted by another account brings that
    -- account no report of the earlier holder, who may have written part of
    -- it (the self-review, the manager's comments).
    v_given := coalesce(v_listed, false)
      and v_cycle.status in ('CLOSED', 'ARCHIVED')
      and v_cycle.results_released
      and v_cycle.results_status = 'COMPUTED'
      and v_cycle.results_computed_at is not null
      and (
        (report_cells.ratee_id = v_actor.id and v_ratee_sub = v_actor.google_sub)
        or (v_manager = v_actor.id and v_manager_sub = v_actor.google_sub)
      );
  end if;
  if not coalesce(v_given, false) then
    -- One refusal for every reason, so that it tells nothing: no such run, a
    -- person not reviewed in it, someone else's report, not released yet.
    perform app.refuse('REPORT_NOT_FOUND', 'There is no such report.');
  end if;

  return app.ok(app.report_frame(v_cycle) || app.report_of(v_cycle, report_cells.ratee_id));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'report_cells');
end
$$;

comment on function api.report_cells(uuid, uuid, uuid) is
  'The one way a report is read: the stored, already withheld results of one reviewee, with the questionnaire and the template to lay them out. For the reviewee and the manager recorded at close once released, each by the Google account the report was bound to; for administrators once computed; and for nobody else.';


create function api.cycle_export_rows(ws uuid, cycle_id uuid, ratee_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
  v_reports jsonb;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_cycle := app.cycle_in(ws, cycle_id);
  perform app.require_results(v_cycle, 'EXPORT');
  if ratee_id is not null and not exists (
    select 1 from app.cycle_ratees r
    where r.workspace_id = ws and r.cycle_id = v_cycle.id
      and r.person_id = cycle_export_rows.ratee_id
  ) then
    perform app.refuse('EXPORT_RATEE_NOT_IN_CYCLE', 'That person was not reviewed in this run.');
  end if;
  select coalesce(jsonb_agg(app.report_of(v_cycle, p.id) order by lower(p.display_name), p.id), '[]'::jsonb)
  into v_reports
  from app.cycle_ratees r
  join app.people p on p.workspace_id = r.workspace_id and p.id = r.person_id
  where r.cycle_id = v_cycle.id
    and (cycle_export_rows.ratee_id is null or r.person_id = cycle_export_rows.ratee_id);
  -- Recorded before the rows are returned.
  perform app.audit(
    ws, v_actor.id, 'EXPORT_REQUESTED', 'CYCLE', v_cycle.id, v_cycle.name,
    jsonb_build_object(
      'format', 'CSV', 'rateeId', cycle_export_rows.ratee_id,
      'reports', jsonb_array_length(v_reports)
    ),
    'light'
  );
  return app.ok(app.report_frame(v_cycle) || jsonb_build_object(
    'cycle', app.report_cycle(v_cycle), 'reports', v_reports
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'cycle_export_rows');
end
$$;

comment on function api.cycle_export_rows(uuid, uuid, uuid) is
  'The stored results of one reviewee or of every reviewee of a run, for an administrator to write out as a file. The same rows the reports are made of; audited.';


insert into app.function_kinds (name, kind, max_body_bytes) values
  ('report_cells', 'read', 8000),
  ('cycle_export_rows', 'write', 8000);

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function
  api.report_cells(uuid, uuid, uuid),
  api.cycle_export_rows(uuid, uuid, uuid)
from public, anon, authenticated;

grant execute on function
  api.report_cells(uuid, uuid, uuid),
  api.cycle_export_rows(uuid, uuid, uuid)
to authenticated;
