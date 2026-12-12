-- Orbit platform, migration 0094: the export in the organisation's own
-- levels, and the end of the three fixed ones.
--
-- The export of a workspace moves to format version 2: `orgLevels` (and
-- `nameLevelId`), `levelId` on an entry where `level` was, and one `unitId`
-- on a person where three identifiers were. Then the columns nothing reads
-- any more are dropped.

create or replace function api.export_workspace(ws uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
set extra_float_digits = '1'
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
    'formatVersion', 2,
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
    -- Whom members ask, how long runs are kept and what was accepted.
    'dataProtection', app.data_protection_json(ws) - 'operatorContact',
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
        'managerId', p.manager_id, 'unitId', p.org_unit_id,
        'hasAccepted', p.user_id is not null,
        'acceptedAt', app.iso(p.accepted_at), 'createdAt', app.iso(p.created_at)
      ) order by p.created_at, p.id), '[]'::jsonb)
      from app.people p where p.workspace_id = ws
    ),
    -- The organisation's own levels, from the top down, and the one it
    -- writes beside a name.
    'orgLevels', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', l.id, 'position', l.position, 'singular', l.singular, 'plural', l.plural
      ) order by l.position), '[]'::jsonb)
      from app.org_levels l where l.workspace_id = ws
    ),
    'nameLevelId', (
      select s.name_level_id from app.org_structures s where s.workspace_id = ws
    ),
    'orgUnits', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', o.id, 'levelId', o.level_id, 'name', o.name, 'code', o.code,
        'parentId', o.parent_id, 'externalId', o.external_id, 'isActive', o.is_active
      ) order by l.position, o.name, o.id), '[]'::jsonb)
      from app.org_units o
      join app.org_levels l on l.workspace_id = o.workspace_id and l.id = o.level_id
      where o.workspace_id = ws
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
      -- The definitions as the texts that were stored, drafts included.
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', t.id, 'name', t.name, 'description', t.description,
        'surveyId', t.survey_id, 'state', t.state,
        'createdAt', app.iso(t.created_at), 'updatedAt', app.iso(t.updated_at),
        'draft', case when t.draft_text is null then null else jsonb_build_object(
          'schemaVersion', t.draft_schema_version, 'definitionText', t.draft_text
        ) end,
        'versions', (
          select coalesce(jsonb_agg(
            app.template_version_summary(v)
              || jsonb_build_object('definitionText', v.definition_text)
            order by v.version_number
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
    -- Every request a member has made of the organisation, with its answer.
    'dataRequests', (
      select coalesce(jsonb_agg(
        app.request_json(q, false) || jsonb_build_object(
          'personId', q.person_id, 'closedBy', q.closed_by
        )
        order by q.made_at, q.id
      ), '[]'::jsonb)
      from app.data_requests q where q.workspace_id = ws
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

drop function app.check_place(uuid, uuid, uuid, uuid, app.people);

alter table app.people
  drop column division_id,
  drop column branch_id,
  drop column unit_id;

alter table app.org_units drop column level;

revoke all on all functions in schema app from public, anon, authenticated;
