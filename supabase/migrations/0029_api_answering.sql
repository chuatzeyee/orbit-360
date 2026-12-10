-- Answering. A review belongs to the Google account that first opens it: the
-- assignment records that account's subject, and from then on only that
-- subject reads, saves or submits, whatever becomes of the person's
-- membership. Saving is an autosave against a counter; submitting happens
-- once. Neither is ever refused for the workspace's budget: the run's
-- reservation has paid for them.

-- Sealing: when an account and a person part, every assignment of the person
-- that nobody has opened, in a run that has left draft, is bound to the
-- departing subject. A later holder of the person never receives it.
create or replace function app.seal_person(person_id uuid, google_sub text) returns void
language plpgsql
set search_path = ''
as $$
begin
  if seal_person.google_sub is null then
    return;
  end if;
  update app.assignments a
  set answerer_sub = seal_person.google_sub
  from app.cycles c
  where c.id = a.cycle_id
    and a.rater_id = seal_person.person_id
    and a.answerer_sub is null
    and c.status <> 'DRAFT';
end
$$;

comment on function app.seal_person(uuid, text) is
  'Seals a person''s unopened assignments, in every run that has left draft, to the departing Google subject.';

-- Binding: the counterpart of sealing, for reports. When an account accepts
-- a person, the reports about that person in runs that have left draft, and
-- the reports that person may read as the manager recorded at close, become
-- this account's where no account holds them yet. Where one does, nothing
-- changes: a later holder of the person never receives an earlier holder's
-- report.
create or replace function app.bind_person(person_id uuid, google_sub text) returns void
language plpgsql
set search_path = ''
as $$
begin
  if bind_person.google_sub is null then
    return;
  end if;
  update app.cycle_ratees r
  set ratee_sub = bind_person.google_sub
  from app.cycles c
  where c.id = r.cycle_id
    and r.person_id = bind_person.person_id
    and r.ratee_sub is null
    and c.status <> 'DRAFT';
  update app.cycle_ratees r
  set manager_sub = bind_person.google_sub
  from app.cycles c
  where c.id = r.cycle_id
    and r.manager_at_close = bind_person.person_id
    and r.manager_sub is null
    and c.status in ('CLOSED', 'ARCHIVED');
end
$$;

comment on function app.bind_person(uuid, text) is
  'Binds a person''s reports that no account holds yet, in runs that have left draft, to the Google subject that accepts the person.';

-- What goes with an account: now also its answers saved but not submitted.
-- Submitted answers stay; they are feedback given to someone else.
create or replace function app.forget_account(account uuid, google_sub text) returns void
language plpgsql
set search_path = ''
as $$
begin
  delete from app.responses r
  using app.assignments a
  where a.id = r.assignment_id
    and a.answerer_sub = forget_account.google_sub
    and a.status <> 'SUBMITTED';
  update app.assignments a set text_bytes = 0
  where a.answerer_sub = forget_account.google_sub and a.status <> 'SUBMITTED'
    and a.text_bytes <> 0;
  delete from app.declined_invitations d where d.google_sub = forget_account.google_sub;
  delete from app.rate_minutes m where m.user_id = account;
  delete from app.rate_days r where r.user_id = account;
end
$$;

comment on function app.forget_account(uuid, text) is
  'What goes with an account besides its memberships: answers saved but never submitted, declined invitations and its counters.';

-- The caller's own assignment, opened. The run's row is locked first (shared),
-- then the assignment's: the order every function keeps.
create function app.open_assignment(actor app.people, assignment_id uuid, for_write boolean)
returns app.assignments
language plpgsql
set search_path = ''
as $$
declare
  a app.assignments;
  c app.cycles;
begin
  select x.* into a from app.assignments x
  where x.workspace_id = actor.workspace_id and x.id = open_assignment.assignment_id
    and x.rater_id = actor.id;
  if a.id is not null then
    select y.* into c from app.cycles y where y.id = a.cycle_id for share;
    select x.* into a from app.assignments x where x.id = a.id for update;
  end if;
  -- Unknown, another reviewer's, another workspace's, or of a run that has
  -- not started: the same answer.
  if a.id is null or c.id is null or c.status = 'DRAFT' then
    perform app.refuse('NOT_FOUND', 'There is no such assignment.');
  end if;
  if a.answerer_sub is null and c.status = 'ACTIVE' then
    -- The first opening: from here the review is this account's.
    perform app.writable();
    update app.assignments x
    set answerer_sub = actor.google_sub, opened_at = app.now_ms()
    where x.id = a.id
    returning x.* into a;
  end if;
  if a.answerer_sub is not null and a.answerer_sub is distinct from actor.google_sub then
    perform app.refuse(
      'ASSIGNMENT_HELD',
      'This review belongs to another Google account, the one that held this person when the run started or that opened the review first.'
    );
  end if;
  if for_write then
    if c.status <> 'ACTIVE' then
      perform app.refuse('ASSIGNMENT_CYCLE_CLOSED', 'The run has closed.');
    end if;
    if a.status = 'SUBMITTED' then
      perform app.refuse('ASSIGNMENT_ALREADY_SUBMITTED', 'This review has been submitted.');
    end if;
  end if;
  return a;
end
$$;

comment on function app.open_assignment(app.people, uuid, boolean) is
  'The caller''s assignment, by the caller''s person and the caller''s Google subject. Binds it to the subject at the first opening; refuses another subject with ASSIGNMENT_HELD.';

create function app.cycle_ref(c app.cycles) returns jsonb
language sql immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'status', c.status,
    'startDate', c.start_date, 'endDate', c.end_date
  )
$$;


create function api.my_assignments(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'STAFF');
  return app.ok(jsonb_build_object('items', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id,
      'cycle', app.cycle_ref(c),
      'ratee', app.person_ref_of(ws, a.ratee_id),
      'raterGroupType', a.rater_group_type,
      'status', a.status,
      'submittedAt', app.iso(a.submitted_at),
      'heldByAnotherAccount', h.held,
      -- Nothing that came from the answers of a review held elsewhere.
      'answeredCount', case when h.held then null else (
        select count(*) from app.responses r where r.assignment_id = a.id
      ) end,
      'questionCount', v.question_count
    ) order by c.end_date, c.id, a.created_at, a.id), '[]'::jsonb)
    from app.assignments a
    join app.cycles c on c.id = a.cycle_id
    join app.survey_versions v on v.id = c.survey_version_id
    cross join lateral (
      select a.answerer_sub is not null and a.answerer_sub is distinct from v_actor.google_sub
        as held
    ) h
    where a.workspace_id = ws and a.rater_id = v_actor.id and c.status in ('ACTIVE', 'CLOSED')
  )));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'my_assignments');
end
$$;

comment on function api.my_assignments(uuid) is
  'The caller''s reviews in runs that have started. One held by another Google account shows its status and nothing of its answers.';


create function api.my_assignment(ws uuid, assignment_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_a app.assignments;
  v_c app.cycles;
  v_version app.survey_versions;
begin
  v_actor := app.actor(ws, 'STAFF');
  v_a := app.open_assignment(v_actor, assignment_id, false);
  select y.* into v_c from app.cycles y where y.id = v_a.cycle_id;
  select v.* into v_version from app.survey_versions v where v.id = v_c.survey_version_id;
  return app.ok(jsonb_build_object(
    'id', v_a.id,
    'cycle', app.cycle_ref(v_c),
    'ratee', app.person_ref_of(ws, v_a.ratee_id),
    'raterGroupType', v_a.rater_group_type,
    'status', v_a.status,
    'saveCounter', v_a.save_counter,
    'openedAt', app.iso(v_a.opened_at),
    'submittedAt', app.iso(v_a.submitted_at),
    'canAnswer', v_c.status = 'ACTIVE' and v_a.status <> 'SUBMITTED',
    'surveyVersion', jsonb_build_object(
      'id', v_version.id, 'versionNumber', v_version.version_number,
      'checksum', v_version.checksum
    ),
    'answers', (
      select coalesce(jsonb_agg(app.answer_json(r) order by r.question_id), '[]'::jsonb)
      from app.responses r where r.assignment_id = v_a.id
    )
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'my_assignment');
end
$$;

comment on function api.my_assignment(uuid, uuid) is
  'One of the caller''s reviews with the answers saved so far. The first opening binds the review to the caller''s Google account for good.';


create function api.save_answers(ws uuid, assignment_id uuid, answers text, save_counter int)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_a app.assignments;
  v_c app.cycles;
  v_changes jsonb;
  v_questions jsonb;
  v_refused jsonb;
  v_change jsonb;
  v_judged record;
  v_at int := -1;
  v_most int;
  v_bytes int;
begin
  v_actor := app.actor(ws, 'STAFF', true);
  if answers is null or octet_length(answers) > 60000 then
    perform app.refuse(
      'PAYLOAD_TOO_LARGE', 'A save of answers is at most 60000 bytes.',
      jsonb_build_object('maxBytes', 60000)
    );
  end if;
  begin
    v_changes := answers::jsonb;
  exception when others then
    perform app.invalid('answers', 'Must be a list of answers.');
  end;
  perform app.doc_list(v_changes, 'answers', 200);
  if save_answers.save_counter is null or save_answers.save_counter < 0 then
    perform app.invalid('saveCounter', 'Must be a whole number, 0 or more.');
  end if;

  v_a := app.open_assignment(v_actor, assignment_id, true);
  select y.* into v_c from app.cycles y where y.id = v_a.cycle_id;
  if v_a.save_counter <> save_answers.save_counter then
    perform app.refuse(
      'ASSIGNMENT_OUT_OF_DATE', 'These answers were saved from somewhere else since you opened them.',
      jsonb_build_object('saveCounter', v_a.save_counter)
    );
  end if;
  select app.version_questions(v.canonical_text) into v_questions
  from app.survey_versions v where v.id = v_c.survey_version_id;
  v_refused := app.check_answers(v_questions, v_changes);
  if jsonb_array_length(v_refused) > 0 then
    perform app.refuse(
      'ASSIGNMENT_ANSWERS_NOT_VALID', 'Some answers do not fit their questions.',
      jsonb_build_object('answers', v_refused)
    );
  end if;

  for v_change in select value from jsonb_array_elements(v_changes) loop
    v_at := v_at + 1;
    select j.* into v_judged
    from app.judge_answer(
      v_questions -> (v_change ->> 'questionId'), v_change, 'answers.' || v_at
    ) j;
    if v_judged.outcome = 'REMOVE' then
      delete from app.responses r
      where r.assignment_id = v_a.id and r.question_id = v_change ->> 'questionId';
    else
      insert into app.responses as r (
        assignment_id, question_id, workspace_id, numeric_value, text_value,
        selected_option_ids, saved_at
      ) values (
        v_a.id, v_change ->> 'questionId', ws, v_judged.numeric_value, v_judged.text_value,
        v_judged.selected_option_ids, app.now_ms()
      )
      on conflict on constraint responses_pkey do update
      set numeric_value = excluded.numeric_value, text_value = excluded.text_value,
          selected_option_ids = excluded.selected_option_ids, saved_at = excluded.saved_at;
    end if;
  end loop;

  -- The allowance of one review: its comments together. Fixed and the
  -- reviewer's own; it is what the run's reservation counted on.
  select coalesce(sum(octet_length(r.text_value)), 0) into v_bytes
  from app.responses r where r.assignment_id = v_a.id;
  v_most := (app.plan_of(ws)).assignment_text_bytes;
  if v_bytes > v_most then
    perform app.refuse(
      'VALIDATION_FAILED',
      'The comments of one review together may be at most ' || v_most || ' bytes.',
      jsonb_build_object(
        'fields', jsonb_build_array(jsonb_build_object(
          'path', 'answers', 'message', 'The comments of this review are too long together.'
        )),
        'limit', 'assignmentTextBytes', 'most', v_most, 'bytes', v_bytes
      )
    );
  end if;
  update app.assignments x
  set status = 'IN_PROGRESS', save_counter = x.save_counter + 1, text_bytes = v_bytes
  where x.id = v_a.id
  returning x.* into v_a;
  return app.ok(jsonb_build_object(
    'saveCounter', v_a.save_counter,
    'status', v_a.status,
    'answeredCount', (select count(*) from app.responses r where r.assignment_id = v_a.id)
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'save_answers');
end
$$;

comment on function api.save_answers(uuid, uuid, text, integer) is
  'Autosave: applies the changes sent to the caller''s own review, if the save counter is still the one the caller read. Each answer is judged against the frozen questionnaire; an empty one is taken away.';


create function api.submit_assignment(ws uuid, assignment_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_a app.assignments;
  v_c app.cycles;
  v_questions jsonb;
  v_refused jsonb;
  v_needed jsonb;
begin
  v_actor := app.actor(ws, 'STAFF', true);
  v_a := app.open_assignment(v_actor, assignment_id, true);
  select y.* into v_c from app.cycles y where y.id = v_a.cycle_id;
  select app.version_questions(v.canonical_text) into v_questions
  from app.survey_versions v where v.id = v_c.survey_version_id;

  -- What is stored is judged once more, whatever was checked at each save.
  select app.check_answers(v_questions, coalesce(jsonb_agg(app.answer_json(r)), '[]'::jsonb))
  into v_refused
  from app.responses r where r.assignment_id = v_a.id;
  if jsonb_array_length(v_refused) > 0 then
    perform app.refuse(
      'ASSIGNMENT_ANSWERS_NOT_VALID', 'Some answers do not fit their questions.',
      jsonb_build_object('answers', v_refused)
    );
  end if;
  select coalesce(jsonb_agg(q.key order by q.key), '[]'::jsonb) into v_needed
  from jsonb_each(v_questions) q
  where (q.value ->> 'isRequired')::boolean and not exists (
    select 1 from app.responses r where r.assignment_id = v_a.id and r.question_id = q.key
  );
  if jsonb_array_length(v_needed) > 0 then
    perform app.refuse(
      'ASSIGNMENT_ANSWERS_NEEDED', 'Some questions that must be answered have no answer.',
      jsonb_build_object('questionIds', v_needed)
    );
  end if;
  update app.assignments x
  set status = 'SUBMITTED', submitted_at = app.now_ms()
  where x.id = v_a.id
  returning x.* into v_a;
  return app.ok(jsonb_build_object(
    'id', v_a.id, 'status', v_a.status, 'submittedAt', app.iso(v_a.submitted_at)
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'submit_assignment');
end
$$;

comment on function api.submit_assignment(uuid, uuid) is
  'Submits the caller''s own review, once. Every question that must be answered has an answer, and every answer fits its question.';


insert into app.function_kinds (name, kind, max_body_bytes) values
  ('my_assignments', 'read', 8000),
  ('my_assignment', 'read', 8000),
  ('save_answers', 'answer', 60000),
  ('submit_assignment', 'answer', 8000);

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function
  api.my_assignments(uuid),
  api.my_assignment(uuid, uuid),
  api.save_answers(uuid, uuid, text, integer),
  api.submit_assignment(uuid, uuid)
from public, anon, authenticated;

grant execute on function
  api.my_assignments(uuid),
  api.my_assignment(uuid, uuid),
  api.save_answers(uuid, uuid, text, integer),
  api.submit_assignment(uuid, uuid)
to authenticated;
