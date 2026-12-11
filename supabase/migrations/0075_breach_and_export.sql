-- Orbit platform, migration 0075: telling organisations, and the export.
--
-- If personal data held in Orbit is lost or read by somebody who should not,
-- the operator must tell each organisation it concerns without delay: it is
-- the organisation that assesses the breach and, where the law says so,
-- notifies the Commission and the people affected. Orbit sends no e-mail, so
-- the operator needs two things from the database:
--
--   * whom to write to (app.breach_contacts): each organisation's officer,
--     and its super administrators where it has named none;
--   * a line that organisation's administrators see when they next sign in
--     (app.notify_workspace), read from session().
--
-- The export of an organisation gains what the last migrations added.

create function app.breach_contacts(ws uuid default null)
returns table (
  workspace_id uuid,
  slug text,
  name text,
  officer_name text,
  officer_email text,
  officer_phone text,
  super_administrators text[]
)
language sql stable
set search_path = ''
as $$
  select w.id, w.slug, w.name, d.officer_name, d.officer_email, d.officer_phone,
    (
      select coalesce(array_agg(p.email order by p.email), '{}')
      from app.people p
      where p.workspace_id = w.id and p.role = 'SUPER_ADMIN' and p.is_active
        and p.user_id is not null
    )
  from app.workspaces w
  left join app.workspace_data_protection d on d.workspace_id = w.id
  where breach_contacts.ws is null or w.id = breach_contacts.ws
  order by w.slug
$$;

comment on function app.breach_contacts(uuid) is
  'Operator: whom to write to about a breach, for one organisation or (null) for all: the data protection officer it named, and its active super administrators. Read it only when there is something to tell.';

create function app.notify_workspace(ws uuid, notice text) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_notice text := nullif(btrim(coalesce(notice, '')), '');
begin
  if char_length(v_notice) > 300 then
    raise exception 'A notice is at most 300 characters.';
  end if;
  if v_notice is not null and not app.one_line(v_notice) then
    raise exception 'A notice is one line.';
  end if;
  update app.workspace_data_protection d
  set operator_notice = v_notice, updated_at = now()
  where d.workspace_id = ws;
  if not found then
    raise exception 'There is no such organisation.';
  end if;
  -- That a notice was set, never its words.
  perform app.platform_audit(
    'WORKSPACE_NOTICE_SET', 'WORKSPACE', ws, null,
    jsonb_build_object('set', v_notice is not null)
  );
end
$$;

comment on function app.notify_workspace(uuid, text) is
  'Operator: a line for the administrators of one organisation, shown when they next sign in. Null takes it away. It is not a substitute for writing to the officer.';

-- ─── export_workspace ───────────────────────────────────────────────────────

-- As migration 0054 wrote it, with the data protection settings and the
-- requests. (Each run carries its purpose and the day it is deleted already:
-- they are part of the summary every run is read through.)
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

comment on function api.export_workspace(uuid) is
  'Everything the workspace holds as one document: settings, data protection, people, questionnaires, report templates, runs with their stored results, members'' requests, the caller''s own answers and the audit trail.';

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function api.export_workspace(uuid) from public, anon, authenticated;
grant execute on function api.export_workspace(uuid) to authenticated;
