-- The rules of an answer, against the frozen questionnaire version of the
-- run. The engine judges every change in the browser; the same judgement is
-- made here on every save and again at submission.

create function app.version_questions(canonical_text text) returns jsonb
language sql immutable
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(q.value ->> 'id', q.value), '{}'::jsonb)
  from jsonb_array_elements(canonical_text::jsonb -> 'sections') s,
       jsonb_array_elements(s.value -> 'questions') q
$$;

comment on function app.version_questions(text) is
  'The questions of a frozen version, by identifier.';

-- One change to one answer: store it, remove it, or refuse it with the
-- engine's reason. A change that is not of the declared shape is refused at
-- once as a whole.
create function app.judge_answer(
  question jsonb, change jsonb, path text,
  out outcome text, out reason text,
  out numeric_value int, out text_value text, out selected_option_ids text
)
language plpgsql immutable
set search_path = ''
as $$
declare
  v_number jsonb := nullif(change -> 'numericValue', 'null'::jsonb);
  v_text jsonb := nullif(change -> 'textValue', 'null'::jsonb);
  v_options jsonb := nullif(change -> 'selectedOptionIds', 'null'::jsonb);
  v_value numeric;
  v_scale jsonb;
begin
  if v_number is not null and jsonb_typeof(v_number) <> 'number' then
    perform app.invalid(path || '.numericValue', 'Must be a number or null.');
  end if;
  if v_text is not null and jsonb_typeof(v_text) <> 'string' then
    perform app.invalid(path || '.textValue', 'Must be text or null.');
  end if;
  if v_options is not null and (
    jsonb_typeof(v_options) <> 'array'
    or jsonb_array_length(v_options) > 20
    or exists (select 1 from jsonb_array_elements(v_options) o where jsonb_typeof(o.value) <> 'string')
  ) then
    perform app.invalid(path || '.selectedOptionIds', 'Must be a list of at most 20 identifiers, or null.');
  end if;

  outcome := 'REFUSE';
  if question is null then
    reason := 'QUESTION_NOT_IN_SURVEY';
    return;
  end if;
  if num_nonnulls(v_number, v_text, v_options) > 1 then
    reason := 'ANSWER_OF_WRONG_KIND';
    return;
  end if;
  -- Nothing sent, a comment of white space only, or no option chosen: the
  -- answer is taken away.
  if num_nonnulls(v_number, v_text, v_options) = 0
    or (v_text is not null and app.trim(v_text #>> '{}') = '')
    or (v_options is not null and jsonb_array_length(v_options) = 0)
  then
    outcome := 'REMOVE';
    return;
  end if;

  case question ->> 'type'
    when 'RATING' then
      if v_number is null then
        reason := 'ANSWER_OF_WRONG_KIND';
        return;
      end if;
      v_value := (v_number #>> '{}')::numeric;
      v_scale := question -> 'scale';
      if v_value <> trunc(v_value)
        or v_value < (v_scale ->> 'min')::int or v_value > (v_scale ->> 'max')::int
        or (v_value::int - (v_scale ->> 'min')::int) % (v_scale ->> 'step')::int <> 0
      then
        reason := 'RATING_NOT_ON_SCALE';
        return;
      end if;
      numeric_value := v_value::int;
    when 'MCQ' then
      if v_options is null then
        reason := 'ANSWER_OF_WRONG_KIND';
        return;
      end if;
      if exists (
        select 1 from jsonb_array_elements(v_options) o
        where not exists (
          select 1 from jsonb_array_elements(question -> 'options') q
          where q.value -> 'id' = o.value
        )
      ) then
        reason := 'OPTION_NOT_IN_QUESTION';
        return;
      end if;
      if (select count(distinct o.value) from jsonb_array_elements(v_options) o)
        <> jsonb_array_length(v_options)
      then
        reason := 'OPTION_REPEATED';
        return;
      end if;
      if jsonb_array_length(v_options) > 1 and not (question ->> 'allowsMultiple')::boolean then
        reason := 'TOO_MANY_OPTIONS';
        return;
      end if;
      selected_option_ids := v_options::text;
    else
      if v_text is null then
        reason := 'ANSWER_OF_WRONG_KIND';
        return;
      end if;
      if char_length(v_text #>> '{}') > 5000 then
        reason := 'COMMENT_TOO_LONG';
        return;
      end if;
      text_value := v_text #>> '{}';
  end case;
  outcome := 'STORE';
end
$$;

comment on function app.judge_answer(jsonb, jsonb, text) is
  'The engine''s judgement of one change to one answer, against its question of the frozen version.';

-- A stored answer as the change that would store it again.
create function app.answer_json(r app.responses) returns jsonb
language sql immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'questionId', r.question_id,
    'numericValue', r.numeric_value,
    'textValue', r.text_value,
    'selectedOptionIds', r.selected_option_ids::jsonb
  )
$$;

-- Every change of a save, judged. Returns the refusals, an empty list when
-- every change can be applied.
create function app.check_answers(questions jsonb, changes jsonb) returns jsonb
language plpgsql immutable
set search_path = ''
as $$
declare
  v_change jsonb;
  v_at int := -1;
  v_refused jsonb := '[]'::jsonb;
  v_judged record;
begin
  for v_change in select value from jsonb_array_elements(changes) loop
    v_at := v_at + 1;
    perform app.doc_keys(
      v_change, 'answers.' || v_at, array['questionId'],
      array['numericValue', 'textValue', 'selectedOptionIds']
    );
    if jsonb_typeof(v_change -> 'questionId') <> 'string'
      or char_length(v_change ->> 'questionId') > 64
    then
      perform app.invalid('answers.' || v_at || '.questionId', 'Must be an identifier.');
    end if;
    select j.* into v_judged
    from app.judge_answer(questions -> (v_change ->> 'questionId'), v_change, 'answers.' || v_at) j;
    if v_judged.outcome = 'REFUSE' then
      v_refused := v_refused || jsonb_build_object(
        'questionId', v_change -> 'questionId', 'reason', v_judged.reason
      );
    end if;
  end loop;
  return v_refused;
end
$$;

comment on function app.check_answers(jsonb, jsonb) is
  'Each answer of a save against the frozen version: the list of those refused, with the engine''s reason for each.';

revoke all on all functions in schema app from public, anon, authenticated;
