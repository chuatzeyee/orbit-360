-- The arithmetic of a released result, and the test of what an answer is, as
-- the engine has them (libs/engine, reporting/results: statistics.ts and
-- answers.ts). The shared cases of tools/db/cases hold these to the engine's
-- own figures, value for value.
--
-- Nothing is rounded here: rounding is for display. An average and a middle
-- value are double precision, computed by the one division the engine makes,
-- so that the figure the browser reads is the figure the engine would have
-- computed, to the last digit.
--
-- The functions called once for every answer or every cell are PL/pgSQL made
-- of plain expressions: a SQL function with a pinned search_path is never
-- inlined, and at a hundred thousand answers its start-up cost alone would
-- pass the eight seconds a call is given.

-- The questions of a frozen version in the version's own order, with what the
-- rule needs of each.
create function app.version_question_rows(canonical_text text)
returns table (
  question_id text, place bigint, kind text,
  lo int, hi int, step int, allows_multiple boolean, options jsonb
)
language sql immutable
set search_path = ''
as $$
  select q.value ->> 'id',
         row_number() over (order by s.ordinality, q.ordinality),
         q.value ->> 'type',
         (q.value -> 'scale' ->> 'min')::int,
         (q.value -> 'scale' ->> 'max')::int,
         (q.value -> 'scale' ->> 'step')::int,
         coalesce((q.value ->> 'allowsMultiple')::boolean, false),
         case when q.value ->> 'type' = 'MCQ'
           then jsonb_path_query_array(q.value -> 'options', '$[*].id') end
  from jsonb_array_elements(canonical_text::jsonb -> 'sections') with ordinality s,
       jsonb_array_elements(s.value -> 'questions') with ordinality q
$$;

comment on function app.version_question_rows(text) is
  'The questions of a frozen version, in order, with the scale or the options of each.';

-- Whether a comment says anything: it holds a character that is not white
-- space. The class is the one JavaScript's \s names, written out, so that the
-- answer does not depend on the database's locale.
create function app.says_something(comment text) returns boolean
language plpgsql immutable
set search_path = ''
as $$
begin
  return comment is not null and comment ~ (
    '[^ \t\n\r\f\v\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]'
  );
end
$$;

comment on function app.says_something(text) is
  'Whether a stored comment is an answer: not null and not white space alone.';

-- The options a stored choice names, where the stored text is an answer to
-- the question: a JSON list of text, one or more, none twice, each on offer,
-- and one only unless the question allows several. Null for anything else:
-- the whole row is then not an answer, never a part of it. `options` is the
-- list of the question's option identifiers.
create function app.choice_of(stored text, options jsonb, allows_multiple boolean)
returns jsonb
language plpgsql immutable
set search_path = ''
as $$
declare
  v_list jsonb;
  v_n int;
begin
  if stored is null or options is null or not pg_input_is_valid(stored, 'jsonb') then
    return null;
  end if;
  v_list := stored::jsonb;
  if jsonb_typeof(v_list) <> 'array' then
    return null;
  end if;
  v_n := jsonb_array_length(v_list);
  -- Contained in the options: every entry is the text of an option on offer.
  if v_n = 0 or (v_n > 1 and not coalesce(allows_multiple, false)) or not v_list <@ options then
    return null;
  end if;
  for i in 0 .. v_n - 2 loop
    for j in i + 1 .. v_n - 1 loop
      if v_list -> i = v_list -> j then
        return null;
      end if;
    end loop;
  end loop;
  return v_list;
end
$$;

comment on function app.choice_of(text, jsonb, boolean) is
  'The options of a stored choice where it is an answer to its question, or null.';

-- The four figures of a released rating cell. The list is never empty: a cell
-- nobody answered has no figure to ask for, so "no answer" cannot come out as
-- nought. Strict: no list, no row.
create function app.rating_figures(
  ratings int[], lo int, hi int, step int,
  out mean double precision, out median double precision, out mode int,
  out rating_counts jsonb
)
language plpgsql immutable strict
set search_path = ''
as $$
declare
  v_sorted int[];
  v_n int := cardinality(ratings);
  v_sum bigint := 0;
  v_value int;
  v_run int := 0;
  v_best int := 0;
  v_previous int;
  v_counts text := '';
begin
  if v_n = 0 then
    raise exception 'app.rating_figures: a list of ratings is never empty';
  end if;
  if step < 1 then
    raise exception 'app.rating_figures: a rating scale has a step of 1 or more';
  end if;
  -- The list is put in order, unless it came in order already.
  v_sorted := ratings;
  for i in 2 .. v_n loop
    if ratings[i] < ratings[i - 1] then
      select array_agg(r order by r) into v_sorted from unnest(ratings) r;
      exit;
    end if;
  end loop;

  -- The most common value, the smallest winning a tie: the list is in order,
  -- and only a strictly longer run takes the place of an earlier one.
  foreach v_value in array v_sorted loop
    v_sum := v_sum + v_value;
    if v_previous is not distinct from v_value then
      v_run := v_run + 1;
    else
      v_run := 1;
      v_previous := v_value;
    end if;
    if v_run > v_best then
      v_best := v_run;
      mode := v_value;
    end if;
  end loop;

  -- The sum divided by the number, unrounded.
  mean := v_sum::double precision / v_n::double precision;
  -- The middle value, or the average of the two middle ones.
  if v_n % 2 = 1 then
    median := v_sorted[(v_n + 1) / 2]::double precision;
  else
    median := (v_sorted[v_n / 2] + v_sorted[v_n / 2 + 1])::double precision / 2;
  end if;

  -- How many gave each value of the scale, nought included, lowest first.
  v_value := lo;
  while v_value <= hi loop
    v_counts := v_counts || case when v_counts = '' then '' else ',' end
      || '{"value":' || v_value || ',"count":'
      || cardinality(array_positions(ratings, v_value)) || '}';
    v_value := v_value + step;
  end loop;
  rating_counts := ('[' || v_counts || ']')::jsonb;
end
$$;

comment on function app.rating_figures(int[], int, int, int) is
  'The average, the middle value, the most common value and the counts over the scale of a list of ratings that is not empty, as the engine computes them.';

-- How many chose each option on offer, nought included, in the question's
-- order. `chosen` is a list of lists: one list of options for each reviewer.
create function app.option_counts(chosen jsonb, options jsonb) returns jsonb
language plpgsql immutable
set search_path = ''
as $$
declare
  v_counts jsonb := '[]'::jsonb;
  v_count int;
begin
  for o in 0 .. jsonb_array_length(options) - 1 loop
    v_count := 0;
    for c in 0 .. coalesce(jsonb_array_length(chosen), 0) - 1 loop
      if chosen -> c @> (options -> o) then
        v_count := v_count + 1;
      end if;
    end loop;
    v_counts := v_counts || jsonb_build_object('optionId', options -> o, 'count', v_count);
  end loop;
  return v_counts;
end
$$;

comment on function app.option_counts(jsonb, jsonb) is
  'The count of each option of a choice question among the reviewers who answered it.';

-- The bytes of one answer, as a plain expression: it is added up over every
-- answer of a run when the run closes.
create or replace function app.answer_bytes(r app.responses) returns int
language plpgsql immutable
set search_path = ''
as $$
begin
  return octet_length(coalesce(r.text_value, r.selected_option_ids, ''));
end
$$;

revoke all on all functions in schema app from public, anon, authenticated;
