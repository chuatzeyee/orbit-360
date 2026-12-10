-- The export of a workspace, now with the stored results of its runs. The
-- results are the rows the reports are made of, already under the minimum;
-- raw answers stay out, as before, but for the caller's own.

create or replace function api.export_workspace(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
set extra_float_digits = 1
as $$
declare
  v_actor app.people;
  v_workspace app.workspaces;
begin
  v_actor := app.actor(ws, 'SUPER_ADMIN', true);
  select w.* into v_workspace from app.workspaces w where w.id = ws;
  -- Recorded first, so that the trail in the document ends with this export.
  -- Never refused for bytes: a full workspace must still be able to leave.
  perform app.audit(
    ws, v_actor.id, 'WORKSPACE_EXPORTED', 'WORKSPACE', ws, v_workspace.name, null, 'always'
  );
  return app.ok(jsonb_build_object(
    'format', 'orbit-workspace-export',
    'formatVersion', 1,
    'exportedAt', app.iso(app.now_ms()),
    'exportedBy', v_actor.id,
    'workspace', jsonb_build_object(
      'id', v_workspace.id, 'name', v_workspace.name, 'createdAt', app.iso(v_workspace.created_at)
    ),
    'settings', (
      select jsonb_build_object(
        'site', s.site, 'supportContact', s.support_contact, 'updatedAt', app.iso(s.updated_at)
      )
      from app.workspace_settings s where s.workspace_id = ws
    ),
    'logo', (
      select jsonb_build_object(
        'mediaType', 'image/png', 'base64', translate(encode(l.png, 'base64'), E'\n', '')
      )
      from app.workspace_logos l where l.workspace_id = ws
    ),
    'people', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'username', p.username, 'email', p.email, 'displayName', p.display_name,
        'jobTitle', p.job_title, 'role', p.role, 'isActive', p.is_active,
        'managerId', p.manager_id, 'divisionId', p.division_id, 'branchId', p.branch_id,
        'unitId', p.unit_id, 'hasAccepted', p.user_id is not null,
        'acceptedAt', app.iso(p.accepted_at), 'createdAt', app.iso(p.created_at)
      ) order by p.created_at, p.id), '[]'::jsonb)
      from app.people p where p.workspace_id = ws
    ),
    'orgUnits', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', o.id, 'level', o.level, 'name', o.name, 'code', o.code,
        'parentId', o.parent_id, 'externalId', o.external_id, 'isActive', o.is_active
      ) order by o.level, o.name, o.id), '[]'::jsonb)
      from app.org_units o where o.workspace_id = ws
    ),
    'surveys', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'title', s.title, 'status', s.status, 'draft', s.draft,
        'createdAt', app.iso(s.created_at), 'updatedAt', app.iso(s.updated_at),
        'versions', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'id', v.id, 'versionNumber', v.version_number, 'checksum', v.checksum,
            'canonicalText', v.canonical_text, 'publishedAt', app.iso(v.published_at),
            'publishedBy', v.published_by, 'withdrawnAt', app.iso(v.withdrawn_at)
          ) order by v.version_number), '[]'::jsonb)
          from app.survey_versions v where v.workspace_id = ws and v.survey_id = s.id
        )
      ) order by s.created_at, s.id), '[]'::jsonb)
      from app.surveys s where s.workspace_id = ws
    ),
    'reportTemplates', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', t.id, 'name', t.name, 'description', t.description,
        'createdAt', app.iso(t.created_at),
        'versions', (
          select coalesce(jsonb_agg(
            app.template_version_json(v, true) order by v.version_number
          ), '[]'::jsonb)
          from app.report_template_versions v where v.template_id = t.id
        )
      ) order by t.created_at, t.id), '[]'::jsonb)
      from app.report_templates t where t.workspace_id = ws
    ),
    'cycles', (
      select coalesce(jsonb_agg(app.cycle_detail(c) || jsonb_build_object(
        'ratees', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'personId', r.person_id, 'managerAtClose', r.manager_at_close
          ) order by r.person_id), '[]'::jsonb)
          from app.cycle_ratees r where r.cycle_id = c.id
        ),
        -- Who reviews whom and whether it was submitted, which administrators
        -- see already. Not when it was opened, not how much was written.
        'assignments', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'id', a.id, 'raterId', a.rater_id, 'rateeId', a.ratee_id,
            'raterGroupType', a.rater_group_type, 'status', a.status,
            'submittedAt', app.iso(a.submitted_at)
          ) order by a.created_at, a.id), '[]'::jsonb)
          from app.assignments a where a.cycle_id = c.id
        ),
        -- The stored results, exactly as the reports read them: a withheld
        -- group has no count here because the table holds none.
        'resultGroups', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'rateeId', g.ratee_id, 'raterGroupType', g.rater_group_type,
            'outcome', g.outcome, 'responseCount', g.response_count,
            'attributedRaterId', g.attributed_rater_id, 'minimum', g.min_applied
          ) order by g.ratee_id, g.rater_group_type), '[]'::jsonb)
          from app.result_groups g where g.cycle_id = c.id
        ),
        'resultCells', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'rateeId', x.ratee_id, 'questionId', x.question_id,
            'raterGroupType', x.rater_group_type, 'withheld', x.withheld,
            'answerCount', x.answer_count, 'mean', x.mean, 'median', x.median,
            'mode', x.mode, 'ratingCounts', x.rating_counts,
            'optionCounts', x.option_counts, 'comments', x.comments
          ) order by x.ratee_id, x.question_id, x.rater_group_type), '[]'::jsonb)
          from app.result_cells x where x.cycle_id = c.id
        ),
        'resultsFailureReason', c.results_failure_reason,
        'resultsExcludedAnswerCount', c.results_excluded_shown_count
      ) order by c.created_at, c.id), '[]'::jsonb)
      from app.cycles c where c.workspace_id = ws
    ),
    'myAnswers', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'assignmentId', a.id, 'cycleId', a.cycle_id, 'rateeId', a.ratee_id,
        'answers', (
          select coalesce(jsonb_agg(app.answer_json(r) order by r.question_id), '[]'::jsonb)
          from app.responses r where r.assignment_id = a.id
        )
      ) order by a.created_at, a.id), '[]'::jsonb)
      from app.assignments a
      where a.workspace_id = ws and a.rater_id = v_actor.id
        and a.answerer_sub = v_actor.google_sub
    ),
    'audit', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'seq', l.seq, 'at', app.iso(l.at), 'actorPersonId', l.actor_person_id,
        'action', l.action, 'entityType', l.entity_type, 'entityId', l.entity_id,
        'entityLabel', l.entity_label, 'facts', l.facts
      ) order by l.seq), '[]'::jsonb)
      from app.audit_logs l where l.workspace_id = ws
    )
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'export_workspace');
end
$$;

comment on function api.export_workspace(uuid) is
  'Everything the workspace holds as one document, for a super administrator: settings, people, organisation, questionnaires, templates, runs with who reviews whom and their stored results, and the audit trail. No answer of anyone but the caller, no account identifier.';

-- What activation sets aside, now with the counts a result cell carries: one
-- count for each value of a rating scale and for each option of a choice,
-- for each of the four groups of each reviewee.
create function app.version_counts_bytes(canonical_text text) returns bigint
language sql immutable
set search_path = ''
as $$
  select coalesce(sum(case q.kind
    when 'RATING' then 2 + 26 * (1 + (q.hi - q.lo) / greatest(q.step, 1))
    when 'MCQ' then 2 + 70 * jsonb_array_length(q.options)
    else 0
  end), 0)
  from app.version_question_rows(canonical_text) q
$$;

comment on function app.version_counts_bytes(text) is
  'The most bytes the counts of one reviewee''s cells of one group can take, from the frozen questionnaire.';

create or replace function app.reservation_of(c app.cycles) returns bigint
language sql stable
set search_path = ''
as $$
  select n.assignments * (
           app.cost('assignment') + app.cost('audit') + v.question_count * app.cost('answer')
           + app.version_option_bytes(v.canonical_text)
           + 2 * case when v.text_question_count > 0 then p.assignment_text_bytes else 0 end
         )
       + n.ratees * v.question_count * 4 * app.cost('result_cell')
       + n.ratees * 4 * app.version_counts_bytes(v.canonical_text)
       + n.ratees * 4 * app.cost('result_group')
  from app.survey_versions v
  cross join app.plan_of(c.workspace_id) p
  cross join lateral (
    select (select count(*) from app.assignments a where a.cycle_id = c.id) as assignments,
           (select count(*) from app.cycle_ratees r where r.cycle_id = c.id) as ratees
  ) n
  where v.workspace_id = c.workspace_id and v.id = c.survey_version_id
$$;

revoke all on all functions in schema app from public, anon, authenticated;
