-- Report designs: what SQL checks of one.
--
-- The rules of a design live in the engine, which checks a design in the
-- browser before it is saved and again whenever a stored one is read. SQL
-- holds the bounds only, and what it must not take on trust:
--
--   * the size, checked on the text before anything parses it;
--   * the nesting, at most 32 levels whatever the schema version;
--   * the schema version, 1 or 2;
--   * for a design: at most 40 pages and 300 blocks in all, every block of a
--     kind the schema version knows, every colour six lower-case hexadecimal
--     digits after a hash;
--   * the minimum it asks for, which can only raise a run's own;
--   * that it shows every released comment. Results are computed and read
--     without any filter a definition could ask for, so a definition that
--     leaves a comment out, or sets a minimum of its own for comments, cannot
--     be published: the database could not keep that promise.
--
-- A draft is held to the bounds; the comment rule is asked at publication.

insert into app.report_template_schemas (schema_version, block_kinds, top_keys) values (
  2,
  -- The contract's DESIGN_BLOCK_KINDS, less STATEMENT, which is never stored.
  array[
    'HEADING', 'RICH_TEXT', 'TABLE', 'FIGURE', 'BIG_NUMBER', 'SEPARATOR', 'SPACER', 'COMMENTS',
    'WHO_RESPONDED', 'ANONYMITY', 'PAGE_NUMBER', 'COPYRIGHT', 'FACTS', 'KEY', 'MARK'
  ],
  array['schemaVersion', 'data', 'theme', 'motion', 'pages']
);

create function app.design_colour(value jsonb, path text) returns void
language plpgsql immutable
set search_path = ''
as $$
begin
  if jsonb_typeof(value) is distinct from 'string' or (value #>> '{}') !~ '^#[0-9a-f]{6}$' then
    perform app.invalid(path, 'A colour is a hash and six hexadecimal digits in lower case.');
  end if;
end
$$;

comment on function app.design_colour(jsonb, text) is
  'Refuses a value that is not a colour as a design writes one.';

-- A page's own colours: the field of the page, and of its alternate.
create function app.design_field_colours(field jsonb, path text) returns void
language plpgsql immutable
set search_path = ''
as $$
declare
  v_key text;
begin
  if jsonb_typeof(field) is distinct from 'object' then
    return;
  end if;
  foreach v_key in array array['background', 'ink'] loop
    if field ? v_key or field ->> 'kind' = 'CUSTOM' then
      perform app.design_colour(field -> v_key, path || '.' || v_key);
    end if;
  end loop;
end
$$;

create function app.design_colours(design jsonb) returns void
language plpgsql immutable
set search_path = ''
as $$
declare
  v_custom jsonb := design #> '{theme,palette,custom}';
  v_set record;
  v_role record;
  v_page record;
  v_stray text;
begin
  if jsonb_typeof(design -> 'theme') is distinct from 'object' then
    perform app.invalid('theme', 'Must be an object.');
  end if;
  -- A palette of the design's own: every entry of every set is a colour.
  if jsonb_typeof(v_custom) = 'object' then
    for v_set in select key, value from jsonb_each(v_custom) loop
      if jsonb_typeof(v_set.value) = 'object' then
        for v_role in select key, value from jsonb_each(v_set.value) loop
          perform app.design_colour(
            v_role.value, 'theme.palette.custom.' || left(v_set.key, 20) || '.' || left(v_role.key, 20)
          );
        end loop;
      elsif jsonb_typeof(v_set.value) <> 'null' then
        perform app.invalid('theme.palette.custom.' || left(v_set.key, 20), 'Must be a set of colours or null.');
      end if;
    end loop;
  elsif jsonb_typeof(v_custom) is not null and jsonb_typeof(v_custom) <> 'null' then
    perform app.invalid('theme.palette.custom', 'Must be an object or null.');
  end if;
  -- And nothing else of the theme is written as a colour that is not one.
  select c #>> '{}' into v_stray
  from jsonb_path_query(design, 'strict $.theme.** ? (@.type() == "string")') c
  where (c #>> '{}') like '#%' and (c #>> '{}') !~ '^#[0-9a-f]{6}$'
  limit 1;
  if v_stray is not null then
    perform app.invalid('theme', 'A colour is a hash and six hexadecimal digits in lower case.');
  end if;
  for v_page in
    select p.value, p.ordinality - 1 as at
    from jsonb_array_elements(design -> 'pages') with ordinality p
  loop
    perform app.design_field_colours(v_page.value -> 'field', 'pages.' || v_page.at || '.field');
    perform app.design_field_colours(
      v_page.value #> '{repeat,alternate,field}', 'pages.' || v_page.at || '.repeat.alternate.field'
    );
  end loop;
end
$$;

comment on function app.design_colours(jsonb) is
  'Every colour of a design, in its theme and in the fields of its pages, is six lower-case hexadecimal digits after a hash.';

create function app.design_minimum(design jsonb) returns int
language plpgsql immutable
set search_path = ''
as $$
declare
  v_figures jsonb;
  v_minimum int;
begin
  if jsonb_typeof(design -> 'data') is distinct from 'object' then
    perform app.invalid('data', 'Must be an object.');
  end if;
  if jsonb_typeof(design #> '{data,minimums}') is distinct from 'object' then
    perform app.invalid('data.minimums', 'Must be an object.');
  end if;
  v_figures := design #> '{data,minimums,figures}';
  if v_figures is null then
    perform app.invalid('data.minimums.figures', 'This field is needed.');
  end if;
  if v_figures = 'null'::jsonb then
    return null;
  end if;
  v_minimum := app.doc_int(v_figures, 'data.minimums.figures');
  if v_minimum not between 3 and 20 then
    perform app.invalid('data.minimums.figures', 'Must be a whole number from 3 to 20, or null.');
  end if;
  return v_minimum;
end
$$;

comment on function app.design_minimum(jsonb) is
  'The minimum a design asks for (data.minimums.figures): none, or 3 to 20. It can raise the minimum of a run and never lower it.';

-- The engine's showsEveryComment (report-design/resolve/comments-shown.ts):
-- some comments block takes every question and every group.
create function app.design_shows_every_comment(design jsonb) returns boolean
language sql immutable
set search_path = ''
as $$
  select exists (
    select 1
    from jsonb_array_elements(design -> 'pages') p,
         jsonb_array_elements(p.value -> 'blocks') b
    where b.value ->> 'kind' = 'COMMENTS'
      and jsonb_typeof(b.value -> 'questions') = 'string'
      and b.value -> 'groups' = 'null'::jsonb
  )
$$;

comment on function app.design_shows_every_comment(jsonb) is
  'Whether a design shows every comment of every group, whatever the questionnaire. Held to the engine''s answer by tools/db/cases/designs.json.';

-- The bounds of a design's pages and blocks. Returns nothing: it refuses.
create function app.design_pages(design jsonb, block_kinds text[]) returns void
language plpgsql immutable
set search_path = ''
as $$
declare
  v_page record;
  v_block record;
  v_blocks int := 0;
begin
  perform app.doc_list(design -> 'pages', 'pages', 40);
  for v_page in
    select p.value, p.ordinality - 1 as at
    from jsonb_array_elements(design -> 'pages') with ordinality p
  loop
    if jsonb_typeof(v_page.value) is distinct from 'object' then
      perform app.invalid('pages.' || v_page.at, 'Must be an object.');
    end if;
    if jsonb_typeof(v_page.value -> 'blocks') is distinct from 'array' then
      perform app.invalid('pages.' || v_page.at || '.blocks', 'Must be a list.');
    end if;
    v_blocks := v_blocks + jsonb_array_length(v_page.value -> 'blocks');
    if v_blocks > 300 then
      perform app.invalid('pages', 'A design has at most 300 blocks in all.');
    end if;
    for v_block in
      select b.value, b.ordinality - 1 as at
      from jsonb_array_elements(v_page.value -> 'blocks') with ordinality b
    loop
      if jsonb_typeof(v_block.value) is distinct from 'object'
        or jsonb_typeof(v_block.value -> 'kind') is distinct from 'string'
        or not (v_block.value ->> 'kind' = any (block_kinds))
      then
        perform app.invalid(
          'pages.' || v_page.at || '.blocks.' || v_block.at || '.kind',
          'A block must be of a kind this schema version knows.'
        );
      end if;
    end loop;
  end loop;
end
$$;

comment on function app.design_pages(jsonb, text[]) is
  'At most 40 pages and 300 blocks in all, every block of a known kind.';

-- A definition as text against the bounds. `publishing` asks the comment rule
-- as well, and for a version 1 definition the whole of app.check_template.
-- Returns what SQL lifts out: {schemaVersion, minResponses, showsEveryComment}.
create function app.check_design(definition text, max_bytes int, publishing boolean)
returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  v_most int := least(coalesce(max_bytes, 204800), 204800);
  v_doc jsonb;
  v_version numeric;
  v_schema app.report_template_schemas;
  v_lifted jsonb;
  v_minimum int;
  v_shows boolean;
begin
  if definition is null then
    perform app.invalid('definition', 'Send a definition.');
  end if;
  -- The length first: nothing parses a text that is too long.
  if octet_length(definition) > v_most then
    perform app.refuse(
      'PAYLOAD_TOO_LARGE', 'The definition is larger than a template may be.',
      jsonb_build_object('maxBytes', v_most)
    );
  end if;
  begin
    v_doc := definition::jsonb;
  exception when others then
    perform app.invalid('definition', 'Must be a JSON object.');
  end;
  if jsonb_typeof(v_doc) is distinct from 'object' then
    perform app.invalid('definition', 'Must be a JSON object.');
  end if;
  -- A design is read by a walk in every reader's browser: one nested deeper
  -- than any design is written (the deepest the engine draws is 11 levels)
  -- is refused whatever its size.
  if jsonb_path_exists(v_doc, 'strict $.**{33 to last}') then
    perform app.invalid('definition', 'Nested too deeply: a definition has at most 32 levels.');
  end if;
  if jsonb_typeof(v_doc -> 'schemaVersion') is distinct from 'number' then
    perform app.invalid('schemaVersion', 'Must be the number of a schema version.');
  end if;
  v_version := (v_doc ->> 'schemaVersion')::numeric;
  if v_version not in (1, 2) or (v_doc ->> 'schemaVersion') not in ('1', '2') then
    perform app.invalid('schemaVersion', 'This schema version is not known here.');
  end if;

  if v_version = 1 then
    if not publishing then
      return jsonb_build_object('schemaVersion', 1, 'minResponses', null, 'showsEveryComment', null);
    end if;
    -- The two settings a version 1 definition gained after its schema row was
    -- written change no result; the rest is checked as it always was.
    if v_doc ? 'commentsSayingNothing' and jsonb_typeof(v_doc -> 'commentsSayingNothing') <> 'string' then
      perform app.invalid('commentsSayingNothing', 'Must be text.');
    end if;
    if v_doc ? 'copyrightLine'
      and jsonb_typeof(v_doc -> 'copyrightLine') not in ('string', 'null')
    then
      perform app.invalid('copyrightLine', 'Must be text or null.');
    end if;
    v_lifted := app.check_template(v_doc - 'commentsSayingNothing' - 'copyrightLine');
    return jsonb_build_object(
      'schemaVersion', 1, 'minResponses', v_lifted -> 'minResponses', 'showsEveryComment', true
    );
  end if;

  select s.* into v_schema from app.report_template_schemas s where s.schema_version = 2;
  perform app.doc_keys(v_doc, '', v_schema.top_keys);
  perform app.design_pages(v_doc, v_schema.block_kinds);
  perform app.design_colours(v_doc);
  v_minimum := app.design_minimum(v_doc);
  v_shows := app.design_shows_every_comment(v_doc);
  if publishing then
    if coalesce(v_doc #> '{data,minimums,comments}', 'null'::jsonb) <> 'null'::jsonb then
      perform app.refuse(
        'REPORT_TEMPLATE_DOES_NOT_FIT',
        'A template cannot yet set a minimum of its own for comments.',
        jsonb_build_object('path', 'data.minimums.comments')
      );
    end if;
    if not v_shows then
      perform app.refuse(
        'REPORT_TEMPLATE_DOES_NOT_FIT',
        'A template must show every comment: one comments block with no question or group left out.',
        jsonb_build_object('path', 'pages')
      );
    end if;
  end if;
  return jsonb_build_object(
    'schemaVersion', 2, 'minResponses', v_minimum, 'showsEveryComment', v_shows
  );
end
$$;

comment on function app.check_design(text, int, boolean) is
  'A definition as text against the bounds SQL holds: size before parsing, at most 32 levels of nesting, schema version 1 or 2, and for a design its pages, blocks, colours and minimum. At publication it must also show every released comment. Returns what SQL lifts out of it.';

revoke all on all functions in schema app from public, anon, authenticated;
