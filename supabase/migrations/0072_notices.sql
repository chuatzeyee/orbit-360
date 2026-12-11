-- Orbit platform, migration 0072: what the feedback is for, and telling people.
--
-- A run collects what colleagues think of a person. Whoever is asked, and
-- whoever it is about, is told beforehand what it is for and who will read
-- it. So:
--
--   * a run has a purpose from a closed list of three: DEVELOPMENT (for the
--     person's own development), APPRAISAL (used in performance appraisal),
--     BOTH. It is chosen while the run is a draft and never changes after:
--     feedback given for one purpose is not turned to another;
--   * a run does not start without a purpose, without a data protection
--     officer for people to ask, or in an organisation that has not accepted
--     the agreement. cycle_readiness says which is missing;
--   * each reviewer and each reviewee is shown a notice (cycle_notice) and
--     says they have seen it (acknowledge_notice). The moment is kept on
--     their assignments and on their reviewee row. No answer is stored for
--     an assignment whose reviewer has not: the functions refuse with
--     NOTICE_NOT_SEEN, and a trigger on the answers holds the same whatever
--     function writes.
--
-- A notice is not consent, and the database does not pretend it is one:
-- which basis an organisation relies on is the organisation's to decide.

alter table app.cycles
  add column purpose text null check (purpose in ('DEVELOPMENT', 'APPRAISAL', 'BOTH'));
alter table app.cycles
  add column retention_months int null check (retention_months in (6, 12, 24, 36));
alter table app.assignments add column notice_seen_at timestamptz null;
alter table app.cycle_ratees add column notice_seen_at timestamptz null;

comment on column app.cycles.purpose is
  'What the feedback of the run is for. Null only in a draft, or in a run from before this column.';
comment on column app.cycles.retention_months is
  'The period the organisation kept runs for on the day this one started: what its notice told people. Never changed after. Null in a draft, or in a run from before this column.';
comment on column app.assignments.notice_seen_at is
  'When the reviewer said they had seen the notice of the run. No answer is stored before.';
comment on column app.cycle_ratees.notice_seen_at is
  'When the reviewee said they had seen the notice of the run.';

create function app.cycles_purpose_frozen() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'DRAFT' and new.purpose is distinct from old.purpose then
    raise exception 'The purpose of a run is fixed once it has started.'
      using errcode = 'ORBCP';
  end if;
  if old.status = 'DRAFT' and new.status <> 'DRAFT' and new.purpose is null then
    raise exception 'A run does not start without a purpose.'
      using errcode = 'ORBCP';
  end if;
  -- The period people are told in the notice is the one the run is held to:
  -- it is written down the moment the run starts and never written again.
  -- (An organisation that later chooses a shorter period shortens it for
  -- this run too, app.cycle_retention; a longer one changes nothing here.)
  if old.status = 'DRAFT' and new.status <> 'DRAFT' then
    new.retention_months := app.retention_months(new.workspace_id);
  elsif old.status <> 'DRAFT' and new.retention_months is distinct from old.retention_months then
    raise exception 'The period a run is kept for is fixed once it has started.'
      using errcode = 'ORBCP';
  end if;
  return new;
end
$$;

create trigger cycles_purpose_frozen
  before update on app.cycles
  for each row execute function app.cycles_purpose_frozen();

-- Seen once: the moment is never moved and never taken back.
create function app.notice_seen_once() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.notice_seen_at is not null and new.notice_seen_at is distinct from old.notice_seen_at then
    raise exception 'The moment a notice was seen never changes.'
      using errcode = 'ORBNS';
  end if;
  return new;
end
$$;

create trigger assignments_notice_seen_once
  before update of notice_seen_at on app.assignments
  for each row execute function app.notice_seen_once();

create trigger cycle_ratees_notice_seen_once
  before update of notice_seen_at on app.cycle_ratees
  for each row execute function app.notice_seen_once();

-- No answer before the notice, whatever writes it. (Named to run after
-- responses_opened: an assignment nobody opened is still said first.)
create function app.responses_seen() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from app.assignments a
    where a.id = new.assignment_id and a.notice_seen_at is not null
  ) then
    perform app.refuse(
      'NOTICE_NOT_SEEN', 'Read what this feedback is for and who sees it before you answer.'
    );
  end if;
  return new;
end
$$;

create trigger responses_seen
  before insert or update on app.responses
  for each row execute function app.responses_seen();

create function app.purpose_of(value jsonb, path text) returns text
language plpgsql immutable
set search_path = ''
as $$
begin
  if jsonb_typeof(value) is distinct from 'string'
    or (value #>> '{}') not in ('DEVELOPMENT', 'APPRAISAL', 'BOTH')
  then
    perform app.invalid(path, 'Must be DEVELOPMENT, APPRAISAL or BOTH.');
  end if;
  return value #>> '{}';
end
$$;

-- ─── A run says its purpose and the day it will be deleted ─────────────────

create function app.retention_months(ws uuid) returns int
language sql stable
set search_path = ''
as $$
  select coalesce(
    (select d.retention_months from app.workspace_data_protection d where d.workspace_id = ws),
    24
  )
$$;

create function app.cycle_retention(c app.cycles) returns int
language sql stable
set search_path = ''
as $$
  -- The months this run is kept after it closes: the period it started with,
  -- or the organisation's period of today where that is shorter. A draft,
  -- and a run from before the column, go by the organisation's.
  select least(
    coalesce(c.retention_months, app.retention_months(c.workspace_id)),
    app.retention_months(c.workspace_id)
  )
$$;

comment on function app.cycle_retention(app.cycles) is
  'How many months a run is kept after it closes: the period of the day it started, never lengthened by a later choice of the organisation, shortened by a shorter one.';

create function app.delete_on(c app.cycles) returns date
language sql stable
set search_path = ''
as $$
  select case when c.closed_at is not null then
    ((c.closed_at + make_interval(months => app.cycle_retention(c)))
      at time zone 'UTC')::date
  end
$$;

comment on function app.delete_on(app.cycles) is
  'The day (UTC) a closed run passes the period it is kept for (app.cycle_retention). Null until it is closed.';

-- The summary of migration 0026 keeps its body under another name; the new
-- one adds to it. cycle_detail, admin_home and the export call it by name and
-- so carry the two new facts without being written again.
alter function app.cycle_summary(app.cycles) rename to cycle_summary_base;

create function app.cycle_summary(c app.cycles) returns jsonb
language sql stable
set search_path = ''
as $$
  select app.cycle_summary_base(c) || jsonb_build_object(
    'purpose', c.purpose,
    'deleteOn', app.delete_on(c)
  )
$$;

-- ─── Readiness ──────────────────────────────────────────────────────────────

alter function app.cycle_readiness_of(app.cycles) rename to cycle_readiness_base;

create function app.cycle_readiness_of(c app.cycles) returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  v_readiness jsonb := app.cycle_readiness_base(c);
  v_missing text[] := '{}';
begin
  if c.purpose is null then
    v_missing := v_missing || 'PURPOSE'::text;
  end if;
  if not exists (
    select 1 from app.workspace_data_protection d
    where d.workspace_id = c.workspace_id and d.officer_email is not null
  ) then
    v_missing := v_missing || 'OFFICER'::text;
  end if;
  if app.needs_agreement(c.workspace_id) then
    v_missing := v_missing || 'AGREEMENT'::text;
  end if;
  v_readiness := jsonb_set(v_readiness, '{blockers,missing}', to_jsonb(v_missing));
  return jsonb_set(
    v_readiness, '{canActivate}',
    to_jsonb((v_readiness ->> 'canActivate')::boolean and cardinality(v_missing) = 0)
  );
end
$$;

comment on function app.cycle_readiness_of(app.cycles) is
  'Whether a run can start: everything migration 0027 looks at, and under blockers.missing which of PURPOSE, OFFICER and AGREEMENT is not there. A run with any missing cannot start.';

-- ─── create_cycle takes the purpose; set_cycle_purpose changes it ──────────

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
  v_purpose text;
  v_cycle app.cycles;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_body := app.json_object(body, 6000, array[
    'name', 'description', 'surveyVersionId', 'startDate', 'endDate', 'raterGroups', 'minimum',
    'purpose'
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
  -- What the feedback is for may be said now or later, while a draft.
  if v_body -> 'purpose' is not null and v_body -> 'purpose' <> 'null'::jsonb then
    v_purpose := app.purpose_of(v_body -> 'purpose', 'purpose');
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
    report_template_version_id, created_at, created_by, purpose
  ) values (
    ws, v_name, v_description, v_start, v_end, v_version.id, v_template, app.now_ms(), v_actor.id,
    v_purpose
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
      'raterGroups', to_jsonb(v_groups), 'minimum', v_minimum,
      'purpose', v_purpose
    ),
    'grow'
  );
  return app.ok(app.cycle_detail(v_cycle));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'create_cycle');
end
$$;

comment on function api.create_cycle(uuid, text) is
  'A new run, as a draft, bound to a questionnaire version on offer and to the Reel, the default report design. May say its purpose.';

create function api.set_cycle_purpose(ws uuid, cycle_id uuid, purpose text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
  v_purpose text;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_purpose := app.purpose_of(to_jsonb(set_cycle_purpose.purpose), 'purpose');
  v_cycle := app.cycle_in(ws, cycle_id, 'update');
  perform app.cycle_must_be_draft(v_cycle);
  if v_cycle.purpose is distinct from v_purpose then
    perform app.lock_usage(ws);
    update app.cycles c set purpose = v_purpose where c.id = v_cycle.id;
    perform app.audit(
      ws, v_actor.id, 'CYCLE_CONFIGURATION_CHANGED', 'CYCLE', v_cycle.id, v_cycle.name,
      jsonb_build_object('purposeBefore', v_cycle.purpose, 'purposeAfter', v_purpose),
      'light'
    );
    select c.* into v_cycle from app.cycles c where c.id = v_cycle.id;
  end if;
  return app.ok(app.cycle_detail(v_cycle));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'set_cycle_purpose');
end
$$;

comment on function api.set_cycle_purpose(uuid, uuid, text) is
  'Says what the feedback of a draft run is for: DEVELOPMENT, APPRAISAL or BOTH. Fixed once the run starts.';

-- ─── The notice ─────────────────────────────────────────────────────────────

create function app.notice_seen_by(c app.cycles, person uuid) returns timestamptz
language sql stable
set search_path = ''
as $$
  -- The moment the person saw the notice of the run: null while any of their
  -- rows in it has none, and null for somebody who has no row in it.
  select case when bool_and(x.seen_at is not null) then min(x.seen_at) end
  from (
    select a.notice_seen_at as seen_at from app.assignments a
    where a.cycle_id = c.id and a.rater_id = person
    union all
    select r.notice_seen_at from app.cycle_ratees r
    where r.cycle_id = c.id and r.person_id = person
  ) x
$$;

create function api.cycle_notice(ws uuid, cycle_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
  v_reviewer boolean;
  v_reviewee boolean;
  v_data app.workspace_data_protection;
begin
  v_actor := app.actor(ws, 'STAFF');
  select c.* into v_cycle from app.cycles c
  where c.workspace_id = ws and c.id = cycle_notice.cycle_id;
  v_reviewer := exists (
    select 1 from app.assignments a where a.cycle_id = v_cycle.id and a.rater_id = v_actor.id
  );
  v_reviewee := exists (
    select 1 from app.cycle_ratees r where r.cycle_id = v_cycle.id and r.person_id = v_actor.id
  );
  -- An administrator reads the notice of any run, to see what people will be
  -- told. Anyone else reads the notice of a run they are in, once it has
  -- started. Everything else is one answer.
  if v_cycle.id is null or not (
    app.role_rank(v_actor.role) >= app.role_rank('HR_ADMIN')
    or ((v_reviewer or v_reviewee) and v_cycle.status <> 'DRAFT')
  ) then
    perform app.refuse('NOT_FOUND', 'There is no such run.');
  end if;
  select d.* into v_data from app.workspace_data_protection d where d.workspace_id = ws;
  return app.ok(jsonb_build_object(
    'organisation', (select w.name from app.workspaces w where w.id = ws),
    'cycleId', v_cycle.id,
    'cycleName', v_cycle.name,
    'status', v_cycle.status,
    'endDate', v_cycle.end_date,
    'purpose', v_cycle.purpose,
    -- The minimum is the one the results are held to: the larger of the
    -- run's own and that of the report design bound to it.
    'groups', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'raterGroupType', g.group_type,
        'isAnonymous', g.is_anonymous,
        'minimum', case when g.is_anonymous then greatest(g.min_responses, coalesce((
          select v.min_responses from app.report_template_versions v
          where v.id = v_cycle.report_template_version_id
        ), 0)) end
      ) order by array_position(array['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'], g.group_type)),
      '[]'::jsonb)
      from app.cycle_rater_groups g where g.cycle_id = v_cycle.id
    ),
    'asReviewer', v_reviewer,
    'asReviewee', v_reviewee,
    'officer', app.officer_json(v_data),
    'retentionMonths', app.cycle_retention(v_cycle),
    'seenAt', app.iso(app.notice_seen_by(v_cycle, v_actor.id))
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'cycle_notice');
end
$$;

comment on function api.cycle_notice(uuid, uuid) is
  'The facts of a run''s notice, for the page to put into words: what the feedback is for, which groups answer and the least number shown together, how long it is kept, whom to ask, and when the caller saw it. For the run''s reviewers and reviewees once it has started, and for administrators.';

create function api.acknowledge_notice(ws uuid, cycle_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
  v_now timestamptz := app.now_ms();
begin
  v_actor := app.actor(ws, 'STAFF', true);
  select c.* into v_cycle from app.cycles c
  where c.workspace_id = ws and c.id = acknowledge_notice.cycle_id
  for share;
  if v_cycle.id is null or v_cycle.status = 'DRAFT' or not (
    exists (
      select 1 from app.assignments a where a.cycle_id = v_cycle.id and a.rater_id = v_actor.id
    )
    or exists (
      select 1 from app.cycle_ratees r where r.cycle_id = v_cycle.id and r.person_id = v_actor.id
    )
  ) then
    perform app.refuse('NOT_FOUND', 'There is no such run.');
  end if;
  update app.assignments a set notice_seen_at = v_now
  where a.cycle_id = v_cycle.id and a.rater_id = v_actor.id and a.notice_seen_at is null;
  update app.cycle_ratees r set notice_seen_at = v_now
  where r.cycle_id = v_cycle.id and r.person_id = v_actor.id and r.notice_seen_at is null;
  return app.ok(jsonb_build_object(
    'seenAt', app.iso(app.notice_seen_by(v_cycle, v_actor.id))
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'acknowledge_notice');
end
$$;

comment on function api.acknowledge_notice(uuid, uuid) is
  'Records that the caller has seen the notice of a run, on their own assignments and their own reviewee row in it. Once: a second call answers the first moment.';

create function api.my_notices(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'STAFF');
  -- The started runs in which the caller is a reviewer or a reviewee and has
  -- not yet said they have seen the notice. It is how a reviewee who reviews
  -- nobody is told when they next open Orbit, and not only once results are
  -- released to them.
  return app.ok(jsonb_build_object('items', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'cycleId', x.id, 'cycleName', x.name, 'asReviewee', x.as_reviewee
    ) order by x.start_date, x.id), '[]'::jsonb)
    from (
      select c.id, c.name, c.start_date,
        exists (
          select 1 from app.cycle_ratees r
          where r.cycle_id = c.id and r.person_id = v_actor.id
        ) as as_reviewee
      from app.cycles c
      where c.workspace_id = ws
        and c.status <> 'DRAFT'
        and (
          exists (
            select 1 from app.assignments a
            where a.cycle_id = c.id and a.rater_id = v_actor.id and a.notice_seen_at is null
          )
          or exists (
            select 1 from app.cycle_ratees r
            where r.cycle_id = c.id and r.person_id = v_actor.id and r.notice_seen_at is null
          )
        )
      order by c.start_date, c.id
      limit 10
    ) x
  )));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'my_notices');
end
$$;

comment on function api.my_notices(uuid) is
  'The started runs whose notice the caller has yet to see, as a reviewer or as a reviewee: the run, its name and whether the caller is a reviewee of it, ten at most. The page shows each notice when the person next opens Orbit.';

-- ─── Answering waits for the notice ─────────────────────────────────────────

-- As migration 0029 wrote it, with one more refusal for a write.
create or replace function app.open_assignment(actor app.people, assignment_id uuid, for_write boolean)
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
    -- Nothing is written before the reviewer has been shown what the
    -- feedback is for and who reads it.
    if a.notice_seen_at is null then
      perform app.refuse(
        'NOTICE_NOT_SEEN', 'Read what this feedback is for and who sees it before you answer.',
        jsonb_build_object('cycleId', a.cycle_id)
      );
    end if;
  end if;
  return a;
end
$$;

comment on function app.open_assignment(app.people, uuid, boolean) is
  'The caller''s assignment, by the caller''s person and the caller''s Google subject. Binds it to the subject at the first opening; refuses another subject with ASSIGNMENT_HELD, and a write before the notice was seen with NOTICE_NOT_SEEN.';

create or replace function api.my_assignments(ws uuid) returns jsonb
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
      'noticeSeenAt', app.iso(a.notice_seen_at),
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


create or replace function api.my_assignment(ws uuid, assignment_id uuid) returns jsonb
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
    'noticeSeenAt', app.iso(v_a.notice_seen_at),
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

-- ─── Completion counts the notices ──────────────────────────────────────────

create or replace function api.cycle_completion(ws uuid, cycle_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  v_cycle := app.cycle_in(ws, cycle_id);
  return app.ok(jsonb_build_object(
    'cycle', app.cycle_ref(v_cycle),
    'isPastEndDate', v_cycle.end_date < app.today(),
    'totals', (
      select jsonb_build_object(
        'assigned', count(*),
        'submitted', count(*) filter (where a.status = 'SUBMITTED'),
        'inProgress', count(*) filter (where a.status = 'IN_PROGRESS'),
        'pending', count(*) filter (where a.status = 'PENDING')
      )
      from app.assignments a where a.cycle_id = v_cycle.id
    ),
    'groups', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'raterGroupType', g.group_type,
        'assigned', n.assigned,
        'submitted', n.submitted
      ) order by array_position(array['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'], g.group_type)),
      '[]'::jsonb)
      from app.cycle_rater_groups g
      cross join lateral (
        select count(*) as assigned, count(*) filter (where a.status = 'SUBMITTED') as submitted
        from app.assignments a
        where a.cycle_id = v_cycle.id and a.rater_group_type = g.group_type
      ) n
      where g.cycle_id = v_cycle.id
    ),
    'ratees', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'ratee', app.person_ref(p),
        'assigned', n.assigned,
        'submitted', n.submitted
      ) order by lower(p.display_name), p.id), '[]'::jsonb)
      from app.cycle_ratees r
      join app.people p on p.workspace_id = r.workspace_id and p.id = r.person_id
      cross join lateral (
        select count(*) as assigned, count(*) filter (where a.status = 'SUBMITTED') as submitted
        from app.assignments a where a.cycle_id = v_cycle.id and a.ratee_id = p.id
      ) n
      where r.cycle_id = v_cycle.id
    ),
    'raters', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'rater', app.person_ref(p),
        'hasAccepted', p.user_id is not null,
        'assigned', n.assigned,
        'submitted', n.submitted
      ) order by lower(p.display_name), p.id), '[]'::jsonb)
      from app.people p
      join lateral (
        select count(*) as assigned, count(*) filter (where a.status = 'SUBMITTED') as submitted
        from app.assignments a where a.cycle_id = v_cycle.id and a.rater_id = p.id
      ) n on n.assigned > 0
      where p.workspace_id = ws
    ),
    -- How many have been shown what the feedback is for. Counts only: who
    -- has and who has not is not said.
    'noticeSeen', jsonb_build_object(
      'reviewers', (
        select count(distinct a.rater_id) from app.assignments a
        where a.cycle_id = v_cycle.id and a.notice_seen_at is not null
      ),
      'reviewersOf', (
        select count(distinct a.rater_id) from app.assignments a where a.cycle_id = v_cycle.id
      ),
      'reviewees', (
        select count(*) from app.cycle_ratees r
        where r.cycle_id = v_cycle.id and r.notice_seen_at is not null
      ),
      'revieweesOf', (select count(*) from app.cycle_ratees r where r.cycle_id = v_cycle.id)
    )
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'cycle_completion');
end
$$;

comment on function api.cycle_completion(uuid, uuid) is
  'How far a run is: counts of reviews assigned and submitted, in all, by group, by reviewee and by reviewer, and how many reviewers and reviewees have seen the notice. Counts only.';

-- ─── Kinds and grants ───────────────────────────────────────────────────────

insert into app.function_kinds (name, kind, max_body_bytes) values
  ('set_cycle_purpose', 'write', 8000),
  ('cycle_notice', 'read', 8000),
  ('my_notices', 'read', 8000),
  ('acknowledge_notice', 'write', 8000);

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function
  api.create_cycle(uuid, text),
  api.set_cycle_purpose(uuid, uuid, text),
  api.cycle_notice(uuid, uuid),
  api.my_notices(uuid),
  api.acknowledge_notice(uuid, uuid),
  api.my_assignments(uuid),
  api.my_assignment(uuid, uuid),
  api.cycle_completion(uuid, uuid)
from public, anon, authenticated;

grant execute on function
  api.create_cycle(uuid, text),
  api.set_cycle_purpose(uuid, uuid, text),
  api.cycle_notice(uuid, uuid),
  api.my_notices(uuid),
  api.acknowledge_notice(uuid, uuid),
  api.my_assignments(uuid),
  api.my_assignment(uuid, uuid),
  api.cycle_completion(uuid, uuid)
to authenticated;
