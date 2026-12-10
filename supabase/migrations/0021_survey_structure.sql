-- The structure and the limits of a questionnaire, checked again in SQL. The
-- browser runs the engine's rules first; these are the same rules, because a
-- function can be called directly and the server must not trust what it is
-- sent. Two outcomes: a document that is not of the declared shape is refused
-- at once (VALIDATION_FAILED, one field); a document of the right shape that
-- breaks a rule gets every broken rule listed, as the engine lists them.

-- White space taken off both ends, as the browser's trim takes it off: the
-- class is the one JavaScript's \s names, written out, so that the answer
-- does not depend on the database's locale. app.says_something (the results)
-- judges a comment by the same class: what this leaves empty is never stored,
-- and what is stored is never judged empty.
create function app.trim(value text) returns text
language sql immutable
set search_path = ''
as $$
  select regexp_replace(
    value,
    '^[ \t\n\r\f\v\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+'
    || '|[ \t\n\r\f\v\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+$',
    '', 'g'
  )
$$;

create function app.is_id(value jsonb) returns boolean
language sql immutable
set search_path = ''
as $$
  select jsonb_typeof(value) = 'string'
     and (value #>> '{}') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
$$;

comment on function app.is_id(jsonb) is
  'Whether a value of a document is an identifier in the contract''s pattern.';

create function app.doc_keys(obj jsonb, path text, required text[], optional text[] default '{}')
returns void
language plpgsql immutable
set search_path = ''
as $$
declare
  v_key text;
begin
  if jsonb_typeof(obj) is distinct from 'object' then
    perform app.invalid(path, 'Must be an object.');
  end if;
  for v_key in select jsonb_object_keys(obj) loop
    if not (v_key = any (required) or v_key = any (optional)) then
      perform app.invalid(
        case when path = '' then left(v_key, 60) else path || '.' || left(v_key, 60) end,
        'There is no such field.'
      );
    end if;
  end loop;
  foreach v_key in array required loop
    if not obj ? v_key then
      perform app.invalid(
        case when path = '' then v_key else path || '.' || v_key end, 'This field is needed.'
      );
    end if;
  end loop;
end
$$;

comment on function app.doc_keys(jsonb, text, text[], text[]) is
  'Strict at every depth: an object with every key it must have and none it may not.';

create function app.doc_text(value jsonb, path text, nullable boolean) returns text
language plpgsql immutable
set search_path = ''
as $$
declare
  v_text text;
begin
  if jsonb_typeof(value) = 'null' and nullable then
    return null;
  end if;
  if jsonb_typeof(value) is distinct from 'string' then
    perform app.invalid(path, case when nullable then 'Must be text or null.' else 'Must be text.' end);
  end if;
  v_text := app.trim(value #>> '{}');
  if nullable and v_text = '' then
    return null;
  end if;
  return v_text;
end
$$;

create function app.doc_int(value jsonb, path text) returns int
language plpgsql immutable
set search_path = ''
as $$
declare
  v_number numeric;
begin
  if jsonb_typeof(value) is distinct from 'number' then
    perform app.invalid(path, 'Must be a whole number.');
  end if;
  v_number := (value #>> '{}')::numeric;
  if v_number <> trunc(v_number) or abs(v_number) > 1000000 then
    perform app.invalid(path, 'Must be a whole number.');
  end if;
  return v_number::int;
end
$$;

create function app.doc_bool(value jsonb, path text) returns boolean
language plpgsql immutable
set search_path = ''
as $$
begin
  if jsonb_typeof(value) is distinct from 'boolean' then
    perform app.invalid(path, 'Must be true or false.');
  end if;
  return (value #>> '{}')::boolean;
end
$$;

create function app.doc_list(value jsonb, path text, most int) returns jsonb
language plpgsql immutable
set search_path = ''
as $$
begin
  if jsonb_typeof(value) is distinct from 'array' then
    perform app.invalid(path, 'Must be a list.');
  end if;
  if jsonb_array_length(value) > most then
    perform app.invalid(path, 'Must hold at most ' || most || ' items.');
  end if;
  return value;
end
$$;

create function app.fault(faults jsonb, path text, message text) returns jsonb
language sql immutable
set search_path = ''
as $$
  select faults || jsonb_build_object('path', path, 'message', message)
$$;

create function app.fault_needed(faults jsonb, path text, value text, most int, what text)
returns jsonb
language sql immutable
set search_path = ''
as $$
  select case
    when value = '' then app.fault(faults, path, what || ' is needed.')
    when char_length(value) > most
      then app.fault(faults, path, 'Must be at most ' || most || ' characters.')
    else faults
  end
$$;

create function app.fault_at_most(faults jsonb, path text, value text, most int) returns jsonb
language sql immutable
set search_path = ''
as $$
  select case
    when value is not null and char_length(value) > most
      then app.fault(faults, path, 'Must be at most ' || most || ' characters.')
    else faults
  end
$$;

-- The identifiers a stored document already holds: what a save may name.
create function app.survey_identifiers(doc jsonb) returns jsonb
language sql immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'sections', coalesce((
      select jsonb_agg(s.value -> 'id')
      from jsonb_array_elements(doc -> 'sections') s
    ), '[]'::jsonb),
    'questions', coalesce((
      select jsonb_agg(q.value -> 'id')
      from jsonb_array_elements(doc -> 'sections') s,
           jsonb_array_elements(s.value -> 'questions') q
    ), '[]'::jsonb),
    'options', coalesce((
      select jsonb_object_agg(o.value ->> 'id', q.value -> 'id')
      from jsonb_array_elements(doc -> 'sections') s,
           jsonb_array_elements(s.value -> 'questions') q,
           jsonb_array_elements(q.value -> 'options') o
      where q.value ->> 'type' = 'MCQ'
    ), '{}'::jsonb)
  )
$$;

-- One identifier of a document being saved. In a draft it may be left out
-- (a new item, given an identifier here); one that is given must name an item
-- of the stored draft and must not be used twice. In a frozen document it is
-- needed.
create function app.survey_item_id(
  item jsonb, path text, assign boolean, kind text,
  known jsonb, owner jsonb,
  inout seen text[], inout faults jsonb, out id text
)
language plpgsql
set search_path = ''
as $$
begin
  if not item ? 'id' and assign then
    id := gen_random_uuid()::text;
    return;
  end if;
  if not app.is_id(item -> 'id') then
    perform app.invalid(path || '.id', 'Must be an identifier.');
  end if;
  id := item ->> 'id';
  if id = any (seen) then
    faults := app.fault(faults, path || '.id', 'This identifier is used more than once.');
  elsif assign and (
    known is null
    or (kind = 'option' and (known -> 'options' -> id) is distinct from owner)
    or (kind <> 'option' and not (known -> (kind || 's')) @> to_jsonb(id))
  ) then
    faults := app.fault(
      faults, path || '.id',
      'This identifier names no ' || kind || ' of the stored draft. Leave it out for a new ' || kind || '.'
    );
  end if;
  seen := array_append(seen, id);
end
$$;

create function app.check_definition(
  body jsonb, known jsonb, assign boolean, max_questions int
) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_faults jsonb := '[]'::jsonb;
  v_seen text[] := '{}';
  v_categories text[] := '{}';
  v_sections jsonb := '[]'::jsonb;
  v_questions jsonb;
  v_options jsonb;
  v_empty jsonb := '[]'::jsonb;
  v_section jsonb;
  v_question jsonb;
  v_option jsonb;
  v_scale jsonb;
  v_out jsonb;
  v_s int := -1;
  v_q int;
  v_o int;
  v_at text;
  v_qat text;
  v_id text;
  v_qid text;
  v_oid text;
  v_type text;
  v_title text;
  v_text text;
  v_self text;
  v_category text;
  v_kept text;
  v_texts text[];
  v_min int;
  v_max int;
  v_step int;
  v_stars boolean;
  v_min_ok boolean;
  v_max_ok boolean;
  v_count int := 0;
  v_text_count int := 0;
  v_mode text;
  v_description text;
begin
  perform app.doc_keys(body, '', array['title', 'description', 'displayMode', 'sections']);
  v_title := app.doc_text(body -> 'title', 'title', false);
  v_description := app.doc_text(body -> 'description', 'description', true);
  v_mode := body ->> 'displayMode';
  if jsonb_typeof(body -> 'displayMode') is distinct from 'string'
    or v_mode not in ('SEQUENTIAL', 'ALL_AT_ONCE')
  then
    perform app.invalid('displayMode', 'Must be SEQUENTIAL or ALL_AT_ONCE.');
  end if;
  v_faults := app.fault_needed(v_faults, 'title', v_title, 500, 'A title');
  v_faults := app.fault_at_most(v_faults, 'description', v_description, 2000);
  perform app.doc_list(body -> 'sections', 'sections', 200);
  if jsonb_array_length(body -> 'sections') > 20 then
    v_faults := app.fault(v_faults, 'sections', 'A survey has at most 20 sections.');
  end if;

  for v_section in select value from jsonb_array_elements(body -> 'sections') loop
    v_s := v_s + 1;
    v_at := 'sections.' || v_s;
    perform app.doc_keys(
      v_section, v_at, array['name', 'description', 'questions'],
      array['id']
    );
    select r.seen, r.faults, r.id into v_seen, v_faults, v_id
    from app.survey_item_id(v_section, v_at, assign, 'section', known, null, v_seen, v_faults) r;
    v_text := app.doc_text(v_section -> 'name', v_at || '.name', false);
    v_self := app.doc_text(v_section -> 'description', v_at || '.description', true);
    v_faults := app.fault_needed(v_faults, v_at || '.name', v_text, 500, 'A section name');
    v_faults := app.fault_at_most(v_faults, v_at || '.description', v_self, 2000);
    perform app.doc_list(v_section -> 'questions', v_at || '.questions', 500);
    if jsonb_array_length(v_section -> 'questions') = 0 then
      v_empty := v_empty || to_jsonb(v_id);
    end if;
    v_out := jsonb_build_object('id', v_id, 'name', v_text, 'description', v_self);

    v_questions := '[]'::jsonb;
    v_q := -1;
    for v_question in select value from jsonb_array_elements(v_section -> 'questions') loop
      v_q := v_q + 1;
      v_count := v_count + 1;
      v_qat := v_at || '.questions.' || v_q;
      if jsonb_typeof(v_question) is distinct from 'object' then
        perform app.invalid(v_qat, 'Must be an object.');
      end if;
      v_type := v_question ->> 'type';
      if jsonb_typeof(v_question -> 'type') is distinct from 'string'
        or v_type not in ('RATING', 'TEXT', 'MCQ')
      then
        perform app.invalid(v_qat || '.type', 'Must be RATING, TEXT or MCQ.');
      end if;
      perform app.doc_keys(
        v_question, v_qat,
        array['type', 'title', 'text', 'selfText', 'category', 'isRequired'] || case v_type
          when 'RATING' then array['scale', 'ratingDisplay']
          when 'MCQ' then array['allowsMultiple', 'options']
          else '{}'::text[]
        end,
        array['id']
      );
      select r.seen, r.faults, r.id into v_seen, v_faults, v_qid
      from app.survey_item_id(v_question, v_qat, assign, 'question', known, null, v_seen, v_faults) r;
      v_title := app.doc_text(v_question -> 'title', v_qat || '.title', false);
      v_text := app.doc_text(v_question -> 'text', v_qat || '.text', false);
      v_self := app.doc_text(v_question -> 'selfText', v_qat || '.selfText', true);
      v_category := app.doc_text(v_question -> 'category', v_qat || '.category', false);
      v_faults := app.fault_needed(v_faults, v_qat || '.title', v_title, 500, 'A question title');
      v_faults := app.fault_needed(v_faults, v_qat || '.text', v_text, 2000, 'The question text');
      v_faults := app.fault_at_most(v_faults, v_qat || '.selfText', v_self, 2000);
      v_faults := app.fault_needed(v_faults, v_qat || '.category', v_category, 100, 'A category');
      -- One spelling per category: the first one met stands for the rest.
      select c into v_kept from unnest(v_categories) with ordinality as k(c, n)
      where lower(c) = lower(v_category) order by n limit 1;
      if v_kept is null then
        v_categories := array_append(v_categories, v_category);
      else
        v_category := v_kept;
      end if;
      v_out := jsonb_build_object(
        'id', v_qid, 'type', v_type, 'title', v_title, 'text', v_text,
        'selfText', v_self, 'category', v_category,
        'isRequired', app.doc_bool(v_question -> 'isRequired', v_qat || '.isRequired')
      );

      if v_type = 'TEXT' then
        v_text_count := v_text_count + 1;
      elsif v_type = 'RATING' then
        v_scale := v_question -> 'scale';
        perform app.doc_keys(
          v_scale, v_qat || '.scale', array['min', 'max', 'step', 'minLabel', 'maxLabel']
        );
        v_min := app.doc_int(v_scale -> 'min', v_qat || '.scale.min');
        v_max := app.doc_int(v_scale -> 'max', v_qat || '.scale.max');
        v_step := app.doc_int(v_scale -> 'step', v_qat || '.scale.step');
        v_text := app.doc_text(v_scale -> 'minLabel', v_qat || '.scale.minLabel', true);
        v_self := app.doc_text(v_scale -> 'maxLabel', v_qat || '.scale.maxLabel', true);
        if jsonb_typeof(v_question -> 'ratingDisplay') is distinct from 'string'
          or v_question ->> 'ratingDisplay' not in ('STARS', 'NUMERIC', 'SLIDER')
        then
          perform app.invalid(v_qat || '.ratingDisplay', 'Must be STARS, NUMERIC or SLIDER.');
        end if;
        v_stars := v_question ->> 'ratingDisplay' = 'STARS';
        v_min_ok := v_min between 0 and 9;
        v_max_ok := v_max > v_min and v_max <= 10;
        if not v_min_ok then
          v_faults := app.fault(
            v_faults, v_qat || '.scale.min', 'The lowest value must be a whole number from 0 to 9.'
          );
        elsif v_stars and v_min <> 1 then
          v_faults := app.fault(v_faults, v_qat || '.scale.min', 'With stars the lowest value must be 1.');
        end if;
        if not v_max_ok then
          v_faults := app.fault(
            v_faults, v_qat || '.scale.max',
            'The highest value must be a whole number above the lowest and no greater than 10.'
          );
        end if;
        if v_step < 1 or (v_min_ok and v_max_ok and (v_max - v_min) % v_step <> 0) then
          v_faults := app.fault(
            v_faults, v_qat || '.scale.step',
            'The step must be a whole number of at least 1 that divides the range exactly.'
          );
        elsif v_stars and v_step <> 1 then
          v_faults := app.fault(v_faults, v_qat || '.scale.step', 'With stars the step must be 1.');
        end if;
        v_faults := app.fault_at_most(v_faults, v_qat || '.scale.minLabel', v_text, 100);
        v_faults := app.fault_at_most(v_faults, v_qat || '.scale.maxLabel', v_self, 100);
        v_out := v_out || jsonb_build_object(
          'scale', jsonb_build_object(
            'min', v_min, 'max', v_max, 'step', v_step, 'minLabel', v_text, 'maxLabel', v_self
          ),
          'ratingDisplay', v_question ->> 'ratingDisplay'
        );
      else
        perform app.doc_list(v_question -> 'options', v_qat || '.options', 50);
        if jsonb_array_length(v_question -> 'options') not between 2 and 10 then
          v_faults := app.fault(
            v_faults, v_qat || '.options', 'A multiple-choice question has between 2 and 10 options.'
          );
        end if;
        v_options := '[]'::jsonb;
        v_texts := '{}';
        v_o := -1;
        for v_option in select value from jsonb_array_elements(v_question -> 'options') loop
          v_o := v_o + 1;
          perform app.doc_keys(v_option, v_qat || '.options.' || v_o, array['text'], array['id']);
          select r.seen, r.faults, r.id into v_seen, v_faults, v_oid
          from app.survey_item_id(
            v_option, v_qat || '.options.' || v_o, assign, 'option', known,
            to_jsonb(v_qid), v_seen, v_faults
          ) r;
          v_text := app.doc_text(v_option -> 'text', v_qat || '.options.' || v_o || '.text', false);
          v_faults := app.fault_needed(
            v_faults, v_qat || '.options.' || v_o || '.text', v_text, 200, 'The text of an option'
          );
          if v_text <> '' and lower(v_text) = any (v_texts) then
            v_faults := app.fault(
              v_faults, v_qat || '.options.' || v_o || '.text',
              'Each option of a question must have a different text.'
            );
          end if;
          v_texts := array_append(v_texts, lower(v_text));
          v_options := v_options || jsonb_build_object('id', v_oid, 'text', v_text);
        end loop;
        v_out := v_out || jsonb_build_object(
          'allowsMultiple', app.doc_bool(v_question -> 'allowsMultiple', v_qat || '.allowsMultiple'),
          'options', v_options
        );
      end if;
      v_questions := v_questions || v_out;
    end loop;
    v_sections := v_sections || jsonb_build_object(
      'id', v_id,
      'name', app.doc_text(v_section -> 'name', v_at || '.name', false),
      'description', app.doc_text(v_section -> 'description', v_at || '.description', true),
      'questions', v_questions
    );
  end loop;

  if v_count > max_questions then
    v_faults := app.fault(
      v_faults, 'sections',
      'A survey has at most ' || max_questions || ' questions across all its sections.'
    );
  end if;
  return jsonb_build_object(
    'definition', jsonb_build_object(
      'title', app.doc_text(body -> 'title', 'title', false),
      'description', v_description,
      'displayMode', v_mode,
      'sections', v_sections
    ),
    'faults', v_faults,
    'emptySectionIds', v_empty,
    'sectionCount', v_s + 1,
    'questionCount', v_count,
    'textQuestionCount', v_text_count
  );
end
$$;

comment on function app.check_definition(jsonb, jsonb, boolean, int) is
  'A questionnaire document against the declared shape and the engine''s rules. Returns it normalised (trimmed, one spelling per category, every identifier present) with every broken rule and its counts; a document not of the shape is refused at once.';

-- The canonical form, written out in SQL exactly as the engine writes it:
-- every key named in the order of the contract''s type, no white space, text
-- escaped as JSON requires and no further. Publishing compares this with the
-- text the browser sent, so a stored version is canonical by construction.
create function app.canonical_question(q jsonb) returns text
language sql immutable
set search_path = ''
as $$
  select '{"id":' || (q -> 'id')::text
    || ',"type":' || (q -> 'type')::text
    || ',"title":' || (q -> 'title')::text
    || ',"text":' || (q -> 'text')::text
    || ',"selfText":' || (q -> 'selfText')::text
    || ',"category":' || (q -> 'category')::text
    || ',"isRequired":' || (q -> 'isRequired')::text
    || case q ->> 'type'
      when 'RATING' then
        ',"scale":{"min":' || (q -> 'scale' -> 'min')::text
        || ',"max":' || (q -> 'scale' -> 'max')::text
        || ',"step":' || (q -> 'scale' -> 'step')::text
        || ',"minLabel":' || (q -> 'scale' -> 'minLabel')::text
        || ',"maxLabel":' || (q -> 'scale' -> 'maxLabel')::text
        || '},"ratingDisplay":' || (q -> 'ratingDisplay')::text
      when 'MCQ' then
        ',"allowsMultiple":' || (q -> 'allowsMultiple')::text
        || ',"options":[' || coalesce((
          select string_agg(
            '{"id":' || (o.value -> 'id')::text || ',"text":' || (o.value -> 'text')::text || '}',
            ',' order by o.n
          )
          from jsonb_array_elements(q -> 'options') with ordinality as o(value, n)
        ), '') || ']'
      else ''
    end
    || '}'
$$;

create function app.canonical_survey(d jsonb) returns text
language sql immutable
set search_path = ''
as $$
  select '{"title":' || (d -> 'title')::text
    || ',"description":' || (d -> 'description')::text
    || ',"displayMode":' || (d -> 'displayMode')::text
    || ',"sections":[' || coalesce((
      select string_agg(
        '{"id":' || (s.value -> 'id')::text
        || ',"name":' || (s.value -> 'name')::text
        || ',"description":' || (s.value -> 'description')::text
        || ',"questions":[' || coalesce((
          select string_agg(app.canonical_question(q.value), ',' order by q.n)
          from jsonb_array_elements(s.value -> 'questions') with ordinality as q(value, n)
        ), '') || ']}',
        ',' order by s.n
      )
      from jsonb_array_elements(d -> 'sections') with ordinality as s(value, n)
    ), '') || ']}'
$$;

comment on function app.canonical_survey(jsonb) is
  'The canonical text of a normalised questionnaire document, as the engine''s canonicalOf writes it.';

revoke all on all functions in schema app from public, anon, authenticated;
