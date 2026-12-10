-- Report designs: binding one to a run, and reading it with a report.
--
-- The wall does not move. A design never changes what the report read
-- returns: the groups, the counts, the figures and the comments are the stored
-- rows of 0040 to 0044, withheld before any design is looked at. The one thing
-- a design can do is raise the minimum, through min_responses, which
-- app.compute_results and the checks of the result tables already read as
-- greatest(run, template), never under three. Nothing here touches them.
--
-- What changes: a new run is bound to the Reel; a template made for one
-- questionnaire is bound only to a run of that questionnaire; and the bound
-- version is delivered as the text that was published, with its checksum,
-- wherever a report or a run reads it.

create function app.default_template_version() returns uuid
language sql stable
set search_path = ''
as $$
  select coalesce(
    (
      select v.id from app.report_template_versions v
      where v.id = '01400000-0000-4000-8000-000000000004' and v.workspace_id is null
    ),
    (
      select v.id from app.report_template_versions v
      join app.report_templates t on t.id = v.template_id
      where t.is_standard
      order by v.version_number desc limit 1
    )
  )
$$;

comment on function app.default_template_version() is
  'The version a new run is bound to: the Reel''s, or the standard template''s where there is no Reel.';

-- The bound version as a report and a run read it.
create function app.bound_template(v app.report_template_versions) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'templateId', v.template_id,
    'versionId', v.id,
    'name', t.name,
    'versionNumber', v.version_number,
    'isStandard', t.is_standard,
    'schemaVersion', v.schema_version,
    'minResponses', v.min_responses,
    'contentChecksum', v.content_checksum,
    'definitionText', v.definition_text
  )
  from app.report_templates t where t.id = v.template_id
$$;

comment on function app.bound_template(app.report_template_versions) is
  'A template version as it is delivered with a report: the text that was published and its checksum. The browser checks the text again before it lays anything out.';

create or replace function app.report_frame(c app.cycles) returns jsonb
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
    'template', app.bound_template(t)
  )
  from app.report_template_versions t
  where t.id = c.report_template_version_id
$$;

create or replace function app.cycle_template_json(c app.cycles) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'template', jsonb_build_object(
      'id', t.id, 'name', t.name, 'isStandard', t.is_standard,
      'isReadOnly', t.workspace_id is null,
      'scope', case when t.survey_id is null then 'GENERAL' else 'SURVEY' end
    ),
    'version', app.template_version_summary(v),
    'bound', app.bound_template(v),
    'isFrozen', c.status <> 'DRAFT'
  )
  from app.report_template_versions v
  join app.report_templates t on t.id = v.template_id
  where v.id = c.report_template_version_id
$$;

create or replace function api.bind_template(ws uuid, cycle_id uuid, version_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
  v_version app.report_template_versions;
  v_scope uuid;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_cycle := app.cycle_in(ws, cycle_id, 'update');
  select v.* into v_version from app.report_template_versions v
  where v.id = version_id and (v.workspace_id is null or v.workspace_id = ws);
  if v_version.id is null then
    perform app.refuse('NOT_FOUND', 'There is no such report template.');
  end if;
  if v_cycle.status <> 'DRAFT' then
    perform app.refuse(
      'CYCLE_REPORT_TEMPLATE_FROZEN',
      'The report template of a run is fixed once the run has started.',
      jsonb_build_object('status', v_cycle.status)
    );
  end if;
  -- A template made for one questionnaire is bound only to a run of that
  -- questionnaire; a general one to any.
  select t.survey_id into v_scope from app.report_templates t where t.id = v_version.template_id;
  if v_scope is not null and not exists (
    select 1 from app.survey_versions s
    where s.workspace_id = ws and s.id = v_cycle.survey_version_id and s.survey_id = v_scope
  ) then
    perform app.refuse(
      'REPORT_TEMPLATE_DOES_NOT_FIT',
      'This template was made for another questionnaire than the run uses.',
      jsonb_build_object('surveyId', v_scope)
    );
  end if;
  if v_cycle.report_template_version_id <> v_version.id then
    update app.cycles c set report_template_version_id = v_version.id
    where c.id = v_cycle.id
    returning c.* into v_cycle;
    perform app.audit(
      ws, v_actor.id, 'CYCLE_REPORT_TEMPLATE_CHANGED', 'CYCLE', v_cycle.id, v_cycle.name,
      jsonb_build_object(
        'templateId', v_version.template_id, 'versionId', v_version.id,
        'versionNumber', v_version.version_number
      ),
      'light'
    );
  end if;
  return app.ok(app.cycle_template_json(v_cycle));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'bind_template');
end
$$;

comment on function api.bind_template(uuid, uuid, uuid) is
  'Binds a draft run to a version of a template Orbit ships or of one of the workspace''s own. A template made for one questionnaire is bound only to a run of that questionnaire.';

create or replace function api.create_cycle(ws uuid, body text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_plan app.plans;
  v_body jsonb;
  v_name text;
  v_description text;
  v_version app.survey_versions;
  v_survey_status text;
  v_start date;
  v_end date;
  v_groups text[];
  v_minimum int := 3;
  v_template uuid;
  v_cycle app.cycles;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_body := app.json_object(body, 6000, array[
    'name', 'description', 'surveyVersionId', 'startDate', 'endDate', 'raterGroups', 'minimum'
  ]);
  v_name := app.text_of(v_body, 'name', 500, true);
  if v_body ? 'description' and jsonb_typeof(v_body -> 'description') not in ('string', 'null') then
    perform app.invalid('description', 'Must be text or null.');
  end if;
  v_description := nullif(app.trim(v_body ->> 'description'), '');
  if char_length(v_description) > 2000 then
    perform app.invalid('description', 'Must be at most 2000 characters.');
  end if;
  v_start := app.date_of(v_body, 'startDate');
  v_end := app.date_of(v_body, 'endDate');
  if v_end < v_start then
    perform app.invalid('endDate', 'Must not be before the start date.');
  end if;
  perform app.doc_list(v_body -> 'raterGroups', 'raterGroups', 4);
  select array_agg(distinct g.value) into v_groups
  from jsonb_array_elements_text(v_body -> 'raterGroups') g;
  if v_groups is null
    or cardinality(v_groups) <> jsonb_array_length(v_body -> 'raterGroups')
    or not v_groups <@ array['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT']
  then
    perform app.invalid(
      'raterGroups', 'Choose at least one of SELF, MANAGER, PEER and DIRECT_REPORT, each once.'
    );
  end if;
  if v_body ? 'minimum' then
    v_minimum := app.doc_int(v_body -> 'minimum', 'minimum');
    if v_minimum not between 3 and 10 then
      perform app.invalid('minimum', 'Must be from 3 to 10.');
    end if;
  end if;
  if app.id_of(v_body, 'surveyVersionId') is null then
    perform app.invalid('surveyVersionId', 'Choose a questionnaire version.');
  end if;

  perform app.lock_usage(ws);
  v_plan := app.plan_of(ws);
  select v.* into v_version from app.survey_versions v
  where v.workspace_id = ws and v.id = app.id_of(v_body, 'surveyVersionId');
  select s.status into v_survey_status from app.surveys s
  where s.workspace_id = ws and s.id = v_version.survey_id;
  if v_version.id is null or v_survey_status = 'ARCHIVED' or v_version.withdrawn_at is not null then
    perform app.refuse(
      'CYCLE_SURVEY_VERSION_NOT_AVAILABLE', 'That questionnaire version cannot be used.',
      jsonb_build_object('reason', case
        when v_version.id is null then 'NOT_FOUND'
        when v_survey_status = 'ARCHIVED' then 'SURVEY_ARCHIVED'
        else 'VERSION_WITHDRAWN'
      end)
    );
  end if;
  perform app.limit_reached(
    'cycles', (select count(*) from app.cycles c where c.workspace_id = ws), v_plan.max_cycles
  );
  perform app.limit_reached(
    'openCycles',
    (select count(*) from app.cycles c where c.workspace_id = ws and c.status in ('DRAFT', 'ACTIVE')),
    v_plan.max_open_cycles
  );
  if exists (
    select 1 from app.cycles c where c.workspace_id = ws and lower(c.name) = lower(v_name)
  ) then
    perform app.refuse('CYCLE_NAME_TAKEN', 'Another run already has that name.');
  end if;
  -- A new run starts on the Reel, the default design.
  v_template := app.default_template_version();

  perform app.charge(
    ws,
    app.cost('cycle') + coalesce(octet_length(v_description), 0)
      + cardinality(v_groups) * app.cost('rater_group'),
    'grow'
  );
  insert into app.cycles as c (
    workspace_id, name, description, start_date, end_date, survey_version_id,
    report_template_version_id, created_at, created_by
  ) values (
    ws, v_name, v_description, v_start, v_end, v_version.id, v_template, app.now_ms(), v_actor.id
  )
  returning c.* into v_cycle;
  insert into app.cycle_rater_groups (cycle_id, group_type, workspace_id, is_anonymous, min_responses)
  select v_cycle.id, g, ws, g in ('PEER', 'DIRECT_REPORT'),
         case when g in ('PEER', 'DIRECT_REPORT') then v_minimum end
  from unnest(v_groups) g;
  perform app.audit(
    ws, v_actor.id, 'CYCLE_CREATED', 'CYCLE', v_cycle.id, v_name,
    jsonb_build_object(
      'surveyVersionId', v_version.id, 'startDate', v_start, 'endDate', v_end,
      'raterGroups', to_jsonb(v_groups), 'minimum', v_minimum
    ),
    'grow'
  );
  return app.ok(app.cycle_detail(v_cycle));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'create_cycle');
end
$$;

comment on function api.create_cycle(uuid, text) is
  'A new run, as a draft, bound to a questionnaire version on offer and to the Reel, the default report design.';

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

revoke all on all functions in schema app from public, anon, authenticated;
