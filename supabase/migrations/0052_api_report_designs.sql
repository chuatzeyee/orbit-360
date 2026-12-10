-- Report templates and designs: the functions a browser calls.
--
-- A template of a workspace is written as a draft and published as versions.
-- Creating one stores its first draft and publishes nothing; a draft is
-- saved under an edit counter; publishing checks the text against the bounds
-- and the comment rule, takes the SHA-256 of exactly the bytes received,
-- stores them as the next version and clears the draft. A version is frozen.
--
-- The templates seeded by migration (no workspace) are read by every
-- workspace and refuse every writer. A template or a version of another
-- workspace is answered as one that does not exist.
--
-- The functions of 0023 are replaced: their answers change shape (the
-- definition is text now) and two of them change what they do.

drop function api.report_templates(uuid);
drop function api.report_template(uuid, uuid);
drop function api.report_template_version(uuid, uuid, uuid);
drop function api.create_report_template(uuid, text, text);
drop function api.publish_report_template(uuid, uuid, text);
drop function app.template_json(app.report_templates, boolean);
drop function app.template_version_json(app.report_template_versions, boolean);
drop function app.template_definition(text, int);

-- ─── Reading a template into JSON ──────────────────────────────────────────

create function app.template_version_summary(v app.report_template_versions) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', v.id,
    'templateId', v.template_id,
    'versionNumber', v.version_number,
    'schemaVersion', v.schema_version,
    'minResponses', v.min_responses,
    'publishedAt', app.iso(v.published_at),
    'publishedBy', app.person_ref_of(v.workspace_id, v.published_by),
    'onOffer', true,
    'contentChecksum', v.content_checksum,
    'checkedSurveyVersionId', v.checked_survey_version_id
  )
$$;

comment on function app.template_version_summary(app.report_template_versions) is
  'A version without its text: what a list of versions shows.';

-- `ws` is the workspace of the caller: a seeded template is read by all, and
-- the count of runs bound to it is the caller's own runs only.
create function app.template_summary(t app.report_templates, ws uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', t.id,
    'name', t.name,
    'description', t.description,
    'scope', case when t.survey_id is null then 'GENERAL' else 'SURVEY' end,
    'survey', (
      select jsonb_build_object('id', s.id, 'title', s.title)
      from app.surveys s where s.workspace_id = t.workspace_id and s.id = t.survey_id
    ),
    'isStandard', t.is_standard,
    'isReadOnly', t.workspace_id is null,
    'state', t.state,
    'latestVersionNumber', (
      select max(v.version_number) from app.report_template_versions v where v.template_id = t.id
    ),
    'versionCount', (
      select count(*) from app.report_template_versions v where v.template_id = t.id
    ),
    'hasDraft', t.draft_text is not null,
    'boundCycleCount', (
      select count(*) from app.cycles c
      join app.report_template_versions v on v.id = c.report_template_version_id
      where c.workspace_id = ws and v.template_id = t.id
    ),
    'createdAt', app.iso(t.created_at),
    'updatedAt', app.iso(t.updated_at)
  )
$$;

create function app.template_detail(t app.report_templates, ws uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select app.template_summary(t, ws) || jsonb_build_object(
    'editCounter', t.draft_edit_counter,
    'draft', case when t.draft_text is null then null else jsonb_build_object(
      'definitionText', t.draft_text,
      'schemaVersion', t.draft_schema_version,
      'editCounter', t.draft_edit_counter,
      'updatedAt', app.iso(t.updated_at)
    ) end,
    'versions', (
      select coalesce(
        jsonb_agg(app.template_version_summary(v) order by v.version_number desc), '[]'::jsonb
      )
      from app.report_template_versions v where v.template_id = t.id
    ),
    'createdBy', app.person_ref_of(t.workspace_id, t.created_by)
  )
$$;

comment on function app.template_detail(app.report_templates, uuid) is
  'A template as the editor reads it: its draft as text with the edit counter, and its versions, newest first, without their texts.';

-- ─── Finding a template to change ──────────────────────────────────────────

create function app.template_mine(ws uuid, template_id uuid) returns app.report_templates
language plpgsql
set search_path = ''
as $$
declare
  v_template app.report_templates;
begin
  select t.* into v_template from app.report_templates t
  where t.id = template_mine.template_id and (t.workspace_id is null or t.workspace_id = ws)
  for update;
  if v_template.id is null then
    perform app.refuse('NOT_FOUND', 'There is no such report template.');
  end if;
  if v_template.workspace_id is null then
    perform app.refuse(
      'REPORT_TEMPLATE_READ_ONLY', 'A template Orbit ships cannot be changed. Copy it to change it.'
    );
  end if;
  return v_template;
end
$$;

comment on function app.template_mine(uuid, uuid) is
  'One of the workspace''s own templates, locked for a change. A seeded template is refused as read-only; another workspace''s is not found.';

create function app.template_changed(t app.report_templates, edit_counter int) returns void
language plpgsql
set search_path = ''
as $$
begin
  if edit_counter is null or edit_counter < 0 then
    perform app.invalid('editCounter', 'Must be a whole number, 0 or more.');
  end if;
  if t.draft_edit_counter <> edit_counter then
    perform app.refuse(
      'REPORT_TEMPLATE_STALE', 'The template was changed since you opened it.',
      jsonb_build_object(
        'changedBy', app.person_ref_of(t.workspace_id, t.updated_by),
        'changedAt', app.iso(t.updated_at),
        'hasDraft', t.draft_text is not null,
        'editCounter', t.draft_edit_counter
      )
    );
  end if;
end
$$;

-- A template for any questionnaire must be a design: a version 1 definition
-- names the questions of one questionnaire.
create function app.template_scope_fits(survey_id uuid, schema_version int) returns void
language plpgsql
set search_path = ''
as $$
begin
  if survey_id is null and schema_version = 1 then
    perform app.refuse(
      'REPORT_TEMPLATE_DOES_NOT_FIT',
      'A template for any questionnaire must be a design.',
      jsonb_build_object('path', 'schemaVersion')
    );
  end if;
end
$$;

create function app.template_name_free(ws uuid, name text, except_id uuid) returns void
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from app.report_templates t
    where (t.workspace_id = ws or t.workspace_id is null)
      and lower(t.name) = lower(template_name_free.name)
      and t.id is distinct from except_id
  ) then
    perform app.refuse('CONFLICT', 'Another report template already has that name.');
  end if;
end
$$;

-- The name and the description of a body, checked. Returns {name, description}.
create function app.template_naming(body jsonb, name_needed boolean) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_name text := null;
  v_description text;
begin
  if name_needed or body ? 'name' then
    v_name := app.text_of(body, 'name', 200, true);
  end if;
  if body ? 'description' and jsonb_typeof(body -> 'description') not in ('string', 'null') then
    perform app.invalid('description', 'Must be text or null.');
  end if;
  v_description := nullif(app.trim(body ->> 'description'), '');
  if char_length(v_description) > 2000 then
    perform app.invalid('description', 'Must be at most 2000 characters.');
  end if;
  return jsonb_build_object('name', v_name, 'description', v_description);
end
$$;

-- ─── Reads ─────────────────────────────────────────────────────────────────

create function api.report_templates(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  return app.ok(jsonb_build_object('items', (
    select coalesce(jsonb_agg(
      app.template_summary(t, ws)
      order by t.is_standard desc, (t.workspace_id is null) desc, lower(t.name), t.id
    ), '[]'::jsonb)
    from app.report_templates t
    where t.workspace_id is null or t.workspace_id = ws
  )));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'report_templates');
end
$$;

comment on function api.report_templates(uuid) is
  'The templates Orbit ships and the workspace''s own, the shipped ones first, with scope, state and whether each has a draft.';


create function api.report_template(ws uuid, template_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  return app.ok(app.template_detail(app.template_in(ws, template_id), ws));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'report_template');
end
$$;

comment on function api.report_template(uuid, uuid) is
  'One template with its draft as text, its edit counter and the list of its versions, newest first.';


create function api.report_template_version(ws uuid, template_id uuid, version_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_template app.report_templates;
  v_version app.report_template_versions;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  v_template := app.template_in(ws, template_id);
  select v.* into v_version from app.report_template_versions v
  where v.template_id = v_template.id and v.id = version_id;
  if v_version.id is null then
    perform app.refuse('NOT_FOUND', 'There is no such report template.');
  end if;
  return app.ok(app.template_version_summary(v_version) || jsonb_build_object(
    'templateName', v_template.name,
    'isStandard', v_template.is_standard,
    'definitionText', v_version.definition_text
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'report_template_version');
end
$$;

comment on function api.report_template_version(uuid, uuid, uuid) is
  'One version of a template with its definition as the text that was published and the checksum of that text.';

-- ─── Writes ────────────────────────────────────────────────────────────────

create function api.create_report_template(ws uuid, body text, definition text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_plan app.plans;
  v_body jsonb;
  v_naming jsonb;
  v_survey_id uuid := null;
  v_lifted jsonb;
  v_template app.report_templates;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_plan := app.plan_of(ws);
  v_body := app.json_object(body, 6000, array['name', 'description', 'surveyId']);
  v_naming := app.template_naming(v_body, true);
  if v_body ? 'surveyId' and jsonb_typeof(v_body -> 'surveyId') <> 'null' then
    v_survey_id := app.uuid_or_null(v_body ->> 'surveyId');
    if jsonb_typeof(v_body -> 'surveyId') <> 'string' or v_survey_id is null then
      perform app.invalid('surveyId', 'Must be the identifier of a questionnaire, or null.');
    end if;
  end if;
  v_lifted := app.check_design(definition, v_plan.report_template_bytes, false);
  perform app.template_scope_fits(v_survey_id, (v_lifted ->> 'schemaVersion')::int);

  perform app.lock_usage(ws);
  if v_survey_id is not null then
    perform app.survey_in(ws, v_survey_id);
  end if;
  perform app.limit_reached(
    'reportTemplates',
    (select count(*) from app.report_templates t where t.workspace_id = ws),
    v_plan.max_report_templates
  );
  perform app.template_name_free(ws, v_naming ->> 'name', null);
  perform app.charge(ws, app.cost('report_template') + octet_length(definition), 'grow');
  insert into app.report_templates as t (
    workspace_id, name, description, survey_id, state, draft_text, draft_schema_version,
    created_by, created_at, updated_by, updated_at
  ) values (
    ws, v_naming ->> 'name', v_naming ->> 'description', v_survey_id, 'NEVER_PUBLISHED',
    definition, (v_lifted ->> 'schemaVersion')::int,
    v_actor.id, app.now_ms(), v_actor.id, app.now_ms()
  )
  returning t.* into v_template;
  perform app.audit(
    ws, v_actor.id, 'REPORT_TEMPLATE_CREATED', 'REPORT_TEMPLATE', v_template.id, v_template.name,
    jsonb_build_object(
      'schemaVersion', v_lifted -> 'schemaVersion',
      'scope', case when v_survey_id is null then 'GENERAL' else 'SURVEY' end
    ),
    'grow'
  );
  return app.ok(app.template_detail(v_template, ws));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'create_report_template');
end
$$;

comment on function api.create_report_template(uuid, text, text) is
  'A new template of the workspace. The definition is stored as its first draft, held to the bounds; nothing is published.';


create function api.save_report_template_draft(
  ws uuid, template_id uuid, definition text, edit_counter int, body text default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_plan app.plans;
  v_template app.report_templates;
  v_naming jsonb := '{}'::jsonb;
  v_lifted jsonb;
  v_delta bigint;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_plan := app.plan_of(ws);
  if body is not null then
    v_naming := app.template_naming(app.json_object(body, 6000, array['name', 'description']), false)
      || jsonb_build_object('describes', body::jsonb ? 'description');
  end if;
  perform app.lock_usage(ws);
  v_template := app.template_mine(ws, template_id);
  perform app.template_changed(v_template, edit_counter);
  v_lifted := app.check_design(definition, v_plan.report_template_bytes, false);
  perform app.template_scope_fits(v_template.survey_id, (v_lifted ->> 'schemaVersion')::int);
  if v_naming ->> 'name' is not null then
    perform app.template_name_free(ws, v_naming ->> 'name', v_template.id);
  end if;

  v_delta := octet_length(definition) - coalesce(octet_length(v_template.draft_text), 0);
  if v_delta > 0 then
    perform app.charge(ws, v_delta, 'grow');
  elsif v_delta < 0 then
    perform app.credit(ws, -v_delta);
  end if;
  update app.report_templates t
  set draft_text = definition,
      draft_schema_version = (v_lifted ->> 'schemaVersion')::int,
      draft_edit_counter = t.draft_edit_counter + 1,
      name = coalesce(v_naming ->> 'name', t.name),
      description = case when (v_naming ->> 'describes')::boolean
        then v_naming ->> 'description' else t.description end,
      updated_at = greatest(app.now_ms(), t.updated_at + interval '1 millisecond'),
      updated_by = v_actor.id
  where t.id = v_template.id
  returning t.* into v_template;
  return app.ok(app.template_detail(v_template, ws));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'save_report_template_draft');
end
$$;

comment on function api.save_report_template_draft(uuid, uuid, text, integer, text) is
  'Replaces the draft with the text sent, if the edit counter is still the one the caller read. The optional body renames or describes the template. Held to the bounds; the comment rule is asked at publication.';


create function api.start_report_template_draft(ws uuid, template_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_template app.report_templates;
  v_latest app.report_template_versions;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  perform app.lock_usage(ws);
  v_template := app.template_mine(ws, template_id);
  -- A template that has a draft keeps it: asking twice changes nothing.
  if v_template.draft_text is null then
    select v.* into v_latest from app.report_template_versions v
    where v.template_id = v_template.id
    order by v.version_number desc limit 1;
    perform app.template_scope_fits(v_template.survey_id, v_latest.schema_version);
    perform app.charge(ws, octet_length(v_latest.definition_text), 'grow');
    update app.report_templates t
    set draft_text = v_latest.definition_text,
        draft_schema_version = v_latest.schema_version,
        draft_edit_counter = t.draft_edit_counter + 1,
        updated_at = greatest(app.now_ms(), t.updated_at + interval '1 millisecond'),
        updated_by = v_actor.id
    where t.id = v_template.id
    returning t.* into v_template;
  end if;
  return app.ok(app.template_detail(v_template, ws));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'start_report_template_draft');
end
$$;

comment on function api.start_report_template_draft(uuid, uuid) is
  'Starts a draft of one of the workspace''s own templates from the text of its latest version. A template that has a draft keeps it.';


create function api.publish_report_template(
  ws uuid, template_id uuid, definition text, edit_counter int,
  checked_survey_version_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_plan app.plans;
  v_template app.report_templates;
  v_lifted jsonb;
  v_checksum text;
  v_latest app.report_template_versions;
  v_version app.report_template_versions;
  v_delta bigint;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_plan := app.plan_of(ws);
  perform app.lock_usage(ws);
  v_template := app.template_mine(ws, template_id);
  perform app.template_changed(v_template, edit_counter);
  -- The bounds, and the rule no design may break: every released comment shown.
  v_lifted := app.check_design(definition, v_plan.report_template_bytes, true);
  perform app.template_scope_fits(v_template.survey_id, (v_lifted ->> 'schemaVersion')::int);
  if (v_lifted ->> 'showsEveryComment')::boolean is not true then
    perform app.refuse(
      'REPORT_TEMPLATE_DOES_NOT_FIT',
      'A template must show every comment: one comments block with no question or group left out.',
      jsonb_build_object('path', 'pages')
    );
  end if;

  -- What the design was checked against: a version of the questionnaire it is
  -- for, or nothing where it is for any.
  if v_template.survey_id is null then
    if checked_survey_version_id is not null then
      perform app.invalid(
        'checkedSurveyVersionId', 'A template for any questionnaire is checked against none.'
      );
    end if;
  elsif not exists (
    select 1 from app.survey_versions s
    where s.workspace_id = ws and s.survey_id = v_template.survey_id
      and s.id = checked_survey_version_id
  ) then
    perform app.invalid(
      'checkedSurveyVersionId', 'Must be a version of the questionnaire the template is for.'
    );
  end if;

  v_checksum := encode(sha256(convert_to(definition, 'UTF8')), 'hex');
  select v.* into v_latest from app.report_template_versions v
  where v.template_id = v_template.id
  order by v.version_number desc limit 1;
  if v_latest.content_checksum = v_checksum then
    perform app.refuse('CONFLICT', 'The definition is the same as the latest version.');
  end if;
  perform app.limit_reached(
    'versionsPerTemplate', coalesce(v_latest.version_number, 0), v_plan.max_versions_per_template
  );
  -- The version is charged and the draft it replaces is given back.
  v_delta := app.cost('report_template_version') + octet_length(definition)
    - coalesce(octet_length(v_template.draft_text), 0);
  if v_delta > 0 then
    perform app.charge(ws, v_delta, 'grow');
  elsif v_delta < 0 then
    perform app.credit(ws, -v_delta);
  end if;
  insert into app.report_template_versions as v (
    workspace_id, template_id, version_number, schema_version, definition_text,
    content_checksum, checked_survey_version_id, min_responses, shows_every_comment,
    published_at, published_by
  ) values (
    ws, v_template.id, coalesce(v_latest.version_number, 0) + 1,
    (v_lifted ->> 'schemaVersion')::int, definition, v_checksum, checked_survey_version_id,
    (v_lifted ->> 'minResponses')::int, true, app.now_ms(), v_actor.id
  )
  returning v.* into v_version;
  update app.report_templates t
  set draft_text = null,
      draft_schema_version = null,
      draft_edit_counter = t.draft_edit_counter + 1,
      state = 'PUBLISHED',
      updated_at = greatest(app.now_ms(), t.updated_at + interval '1 millisecond'),
      updated_by = v_actor.id
  where t.id = v_template.id
  returning t.* into v_template;
  perform app.audit(
    ws, v_actor.id, 'REPORT_TEMPLATE_PUBLISHED', 'REPORT_TEMPLATE', v_template.id,
    v_template.name,
    jsonb_build_object(
      'versionNumber', v_version.version_number, 'schemaVersion', v_version.schema_version,
      'contentChecksum', v_checksum
    ),
    'grow'
  );
  return app.ok(
    app.template_version_summary(v_version)
      || jsonb_build_object('template', app.template_detail(v_template, ws))
  );
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'publish_report_template');
end
$$;

comment on function api.publish_report_template(uuid, uuid, text, integer, uuid) is
  'The next version of one of the workspace''s own templates: the text sent, checked against the bounds and the comment rule, stored byte for byte with the SHA-256 of its bytes. Clears the draft. Returns the version with its checksum and the template.';

-- ─── The gate and the grants ───────────────────────────────────────────────

update app.function_kinds set max_body_bytes = 280000
where name in ('create_report_template', 'publish_report_template');
insert into app.function_kinds (name, kind, max_body_bytes) values
  ('save_report_template_draft', 'write', 280000),
  ('start_report_template_draft', 'write', 8000);

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function
  api.report_templates(uuid),
  api.report_template(uuid, uuid),
  api.report_template_version(uuid, uuid, uuid),
  api.create_report_template(uuid, text, text),
  api.save_report_template_draft(uuid, uuid, text, integer, text),
  api.start_report_template_draft(uuid, uuid),
  api.publish_report_template(uuid, uuid, text, integer, uuid)
from public, anon, authenticated;

grant execute on function
  api.report_templates(uuid),
  api.report_template(uuid, uuid),
  api.report_template_version(uuid, uuid, uuid),
  api.create_report_template(uuid, text, text),
  api.save_report_template_draft(uuid, uuid, text, integer, text),
  api.start_report_template_draft(uuid, uuid),
  api.publish_report_template(uuid, uuid, text, integer, uuid)
to authenticated;
