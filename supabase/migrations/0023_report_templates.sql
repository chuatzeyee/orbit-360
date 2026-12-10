-- Report templates. A template is a name and its versions; a version holds
-- one definition, stored as a versioned document: the document says which
-- schema it was written under (schemaVersion), and the block kinds a schema
-- knows are rows of a table, so that a later schema with new kinds of block is
-- an insert and not a change of structure.
--
-- The standard template belongs to the platform (no workspace) and is
-- read-only. A workspace may keep templates of its own. Every version, seeded
-- or a workspace's, must show every released comment: results are computed in
-- SQL without the two comment filters a template could ask for, so a template
-- that asks for one is not stored (the column check holds that even if the
-- function is wrong).

create table app.report_template_schemas (
  schema_version int primary key check (schema_version >= 1),
  block_kinds text[] not null,
  top_keys text[] not null
);
alter table app.report_template_schemas enable row level security;

comment on table app.report_template_schemas is
  'What each schema version of a report template definition knows: its top-level keys and its kinds of block. A new schema version is a new row.';

insert into app.report_template_schemas (schema_version, block_kinds, top_keys) values (
  1,
  array[
    'HEAD', 'SUMMARY', 'WITHHELD_NOTICE', 'HIGHLIGHTS', 'WHO_RESPONDED', 'ANONYMITY_ACCOUNT',
    'OVERALL', 'BY_COMPETENCY', 'BY_RATER_GROUP', 'SPREAD', 'STRENGTHS_AND_AREAS',
    'SELF_AND_OTHERS', 'QUESTION_BY_QUESTION', 'COMMENTS', 'TEXT', 'BAND_LEGEND'
  ],
  array[
    'schemaVersion', 'blocks', 'parts', 'scoring', 'display', 'gap', 'minimums',
    'bandSets', 'bandSchemes', 'maps', 'labels', 'shortLabels'
  ]
);

create table app.report_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid null references app.workspaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200 and app.one_line(name)),
  description text null check (description is null or char_length(description) <= 2000),
  is_standard boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid null,
  unique (workspace_id, id),
  foreign key (workspace_id, created_by) references app.people (workspace_id, id),
  check (is_standard = (workspace_id is null))
);
alter table app.report_templates enable row level security;
create unique index report_templates_name_idx
  on app.report_templates (workspace_id, lower(name)) where workspace_id is not null;

comment on table app.report_templates is
  'A report template. With no workspace it is the platform''s standard one, seeded by migration and read-only; otherwise it belongs to the workspace.';

create table app.report_template_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid null references app.workspaces (id) on delete cascade,
  template_id uuid not null references app.report_templates (id) on delete cascade,
  version_number int not null check (version_number >= 1),
  schema_version int not null references app.report_template_schemas (schema_version),
  definition jsonb not null check (octet_length(definition::text) <= 60000),
  min_responses int null check (min_responses is null or min_responses between 3 and 20),
  shows_every_comment boolean not null check (shows_every_comment),
  published_at timestamptz not null default now(),
  published_by uuid null,
  unique (workspace_id, id),
  unique (template_id, version_number),
  foreign key (workspace_id, published_by) references app.people (workspace_id, id),
  check (jsonb_typeof(definition -> 'schemaVersion') = 'number'
    and (definition ->> 'schemaVersion')::numeric = schema_version)
);
alter table app.report_template_versions enable row level security;

comment on table app.report_template_versions is
  'One definition of a template, frozen. The document carries its schema version; min_responses is the template''s own minimum, lifted out for SQL; shows_every_comment can only be true.';

create function app.report_template_versions_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    -- A version belongs to the workspace of its template, or to none with it.
    if not exists (
      select 1 from app.report_templates t
      where t.id = new.template_id and t.workspace_id is not distinct from new.workspace_id
    ) then
      raise exception 'A version belongs with its template.' using errcode = 'ORBRT';
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' and (
    not exists (select 1 from app.report_templates t where t.id = old.template_id)
    or (old.workspace_id is not null
      and not exists (select 1 from app.workspaces w where w.id = old.workspace_id))
  ) then
    return old;
  end if;
  raise exception 'A template version is frozen (% on app.report_template_versions).', tg_op
    using errcode = 'ORBRT';
end
$$;

create trigger report_template_versions_guard
  before insert or update or delete on app.report_template_versions
  for each row execute function app.report_template_versions_guard();

-- The structure and the size of a definition. The engine holds the full
-- schema and checks it in the browser, before a save and again whenever a
-- stored definition is read. SQL checks what it must not take on trust: that
-- the document is of a schema version it knows, that every block is of a kind
-- that version knows, the bounds on every list, the minimums, and that the
-- definition leaves no released comment out.
create function app.check_template(definition jsonb) returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  v_schema app.report_template_schemas;
  v_block jsonb;
  v_at int := -1;
  v_key text;
  v_heads int := 0;
  v_all_comments boolean := false;
  v_minimum jsonb;
  v_figures int;
begin
  if jsonb_typeof(definition) is distinct from 'object' then
    perform app.invalid('', 'Must be a JSON object.');
  end if;
  if jsonb_typeof(definition -> 'schemaVersion') is distinct from 'number' then
    perform app.invalid('schemaVersion', 'Must be the number of a schema version.');
  end if;
  select s.* into v_schema from app.report_template_schemas s
  where s.schema_version = (definition ->> 'schemaVersion')::numeric;
  if not found then
    perform app.invalid('schemaVersion', 'This schema version is not known here.');
  end if;
  perform app.doc_keys(definition, '', v_schema.top_keys);

  perform app.doc_list(definition -> 'blocks', 'blocks', 30);
  for v_block in select value from jsonb_array_elements(definition -> 'blocks') loop
    v_at := v_at + 1;
    if jsonb_typeof(v_block) is distinct from 'object'
      or jsonb_typeof(v_block -> 'kind') is distinct from 'string'
    then
      perform app.invalid('blocks.' || v_at || '.kind', 'A block must say which kind it is.');
    end if;
    if not (v_block ->> 'kind' = any (v_schema.block_kinds)) then
      perform app.invalid(
        'blocks.' || v_at || '.kind',
        '"' || left(v_block ->> 'kind', 40) || '" is not a kind of block of this schema version.'
      );
    end if;
    if v_block ->> 'kind' = 'HEAD' then
      v_heads := v_heads + 1;
    elsif v_block ->> 'kind' = 'COMMENTS'
      and v_block -> 'questionIds' = 'null'::jsonb and v_block -> 'groups' = 'null'::jsonb
    then
      v_all_comments := true;
    end if;
  end loop;
  if v_heads <> 1 then
    perform app.invalid('blocks', 'A template has exactly one head.');
  end if;

  perform app.doc_list(definition -> 'parts', 'parts', 12);
  perform app.doc_list(definition -> 'bandSets', 'bandSets', 8);
  perform app.doc_list(definition -> 'bandSchemes', 'bandSchemes', 3);
  perform app.doc_list(definition -> 'shortLabels', 'shortLabels', 200);
  if definition -> 'maps' <> 'null'::jsonb then
    perform app.doc_list(definition -> 'maps', 'maps', 10);
  end if;
  foreach v_key in array array['scoring', 'display', 'gap', 'minimums'] loop
    if jsonb_typeof(definition -> v_key) is distinct from 'object' then
      perform app.invalid(v_key, 'Must be an object.');
    end if;
  end loop;
  if jsonb_typeof(definition -> 'labels') not in ('object', 'null') then
    perform app.invalid('labels', 'Must be an object or null.');
  end if;

  perform app.doc_keys(definition -> 'minimums', 'minimums', array['figures', 'comments']);
  foreach v_key in array array['figures', 'comments'] loop
    v_minimum := definition -> 'minimums' -> v_key;
    if v_minimum <> 'null'::jsonb
      and app.doc_int(v_minimum, 'minimums.' || v_key) not between 3 and 20
    then
      perform app.invalid('minimums.' || v_key, 'Must be a whole number from 3 to 20, or null.');
    end if;
  end loop;
  v_figures := nullif(definition -> 'minimums' ->> 'figures', '')::int;

  -- Every released comment must be shown: no minimum of its own for
  -- comments, and a comments block that leaves no question or group out.
  if definition -> 'minimums' -> 'comments' <> 'null'::jsonb then
    perform app.refuse(
      'REPORT_TEMPLATE_DOES_NOT_FIT',
      'A template cannot yet set a minimum of its own for comments.',
      jsonb_build_object('path', 'minimums.comments')
    );
  end if;
  if not v_all_comments then
    perform app.refuse(
      'REPORT_TEMPLATE_DOES_NOT_FIT',
      'A template must show every comment: one comments block with no question or group left out.',
      jsonb_build_object('path', 'blocks')
    );
  end if;
  return jsonb_build_object('schemaVersion', v_schema.schema_version, 'minResponses', v_figures);
end
$$;

comment on function app.check_template(jsonb) is
  'A report template definition against the schema version it names: kinds of block, bounds, minimums, and that it shows every released comment. Returns what SQL lifts out of it.';

create function app.template_in(ws uuid, template_id uuid) returns app.report_templates
language plpgsql
set search_path = ''
as $$
declare
  v_template app.report_templates;
begin
  select t.* into v_template from app.report_templates t
  where t.id = template_in.template_id and (t.workspace_id is null or t.workspace_id = ws);
  if v_template.id is null then
    perform app.refuse('NOT_FOUND', 'There is no such report template.');
  end if;
  return v_template;
end
$$;

comment on function app.template_in(uuid, uuid) is
  'A template by identifier: the platform''s standard one, or one of the workspace given.';

create function app.template_version_json(v app.report_template_versions, with_definition boolean)
returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', v.id,
    'templateId', v.template_id,
    'versionNumber', v.version_number,
    'schemaVersion', v.schema_version,
    'minResponses', v.min_responses,
    'publishedAt', app.iso(v.published_at)
  ) || case when with_definition
    then jsonb_build_object('definition', v.definition) else '{}'::jsonb end
$$;

create function app.template_json(t app.report_templates, with_versions boolean) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', t.id,
    'name', t.name,
    'description', t.description,
    'isStandard', t.is_standard,
    'isReadOnly', t.is_standard,
    'createdAt', app.iso(t.created_at),
    'versionCount', (select count(*) from app.report_template_versions v where v.template_id = t.id),
    'latestVersion', (
      select app.template_version_json(v, false) from app.report_template_versions v
      where v.template_id = t.id order by v.version_number desc limit 1
    )
  ) || case when with_versions then jsonb_build_object('versions', (
    select coalesce(
      jsonb_agg(app.template_version_json(v, false) order by v.version_number desc), '[]'::jsonb
    )
    from app.report_template_versions v where v.template_id = t.id
  )) else '{}'::jsonb end
$$;

-- Parses and checks the definition text of a save. Returns the document.
create function app.template_definition(definition text, max_bytes int) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_definition jsonb;
begin
  if definition is null then
    perform app.invalid('definition', 'Send a definition.');
  end if;
  if octet_length(definition) > max_bytes then
    perform app.refuse(
      'PAYLOAD_TOO_LARGE', 'The definition is larger than a template may be.',
      jsonb_build_object('maxBytes', max_bytes)
    );
  end if;
  begin
    v_definition := definition::jsonb;
  exception when others then
    perform app.invalid('definition', 'Must be a JSON object.');
  end;
  if octet_length(v_definition::text) > max_bytes then
    perform app.refuse(
      'PAYLOAD_TOO_LARGE', 'The definition is larger than a template may be.',
      jsonb_build_object('maxBytes', max_bytes)
    );
  end if;
  return v_definition;
end
$$;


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
      app.template_json(t, false) order by t.is_standard desc, lower(t.name), t.id
    ), '[]'::jsonb)
    from app.report_templates t
    where t.workspace_id is null or t.workspace_id = ws
  )));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'report_templates');
end
$$;

comment on function api.report_templates(uuid) is
  'The standard template and the workspace''s own, the standard one first.';


create function api.report_template(ws uuid, template_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  return app.ok(app.template_json(app.template_in(ws, template_id), true));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'report_template');
end
$$;

comment on function api.report_template(uuid, uuid) is
  'One template with the list of its versions.';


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
  return app.ok(app.template_version_json(v_version, true));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'report_template_version');
end
$$;

comment on function api.report_template_version(uuid, uuid, uuid) is
  'One version of a template with its definition, a versioned document.';


create function api.create_report_template(ws uuid, body text, definition text) returns jsonb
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
  v_definition jsonb;
  v_lifted jsonb;
  v_template app.report_templates;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_plan := app.plan_of(ws);
  v_body := app.json_object(body, 6000, array['name', 'description']);
  v_name := app.text_of(v_body, 'name', 200, true);
  if v_body ? 'description' and jsonb_typeof(v_body -> 'description') not in ('string', 'null') then
    perform app.invalid('description', 'Must be text or null.');
  end if;
  v_description := nullif(app.trim(v_body ->> 'description'), '');
  if char_length(v_description) > 2000 then
    perform app.invalid('description', 'Must be at most 2000 characters.');
  end if;
  v_definition := app.template_definition(definition, v_plan.report_template_bytes);
  v_lifted := app.check_template(v_definition);

  perform app.lock_usage(ws);
  perform app.limit_reached(
    'reportTemplates',
    (select count(*) from app.report_templates t where t.workspace_id = ws),
    v_plan.max_report_templates
  );
  if exists (
    select 1 from app.report_templates t
    where (t.workspace_id = ws or t.workspace_id is null) and lower(t.name) = lower(v_name)
  ) then
    perform app.refuse('CONFLICT', 'Another report template already has that name.');
  end if;
  perform app.charge(
    ws,
    app.cost('report_template') + app.cost('report_template_version')
      + octet_length(v_definition::text),
    'grow'
  );
  insert into app.report_templates as t (workspace_id, name, description, created_by, created_at)
  values (ws, v_name, v_description, v_actor.id, app.now_ms())
  returning t.* into v_template;
  insert into app.report_template_versions (
    workspace_id, template_id, version_number, schema_version, definition,
    min_responses, shows_every_comment, published_at, published_by
  ) values (
    ws, v_template.id, 1, (v_lifted ->> 'schemaVersion')::int, v_definition,
    (v_lifted ->> 'minResponses')::int, true, app.now_ms(), v_actor.id
  );
  perform app.audit(
    ws, v_actor.id, 'REPORT_TEMPLATE_CREATED', 'REPORT_TEMPLATE', v_template.id, v_name,
    jsonb_build_object('schemaVersion', v_lifted -> 'schemaVersion'), 'grow'
  );
  return app.ok(app.template_json(v_template, true));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'create_report_template');
end
$$;

comment on function api.create_report_template(uuid, text, text) is
  'A new template of the workspace with its first version. The definition is checked for structure and size and must show every released comment.';


create function api.publish_report_template(ws uuid, template_id uuid, definition text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_plan app.plans;
  v_template app.report_templates;
  v_definition jsonb;
  v_lifted jsonb;
  v_latest app.report_template_versions;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_plan := app.plan_of(ws);
  v_template := app.template_in(ws, template_id);
  if v_template.is_standard then
    perform app.refuse('REPORT_TEMPLATE_READ_ONLY', 'The standard template cannot be changed.');
  end if;
  v_definition := app.template_definition(definition, v_plan.report_template_bytes);
  v_lifted := app.check_template(v_definition);

  perform app.lock_usage(ws);
  select v.* into v_latest from app.report_template_versions v
  where v.template_id = v_template.id
  order by v.version_number desc limit 1
  for update;
  if v_latest.definition = v_definition then
    perform app.refuse('CONFLICT', 'The definition is the same as the latest version.');
  end if;
  perform app.limit_reached(
    'versionsPerTemplate', v_latest.version_number, v_plan.max_versions_per_template
  );
  perform app.charge(
    ws, app.cost('report_template_version') + octet_length(v_definition::text), 'grow'
  );
  insert into app.report_template_versions (
    workspace_id, template_id, version_number, schema_version, definition,
    min_responses, shows_every_comment, published_at, published_by
  ) values (
    ws, v_template.id, v_latest.version_number + 1, (v_lifted ->> 'schemaVersion')::int,
    v_definition, (v_lifted ->> 'minResponses')::int, true, app.now_ms(), v_actor.id
  );
  perform app.audit(
    ws, v_actor.id, 'REPORT_TEMPLATE_PUBLISHED', 'REPORT_TEMPLATE', v_template.id,
    v_template.name,
    jsonb_build_object(
      'versionNumber', v_latest.version_number + 1, 'schemaVersion', v_lifted -> 'schemaVersion'
    ),
    'grow'
  );
  return app.ok(app.template_json(v_template, true));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'publish_report_template');
end
$$;

comment on function api.publish_report_template(uuid, uuid, text) is
  'The next version of one of the workspace''s own templates. The standard template is read-only.';


insert into app.function_kinds (name, kind, max_body_bytes) values
  ('report_templates', 'read', 8000),
  ('report_template', 'read', 8000),
  ('report_template_version', 'read', 8000),
  ('create_report_template', 'write', 150000),
  ('publish_report_template', 'write', 150000);

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function
  api.report_templates(uuid),
  api.report_template(uuid, uuid),
  api.report_template_version(uuid, uuid, uuid),
  api.create_report_template(uuid, text, text),
  api.publish_report_template(uuid, uuid, text)
from public, anon, authenticated;

grant execute on function
  api.report_templates(uuid),
  api.report_template(uuid, uuid),
  api.report_template_version(uuid, uuid, uuid),
  api.create_report_template(uuid, text, text),
  api.publish_report_template(uuid, uuid, text)
to authenticated;
