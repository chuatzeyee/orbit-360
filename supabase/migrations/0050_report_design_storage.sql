-- Report designs: where they are stored.
--
-- A definition is now kept as the text the browser sent, byte for byte, with
-- the SHA-256 of those bytes beside it. It is no longer a jsonb column: jsonb
-- would reorder its keys and rewrite its numbers, and the checksum the engine
-- takes over its canonical form would then name a text the database does not
-- hold. SQL parses the text where it needs to look inside (to bound it and to
-- lift out the minimum); the report read never does.
--
-- Two schema versions are known: 1, the old template definition, never
-- rewritten, and 2, a design ({schemaVersion, data, theme, motion, pages}).
--
-- A template gains a draft (the text and an edit counter), a scope (one
-- questionnaire, or general) and a state. The templates seeded by migration
-- have no workspace: they are read-only and are changed only by copying.
--
-- Migrations 0050 to 0054 belong together and are applied together.

-- ─── Limits ────────────────────────────────────────────────────────────────

-- A design may be 200 kB (the engine's DESIGN_LIMITS.designBytes).
alter table app.plans alter column report_template_bytes set default 204800;
update app.plans set report_template_bytes = 204800 where report_template_bytes = 60000;

-- A JSON text inside a JSON string grows by its escapes, so the body of a call
-- that carries a design is allowed more than the design itself.
alter table app.function_kinds drop constraint function_kinds_max_body_bytes_check;
alter table app.function_kinds
  add constraint function_kinds_max_body_bytes_check check (max_body_bytes between 2 and 280000);

insert into app.error_status (code, status) values ('REPORT_TEMPLATE_STALE', 409);

-- ─── Versions ──────────────────────────────────────────────────────────────

alter table app.report_template_versions disable trigger report_template_versions_guard;

alter table app.report_template_versions
  add column definition_text text,
  add column content_checksum text,
  add column checked_survey_version_id uuid null;

-- What is already stored keeps its content. The seeded standard version is
-- given the engine's own canonical text by the generated seed (0053).
update app.report_template_versions
set definition_text = definition::text,
    content_checksum = encode(sha256(convert_to(definition::text, 'UTF8')), 'hex');

alter table app.report_template_versions
  drop constraint report_template_versions_check,
  drop constraint report_template_versions_definition_check,
  drop column definition;

alter table app.report_template_versions
  alter column definition_text set not null,
  alter column content_checksum set not null,
  add constraint report_template_versions_text_bytes
    check (octet_length(definition_text) <= 204800),
  add constraint report_template_versions_checksum
    check (content_checksum = encode(sha256(convert_to(definition_text, 'UTF8')), 'hex')),
  add constraint report_template_versions_schema_known
    check (schema_version in (1, 2)),
  -- The text is a JSON document of the schema version the row says.
  add constraint report_template_versions_text_schema
    check ((definition_text::jsonb ->> 'schemaVersion') = schema_version::text),
  add constraint report_template_versions_checked_fkey
    foreign key (workspace_id, checked_survey_version_id)
    references app.survey_versions (workspace_id, id);

alter table app.report_template_versions enable trigger report_template_versions_guard;

comment on table app.report_template_versions is
  'One definition of a template, frozen. definition_text is the text as it was sent and content_checksum the SHA-256 of its bytes; min_responses is the definition''s own minimum, lifted out for SQL; shows_every_comment can only be true.';

-- A version is frozen: no update, and no delete but the one that follows the
-- deletion of its workspace. A seeded version has no workspace and so is
-- never deleted.
create or replace function app.report_template_versions_guard() returns trigger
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
  if tg_op = 'DELETE' and old.workspace_id is not null
    and not exists (select 1 from app.workspaces w where w.id = old.workspace_id)
  then
    return old;
  end if;
  raise exception 'A template version is frozen (% on app.report_template_versions).', tg_op
    using errcode = 'ORBRT';
end
$$;

-- ─── Templates ─────────────────────────────────────────────────────────────

alter table app.report_templates
  add column survey_id uuid null,
  add column state text not null default 'NEVER_PUBLISHED'
    check (state in ('NEVER_PUBLISHED', 'PUBLISHED', 'ARCHIVED')),
  add column draft_text text null check (octet_length(draft_text) <= 204800),
  add column draft_schema_version int null check (draft_schema_version in (1, 2)),
  add column draft_edit_counter int not null default 0 check (draft_edit_counter >= 0),
  add column updated_at timestamptz,
  add column updated_by uuid null;

update app.report_templates t
set updated_at = t.created_at,
    updated_by = t.created_by,
    state = case
      when exists (select 1 from app.report_template_versions v where v.template_id = t.id)
      then 'PUBLISHED' else 'NEVER_PUBLISHED' end;

alter table app.report_templates
  alter column updated_at set not null,
  alter column updated_at set default now(),
  -- Only one template is the standard one, and it is the platform's.
  drop constraint report_templates_check,
  add constraint report_templates_standard_is_seeded
    check (not is_standard or workspace_id is null),
  add constraint report_templates_survey_fkey
    foreign key (workspace_id, survey_id) references app.surveys (workspace_id, id),
  add constraint report_templates_updated_by_fkey
    foreign key (workspace_id, updated_by) references app.people (workspace_id, id),
  -- A draft is a text with the schema version it was written under.
  add constraint report_templates_draft_whole
    check ((draft_text is null) = (draft_schema_version is null)),
  -- A seeded template has no draft and no questionnaire.
  add constraint report_templates_seeded_fixed
    check (workspace_id is not null or (draft_text is null and survey_id is null)),
  -- A general template adapts to any questionnaire, which only a design can.
  add constraint report_templates_general_is_design
    check (survey_id is not null or draft_schema_version is distinct from 1),
  -- What was never published has a draft: there is nothing else of it.
  add constraint report_templates_never_published_has_draft
    check (state <> 'NEVER_PUBLISHED' or draft_text is not null);

create unique index report_templates_one_standard on app.report_templates (is_standard)
  where is_standard;
create index report_templates_survey_idx on app.report_templates (survey_id)
  where survey_id is not null;

comment on table app.report_templates is
  'A report template. With no workspace it is seeded by migration and read-only; otherwise it belongs to the workspace. survey_id is its scope (null: general). The draft is a text and an edit counter.';

-- ─── What a workspace's templates count as ─────────────────────────────────

-- The counted bytes of a workspace: a template version by the bytes of its
-- text, and a template's draft by the bytes of the draft.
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
  select v_total + coalesce(sum(
    app.cost('report_template') + coalesce(octet_length(t.draft_text), 0)
  ), 0) into v_total
  from app.report_templates t where t.workspace_id = ws;
  select v_total + coalesce(sum(
    app.cost('report_template_version') + octet_length(v.definition_text)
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

revoke all on all functions in schema app from public, anon, authenticated;
