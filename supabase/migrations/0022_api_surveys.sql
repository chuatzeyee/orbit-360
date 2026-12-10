-- Questionnaires as the browser calls them: the list, one questionnaire, a new
-- one, a save of the draft against its edit counter, publishing to a frozen
-- version, the versions on offer to a new run, and one version.

create function app.survey_in(ws uuid, survey_id uuid, for_update boolean default false)
returns app.surveys
language plpgsql
set search_path = ''
as $$
declare
  v_survey app.surveys;
begin
  if for_update then
    select s.* into v_survey from app.surveys s
    where s.workspace_id = ws and s.id = survey_in.survey_id
    for update;
  else
    select s.* into v_survey from app.surveys s
    where s.workspace_id = ws and s.id = survey_in.survey_id;
  end if;
  if v_survey.id is null then
    perform app.refuse('NOT_FOUND', 'There is no such questionnaire.');
  end if;
  return v_survey;
end
$$;

create function app.latest_version(s app.surveys) returns app.survey_versions
language sql stable
set search_path = ''
as $$
  select v from app.survey_versions v
  where v.workspace_id = s.workspace_id and v.survey_id = s.id
  order by v.version_number desc
  limit 1
$$;

create function app.person_ref_of(ws uuid, person uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select app.person_ref(p) from app.people p where p.workspace_id = ws and p.id = person
$$;

comment on function app.person_ref_of(uuid, uuid) is
  'A person of the workspace as the contract''s reference, by identifier.';

-- The document a questionnaire shows: its draft, or its latest version.
create function app.survey_document(s app.surveys) returns jsonb
language sql stable
set search_path = ''
as $$
  select coalesce(s.draft, (app.latest_version(s)).canonical_text::jsonb)
$$;

create function app.survey_summary(s app.surveys) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', s.id,
    'title', s.title,
    'status', s.status,
    'hasDraft', s.draft is not null,
    'latestVersionNumber', (app.latest_version(s)).version_number,
    'sectionCount', jsonb_array_length(d.doc -> 'sections'),
    'questionCount', (
      select coalesce(sum(jsonb_array_length(x.value -> 'questions')), 0)
      from jsonb_array_elements(d.doc -> 'sections') x
    ),
    'editCounter', s.edit_counter,
    'updatedBy', app.person_ref_of(s.workspace_id, s.updated_by),
    'updatedAt', app.iso(s.updated_at)
  )
  from (select app.survey_document(s) as doc) d
$$;

create function app.survey_detail(s app.surveys) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', s.id,
    'status', s.status,
    'hasDraft', s.draft is not null,
    'editCounter', s.edit_counter,
    'latestVersion', case when v.id is null then null else jsonb_build_object(
      'id', v.id, 'title', v.canonical_text::jsonb ->> 'title', 'versionNumber', v.version_number
    ) end,
    'isDraftUnchanged', s.draft is not null and v.id is not null
      and s.draft = v.canonical_text::jsonb,
    'definition', coalesce(s.draft, v.canonical_text::jsonb),
    'updatedBy', app.person_ref_of(s.workspace_id, s.updated_by),
    'updatedAt', app.iso(s.updated_at)
  )
  from (select (app.latest_version(s)).*) v
$$;

create function app.survey_title_free(ws uuid, title text, except_id uuid) returns void
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from app.surveys s
    where s.workspace_id = ws and lower(s.title) = lower(survey_title_free.title)
      and s.id is distinct from except_id
  ) then
    perform app.refuse('SURVEY_TITLE_TAKEN', 'Another questionnaire already has that title.');
  end if;
end
$$;

create function app.survey_changed(s app.surveys, edit_counter int) returns void
language plpgsql
set search_path = ''
as $$
begin
  if edit_counter is null or edit_counter < 0 then
    perform app.invalid('editCounter', 'Must be a whole number, 0 or more.');
  end if;
  if s.edit_counter <> edit_counter then
    perform app.refuse(
      'SURVEY_CHANGED', 'The questionnaire was changed since you opened it.',
      jsonb_build_object(
        'changedBy', app.person_ref_of(s.workspace_id, s.updated_by),
        'changedAt', app.iso(s.updated_at),
        'status', s.status,
        'hasDraft', s.draft is not null,
        'editCounter', s.edit_counter
      )
    );
  end if;
end
$$;


create function api.surveys(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  return app.ok(jsonb_build_object(
    'items', (
      select coalesce(jsonb_agg(app.survey_summary(s) order by lower(s.title), s.id), '[]'::jsonb)
      from app.surveys s where s.workspace_id = ws
    ),
    'total', (select count(*) from app.surveys s where s.workspace_id = ws),
    'draftTotal', (
      select count(*) from app.surveys s where s.workspace_id = ws and s.draft is not null
    )
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'surveys');
end
$$;

comment on function api.surveys(uuid) is
  'Every questionnaire of the workspace, by title.';


create function api.survey(ws uuid, survey_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  return app.ok(app.survey_detail(app.survey_in(ws, survey_id)));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'survey');
end
$$;

comment on function api.survey(uuid, uuid) is
  'One questionnaire with the document it shows: its draft, or its latest version.';


create function api.create_survey(ws uuid, body text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_body jsonb;
  v_plan app.plans;
  v_title text;
  v_description text;
  v_mode text;
  v_draft jsonb;
  v_survey app.surveys;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_body := app.json_object(body, 6000, array['title', 'description', 'displayMode']);
  v_title := app.text_of(v_body, 'title', 500, true);
  v_description := app.trim(v_body ->> 'description');
  if v_body ? 'description' and jsonb_typeof(v_body -> 'description') not in ('string', 'null') then
    perform app.invalid('description', 'Must be text or null.');
  end if;
  if char_length(v_description) > 2000 then
    perform app.invalid('description', 'Must be at most 2000 characters.');
  end if;
  v_mode := coalesce(v_body ->> 'displayMode', 'SEQUENTIAL');
  if v_mode not in ('SEQUENTIAL', 'ALL_AT_ONCE') then
    perform app.invalid('displayMode', 'Must be SEQUENTIAL or ALL_AT_ONCE.');
  end if;

  perform app.lock_usage(ws);
  v_plan := app.plan_of(ws);
  perform app.limit_reached(
    'surveys', (select count(*) from app.surveys s where s.workspace_id = ws), v_plan.max_surveys
  );
  perform app.survey_title_free(ws, v_title, null);
  v_draft := jsonb_build_object(
    'title', v_title, 'description', nullif(v_description, ''),
    'displayMode', v_mode, 'sections', '[]'::jsonb
  );
  perform app.charge(ws, app.cost('survey') + octet_length(v_draft::text), 'grow');
  insert into app.surveys as s (
    workspace_id, title, draft, created_by, updated_by, created_at, updated_at
  ) values (ws, v_title, v_draft, v_actor.id, v_actor.id, app.now_ms(), app.now_ms())
  returning s.* into v_survey;
  perform app.audit(
    ws, v_actor.id, 'SURVEY_CREATED', 'SURVEY', v_survey.id, v_title, null, 'grow'
  );
  return app.ok(app.survey_detail(v_survey));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'create_survey');
end
$$;

comment on function api.create_survey(uuid, text) is
  'A new questionnaire with an empty draft.';


create function api.save_survey_draft(ws uuid, survey_id uuid, body text, edit_counter int)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_plan app.plans;
  v_body jsonb;
  v_survey app.surveys;
  v_checked jsonb;
  v_draft jsonb;
  v_delta bigint;
  v_started boolean;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_plan := app.plan_of(ws);
  v_body := app.json_object(
    body, v_plan.survey_text_bytes, array['title', 'description', 'displayMode', 'sections']
  );
  perform app.lock_usage(ws);
  v_survey := app.survey_in(ws, survey_id, true);
  perform app.survey_changed(v_survey, edit_counter);
  if v_survey.status = 'ARCHIVED' then
    perform app.refuse(
      'SURVEY_TRANSITION_NOT_ALLOWED', 'An archived questionnaire cannot be edited.',
      jsonb_build_object('status', v_survey.status, 'hasDraft', v_survey.draft is not null)
    );
  end if;

  v_checked := app.check_definition(
    v_body, app.survey_identifiers(app.survey_document(v_survey)), true, v_plan.max_questions
  );
  if jsonb_array_length(v_checked -> 'faults') > 0 then
    perform app.refuse(
      'VALIDATION_FAILED', 'The draft breaks a rule.',
      jsonb_build_object('fields', v_checked -> 'faults')
    );
  end if;
  v_draft := v_checked -> 'definition';
  if octet_length(v_draft::text) > v_plan.survey_text_bytes then
    perform app.refuse(
      'PAYLOAD_TOO_LARGE', 'The draft is larger than a questionnaire may be.',
      jsonb_build_object('maxBytes', v_plan.survey_text_bytes)
    );
  end if;
  perform app.survey_title_free(ws, v_draft ->> 'title', v_survey.id);

  v_started := v_survey.draft is null;
  v_delta := octet_length(v_draft::text) - coalesce(octet_length(v_survey.draft::text), 0);
  if v_delta > 0 then
    perform app.charge(ws, v_delta, 'grow');
  elsif v_delta < 0 then
    perform app.credit(ws, -v_delta);
  end if;
  update app.surveys s
  set draft = v_draft, title = v_draft ->> 'title', edit_counter = s.edit_counter + 1,
      updated_at = greatest(app.now_ms(), s.updated_at + interval '1 millisecond'),
      updated_by = v_actor.id
  where s.id = v_survey.id
  returning s.* into v_survey;
  if v_started then
    perform app.audit(
      ws, v_actor.id, 'SURVEY_DRAFT_STARTED', 'SURVEY', v_survey.id, v_survey.title, null, 'grow'
    );
  end if;
  return app.ok(app.survey_detail(v_survey));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'save_survey_draft');
end
$$;

comment on function api.save_survey_draft(uuid, uuid, text, integer) is
  'Replaces the draft, if the edit counter is still the one the caller read. The document is checked against the engine''s rules again; new items are given their identifiers here.';


create function api.publish_survey(ws uuid, survey_id uuid, canonical_text text, edit_counter int)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_plan app.plans;
  v_survey app.surveys;
  v_latest app.survey_versions;
  v_version app.survey_versions;
  v_checked jsonb;
  v_reasons jsonb := '[]'::jsonb;
  v_canonical text;
  v_draft_bytes bigint;
  v_charge bigint;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_plan := app.plan_of(ws);
  if canonical_text is null then
    perform app.invalid('canonicalText', 'Send the canonical text.');
  end if;
  if octet_length(canonical_text) > v_plan.survey_text_bytes then
    perform app.refuse(
      'PAYLOAD_TOO_LARGE', 'The questionnaire is larger than a version may be.',
      jsonb_build_object('maxBytes', v_plan.survey_text_bytes)
    );
  end if;
  perform app.lock_usage(ws);
  v_survey := app.survey_in(ws, survey_id, true);
  perform app.survey_changed(v_survey, edit_counter);
  if v_survey.draft is null then
    perform app.refuse(
      'SURVEY_NO_DRAFT', 'There is no draft to publish.',
      jsonb_build_object('status', v_survey.status)
    );
  end if;

  -- The stored draft is what is published, whatever was checked when it was
  -- saved: the rules are asked of it once more.
  v_checked := app.check_definition(v_survey.draft, null, false, v_plan.max_questions);
  if jsonb_array_length(v_checked -> 'faults') > 0 then
    v_reasons := v_reasons || '"ITEM_NOT_VALID"'::jsonb;
  end if;
  if (v_checked ->> 'sectionCount')::int = 0 then
    v_reasons := v_reasons || '"NO_SECTION"'::jsonb;
  end if;
  if jsonb_array_length(v_checked -> 'emptySectionIds') > 0 then
    v_reasons := v_reasons || '"SECTION_WITHOUT_QUESTION"'::jsonb;
  end if;
  if jsonb_array_length(v_reasons) > 0 then
    perform app.refuse(
      'SURVEY_NOT_COMPLETE', 'The draft is not complete.',
      jsonb_build_object(
        'reasons', v_reasons,
        'emptySectionIds', v_checked -> 'emptySectionIds',
        'fields', v_checked -> 'faults'
      )
    );
  end if;

  -- The text sent must be the canonical form of the stored draft, byte for
  -- byte. The checksum is then taken over exactly the bytes received.
  v_canonical := app.canonical_survey(v_checked -> 'definition');
  if v_canonical <> canonical_text then
    perform app.invalid('canonicalText', 'This is not the canonical text of the stored draft.');
  end if;
  v_latest := app.latest_version(v_survey);
  if v_latest.id is not null and v_latest.canonical_text = canonical_text then
    perform app.refuse(
      'SURVEY_DRAFT_UNCHANGED', 'The draft is the same as the latest version.',
      jsonb_build_object('versionNumber', v_latest.version_number)
    );
  end if;
  perform app.limit_reached(
    'versionsPerSurvey', coalesce(v_latest.version_number, 0), v_plan.max_versions_per_survey
  );

  v_draft_bytes := octet_length(v_survey.draft::text);
  v_charge := app.cost('survey_version') + octet_length(canonical_text);
  if v_charge > v_draft_bytes then
    perform app.charge(ws, v_charge - v_draft_bytes, 'grow');
  else
    perform app.credit(ws, v_draft_bytes - v_charge);
  end if;
  insert into app.survey_versions as v (
    workspace_id, survey_id, version_number, canonical_text, checksum,
    question_count, text_question_count, published_at, published_by
  ) values (
    ws, v_survey.id, coalesce(v_latest.version_number, 0) + 1, canonical_text,
    encode(sha256(convert_to(canonical_text, 'UTF8')), 'hex'),
    (v_checked ->> 'questionCount')::int, (v_checked ->> 'textQuestionCount')::int,
    app.now_ms(), v_actor.id
  )
  returning v.* into v_version;
  update app.surveys s
  set status = 'PUBLISHED', draft = null, edit_counter = s.edit_counter + 1,
      updated_at = greatest(app.now_ms(), s.updated_at + interval '1 millisecond'),
      updated_by = v_actor.id
  where s.id = v_survey.id
  returning s.* into v_survey;
  perform app.audit(
    ws, v_actor.id, 'SURVEY_PUBLISHED', 'SURVEY', v_survey.id, v_survey.title,
    jsonb_build_object(
      'versionId', v_version.id, 'versionNumber', v_version.version_number,
      'checksum', v_version.checksum
    ),
    'grow'
  );
  return app.ok(jsonb_build_object(
    'survey', app.survey_summary(v_survey),
    'version', jsonb_build_object(
      'id', v_version.id,
      'versionNumber', v_version.version_number,
      'checksum', v_version.checksum,
      'publishedAt', app.iso(v_version.published_at),
      'questionCount', v_version.question_count
    )
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'publish_survey');
end
$$;

comment on function api.publish_survey(uuid, uuid, text, integer) is
  'Freezes the stored draft as the next version. Takes the engine''s canonical text, requires it to be the canonical form of the stored draft, hashes exactly those bytes, and returns the checksum for the browser to compare with its own.';


create function api.survey_versions_on_offer(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  return app.ok(jsonb_build_object('items', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', v.id,
      'title', v.canonical_text::jsonb ->> 'title',
      'versionNumber', v.version_number,
      'publishedAt', app.iso(v.published_at)
    ) order by lower(s.title), s.id), '[]'::jsonb)
    from app.surveys s
    cross join lateral app.latest_version(s) v
    where s.workspace_id = ws and s.status = 'PUBLISHED'
      and v.id is not null and v.withdrawn_at is null
  )));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'survey_versions_on_offer');
end
$$;

comment on function api.survey_versions_on_offer(uuid) is
  'The versions a new run may be bound to: the latest of each published questionnaire, unless withdrawn.';


create function api.survey_version(ws uuid, version_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_version app.survey_versions;
  v_survey app.surveys;
  v_admin boolean;
begin
  v_actor := app.actor(ws, 'STAFF');
  v_admin := app.role_rank(v_actor.role) >= app.role_rank('HR_ADMIN');
  select v.* into v_version from app.survey_versions v
  where v.workspace_id = ws and v.id = version_id;
  -- A reviewer reads the version of a run they review in, once it has left
  -- draft. To anyone else below an administrator it does not exist.
  if v_version.id is null or not (
    v_admin or exists (
      select 1
      from app.assignments a
      join app.cycles c on c.workspace_id = a.workspace_id and c.id = a.cycle_id
      where a.workspace_id = ws and a.rater_id = v_actor.id
        and c.survey_version_id = v_version.id and c.status <> 'DRAFT'
    )
  ) then
    perform app.refuse('NOT_FOUND', 'There is no such version.');
  end if;
  if not v_admin then
    return app.ok(jsonb_build_object(
      'id', v_version.id,
      'versionNumber', v_version.version_number,
      'checksum', v_version.checksum,
      'canonicalText', v_version.canonical_text
    ));
  end if;
  v_survey := app.survey_in(ws, v_version.survey_id);
  return app.ok(jsonb_build_object(
    'id', v_version.id,
    'surveyId', v_version.survey_id,
    'versionNumber', v_version.version_number,
    'checksum', v_version.checksum,
    'canonicalText', v_version.canonical_text,
    'publishedBy', app.person_ref_of(ws, v_version.published_by),
    'publishedAt', app.iso(v_version.published_at),
    'offer', jsonb_build_object(
      'isOnOffer', v_survey.status = 'PUBLISHED' and v_version.withdrawn_at is null
        and v_version.id = (app.latest_version(v_survey)).id,
      'isSurveyArchived', v_survey.status = 'ARCHIVED',
      'isWithdrawn', v_version.withdrawn_at is not null
    ),
    'withdrawnBy', app.person_ref_of(ws, v_version.withdrawn_by),
    'withdrawnAt', app.iso(v_version.withdrawn_at),
    'surveyEditCounter', v_survey.edit_counter
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'survey_version');
end
$$;

comment on function api.survey_version(uuid, uuid) is
  'One frozen version: the stored canonical text and its checksum, for the browser to parse and to check. Read by administrators, and by a reviewer of a run bound to it.';


insert into app.function_kinds (name, kind, max_body_bytes) values
  ('surveys', 'read', 8000),
  ('survey', 'read', 8000),
  ('create_survey', 'write', 8000),
  ('save_survey_draft', 'write', 150000),
  ('publish_survey', 'write', 150000),
  ('survey_versions_on_offer', 'read', 8000),
  ('survey_version', 'read', 8000);

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function
  api.surveys(uuid),
  api.survey(uuid, uuid),
  api.create_survey(uuid, text),
  api.save_survey_draft(uuid, uuid, text, integer),
  api.publish_survey(uuid, uuid, text, integer),
  api.survey_versions_on_offer(uuid),
  api.survey_version(uuid, uuid)
from public, anon, authenticated;

grant execute on function
  api.surveys(uuid),
  api.survey(uuid, uuid),
  api.create_survey(uuid, text),
  api.save_survey_draft(uuid, uuid, text, integer),
  api.publish_survey(uuid, uuid, text, integer),
  api.survey_versions_on_offer(uuid),
  api.survey_version(uuid, uuid)
to authenticated;
