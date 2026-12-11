-- Orbit platform, migration 0073: a person's own data, and asking about it.
--
-- A member of an organisation can:
--
--   * take a copy of what Orbit holds about them (my_data): their entry in
--     the directory, the reviews they wrote themselves, the released reports
--     about them exactly as they read them, the purposes of the runs they
--     were in, and their own requests. Nothing anybody else wrote appears
--     except as a released report already shows it: no reviewer is named,
--     no withheld figure exists to give;
--   * ask the organisation for access to more, or for a correction
--     (request_data). The request goes to the organisation's administrators,
--     because the organisation answers for the data and not the operator. It
--     carries the day by which the law expects an answer, 30 days on.
--
-- An administrator closes a request as done, partly done or refused, with a
-- note. A refusal, whole or in part, holds every deletion of that
-- organisation's runs for 30 days (migration 0074 reads app.deletion_held),
-- and so does a request that is still open: what was asked for must not
-- disappear while the question stands.
--
-- Orbit sends no e-mail. A request reaches an administrator when one opens
-- the page.

create table app.data_requests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references app.workspaces (id) on delete cascade,
  person_id uuid not null,
  requester_sub text not null,
  kind text not null check (kind in ('ACCESS', 'CORRECTION')),
  body text not null check (char_length(body) between 1 and 1000),
  made_at timestamptz not null default now(),
  due_on date not null,
  status text not null default 'OPEN' check (status in ('OPEN', 'DONE', 'PARTLY', 'REFUSED')),
  closed_at timestamptz null,
  closed_by uuid null,
  note text null check (note is null or char_length(note) between 1 and 1000),
  keep_until date null,
  unique (workspace_id, id),
  foreign key (workspace_id, person_id) references app.people (workspace_id, id),
  foreign key (workspace_id, closed_by) references app.people (workspace_id, id),
  check ((status = 'OPEN') = (closed_at is null)),
  check ((closed_at is null) = (closed_by is null)),
  check (status not in ('PARTLY', 'REFUSED') or note is not null),
  check ((keep_until is not null) = (status in ('PARTLY', 'REFUSED')))
);
alter table app.data_requests enable row level security;
create index data_requests_person_idx on app.data_requests (workspace_id, person_id, made_at desc);
create index data_requests_open_idx on app.data_requests (workspace_id, due_on) where status = 'OPEN';

comment on table app.data_requests is
  'A member''s request to their organisation for access to their personal data or for a correction, with the day an answer is due and how it was closed. requester_sub is the Google subject of the account that asked: a person row can pass to another account, a request never does.';
comment on column app.data_requests.keep_until is
  'Set when a request is refused, whole or in part: until that day nothing of the organisation''s runs is deleted by the sweep.';

create function app.request_bytes(q app.data_requests) returns bigint
language sql immutable
set search_path = ''
as $$
  select 400 + octet_length(q.body) + coalesce(octet_length(q.note), 0)
$$;

comment on function app.request_bytes(app.data_requests) is
  'What one request counts as in its organisation''s byte budget.';

-- The counted bytes of a workspace, as migration 0050 wrote them, with the
-- requests.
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
  select v_total + coalesce(sum(app.request_bytes(q)), 0) into v_total
  from app.data_requests q where q.workspace_id = ws;
  return v_total;
end
$$;

create or replace function app.deletion_held(ws uuid) returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select 1 from app.data_requests q
    where q.workspace_id = ws
      and (q.status = 'OPEN' or q.keep_until >= app.today())
  )
$$;

comment on function app.deletion_held(uuid) is
  'Whether the sweep must leave the organisation''s runs alone: a request is open, or one was refused (whole or in part) within the last 30 days.';

-- What holds a deletion, and until when. With a run named: the requests of
-- people who are in that run, reviewee or reviewer. With none: every request
-- of the organisation. Null where nothing holds it.
create function app.hold_of(ws uuid, cycle uuid default null) returns jsonb
language sql stable
set search_path = ''
as $$
  select case when count(*) > 0 then jsonb_build_object(
    'reason', 'DELETION_HELD',
    -- The day the hold ends, where every request that holds has been
    -- answered; null while one is still open.
    'until', case when bool_and(q.status <> 'OPEN') then max(q.keep_until) end
  ) end
  from app.data_requests q
  where q.workspace_id = ws
    and (q.status = 'OPEN' or q.keep_until >= app.today())
    and (
      cycle is null
      or exists (
        select 1 from app.cycle_ratees r
        where r.cycle_id = cycle and r.person_id = q.person_id
      )
      or exists (
        select 1 from app.assignments a
        where a.cycle_id = cycle and a.rater_id = q.person_id
      )
    )
$$;

comment on function app.hold_of(uuid, uuid) is
  'Why a deletion must wait, as the details of a refusal ({reason: DELETION_HELD, until}), or null. For a run: a request, open or refused in the last 30 days, of somebody who is in it. For the organisation (no run given): any such request.';

create function app.request_json(q app.data_requests, for_admin boolean) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', q.id,
    'kind', q.kind,
    'text', q.body,
    'madeAt', app.iso(q.made_at),
    'dueOn', q.due_on,
    'status', q.status,
    'closedAt', app.iso(q.closed_at),
    'outcomeNote', q.note,
    'keepUntil', q.keep_until
  ) || case when for_admin then jsonb_build_object(
    'person', app.person_ref_of(q.workspace_id, q.person_id),
    'overdue', q.status = 'OPEN' and q.due_on < app.today(),
    'closedBy', app.person_ref_of(q.workspace_id, q.closed_by)
  ) else '{}'::jsonb end
$$;

-- ─── request_data, my_data_requests ─────────────────────────────────────────

create function api.request_data(ws uuid, body text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_body jsonb;
  v_kind text;
  v_text text;
  v_count bigint;
  v_row app.data_requests;
begin
  v_actor := app.actor(ws, 'STAFF', true);
  v_body := app.json_object(body, 6000, array['kind', 'text']);
  v_kind := v_body ->> 'kind';
  if jsonb_typeof(v_body -> 'kind') is distinct from 'string'
    or v_kind not in ('ACCESS', 'CORRECTION')
  then
    perform app.invalid('kind', 'Must be ACCESS or CORRECTION.');
  end if;
  if jsonb_typeof(v_body -> 'text') is distinct from 'string' then
    perform app.invalid('text', 'Say what you are asking for.');
  end if;
  v_text := btrim(v_body ->> 'text', E' \t\r\n');
  if char_length(v_text) not between 1 and 1000 then
    perform app.invalid('text', 'Must be 1 to 1000 characters.');
  end if;
  if v_text ~ '[\u0001-\u0008\u000b\u000c\u000e-\u001f\u007f]' then
    perform app.invalid('text', 'Must hold no control character but a line break.');
  end if;

  -- Under the lock every growing write takes, so the two counts cannot be raced.
  perform app.lock_usage(ws);
  select count(*) into v_count from app.data_requests q
  where q.workspace_id = ws and q.person_id = v_actor.id and q.status = 'OPEN';
  perform app.limit_reached('openDataRequests', v_count, 3);
  select count(*) into v_count from app.data_requests q
  where q.workspace_id = ws and q.person_id = v_actor.id
    and q.made_at > now() - interval '30 days';
  perform app.limit_reached('dataRequests30Days', v_count, 10);

  insert into app.data_requests as q (
    workspace_id, person_id, requester_sub, kind, body, made_at, due_on
  ) values (
    ws, v_actor.id, v_actor.google_sub, v_kind, v_text, app.now_ms(), app.today() + 30
  )
  returning q.* into v_row;
  -- Never refused for bytes: a right is not lost because the organisation
  -- is full. The two counts above are what bounds it.
  perform app.charge(ws, app.request_bytes(v_row), 'always');
  perform app.audit(
    ws, v_actor.id, 'DATA_REQUEST_MADE', 'DATA_REQUEST', v_row.id, v_kind,
    jsonb_build_object('kind', v_kind, 'dueOn', v_row.due_on), 'always'
  );
  return app.ok(app.request_json(v_row, false));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'request_data');
end
$$;

comment on function api.request_data(uuid, text) is
  'Asks the organisation for access to the caller''s personal data or for a correction. Goes to its administrators with the day an answer is due, 30 days on. At most 3 open and 10 in 30 days.';

create function api.my_data_requests(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'STAFF');
  return app.ok(jsonb_build_object('items', (
    select coalesce(jsonb_agg(app.request_json(q, false) order by q.made_at desc, q.id), '[]'::jsonb)
    from app.data_requests q
    where q.workspace_id = ws and q.person_id = v_actor.id
      and q.requester_sub = v_actor.google_sub
  )));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'my_data_requests');
end
$$;

comment on function api.my_data_requests(uuid) is
  'The requests the caller''s own account has made in this organisation, newest first, with how each was answered.';

-- ─── data_requests, close_data_request ──────────────────────────────────────

create function api.data_requests(ws uuid, filter text default '{}') returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_filter jsonb;
  v_status text;
  v_offset int;
  v_size int;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  v_filter := app.json_object(coalesce(filter, '{}'), 2000, array['status', 'page', 'pageSize']);
  v_status := v_filter ->> 'status';
  if v_filter ? 'status' and (
    jsonb_typeof(v_filter -> 'status') <> 'string' or v_status not in ('OPEN', 'CLOSED')
  ) then
    perform app.invalid('status', 'Must be OPEN or CLOSED.');
  end if;
  select p.page_offset, p.page_size into v_offset, v_size from app.page_of(v_filter) p;
  return app.ok((
    with matching as (
      select q from app.data_requests q
      where q.workspace_id = ws
        and (v_status is null or (v_status = 'OPEN') = (q.status = 'OPEN'))
    )
    select jsonb_build_object(
      -- Open ones first, the soonest due on top; then the newest answered.
      'items', coalesce((
        select jsonb_agg(
          app.request_json(p.q, true)
          order by ((p.q).status <> 'OPEN'), (p.q).due_on, (p.q).made_at desc, (p.q).id
        )
        from (
          select m.q from matching m
          order by ((m.q).status <> 'OPEN'), (m.q).due_on, (m.q).made_at desc, (m.q).id
          offset v_offset limit v_size
        ) p
      ), '[]'::jsonb),
      'total', (select count(*) from matching)
    )
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'data_requests');
end
$$;

comment on function api.data_requests(uuid, text) is
  'The requests members have made of the organisation, the open ones first by the day they are due. For administrators.';

create function api.close_data_request(ws uuid, id uuid, body text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_body jsonb;
  v_outcome text;
  v_note text;
  v_row app.data_requests;
  v_before bigint;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_body := app.json_object(body, 6000, array['outcome', 'note']);
  v_outcome := v_body ->> 'outcome';
  if jsonb_typeof(v_body -> 'outcome') is distinct from 'string'
    or v_outcome not in ('DONE', 'PARTLY', 'REFUSED')
  then
    perform app.invalid('outcome', 'Must be DONE, PARTLY or REFUSED.');
  end if;
  if v_body -> 'note' is not null and jsonb_typeof(v_body -> 'note') not in ('string', 'null') then
    perform app.invalid('note', 'Must be text.');
  end if;
  v_note := nullif(btrim(coalesce(v_body ->> 'note', ''), E' \t\r\n'), '');
  if char_length(v_note) > 1000 then
    perform app.invalid('note', 'Must be at most 1000 characters.');
  end if;
  if v_note ~ '[\u0001-\u0008\u000b\u000c\u000e-\u001f\u007f]' then
    perform app.invalid('note', 'Must hold no control character but a line break.');
  end if;
  if v_note is null and v_outcome in ('PARTLY', 'REFUSED') then
    perform app.invalid('note', 'Say why: the person is told the reason.');
  end if;

  perform app.lock_usage(ws);
  select q.* into v_row from app.data_requests q
  where q.workspace_id = ws and q.id = close_data_request.id
  for update;
  if v_row.id is null then
    perform app.refuse('NOT_FOUND', 'There is no such request.');
  end if;
  if v_row.status <> 'OPEN' then
    perform app.refuse(
      'CONFLICT', 'This request has been answered already.',
      jsonb_build_object('status', v_row.status)
    );
  end if;
  v_before := app.request_bytes(v_row);
  update app.data_requests q
  set status = v_outcome, closed_at = app.now_ms(), closed_by = v_actor.id, note = v_note,
      -- What was refused is kept for 30 days more, so that the person can
      -- take the refusal further and find the data still there.
      keep_until = case when v_outcome in ('PARTLY', 'REFUSED') then app.today() + 30 end
  where q.id = v_row.id
  returning q.* into v_row;
  perform app.charge(ws, app.request_bytes(v_row) - v_before, 'always');
  perform app.audit(
    ws, v_actor.id, 'DATA_REQUEST_CLOSED', 'DATA_REQUEST', v_row.id, v_row.kind,
    jsonb_build_object('outcome', v_outcome, 'keepUntil', v_row.keep_until), 'always'
  );
  return app.ok(app.request_json(v_row, true));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'close_data_request');
end
$$;

comment on function api.close_data_request(uuid, uuid, text) is
  'Closes a member''s request as done, partly done or refused, with a note the member reads. A refusal, whole or in part, needs the note and holds for 30 days the deletion of every run the person is in, and of the organisation itself. For administrators.';

-- ─── my_data ────────────────────────────────────────────────────────────────

create function api.my_data(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
set extra_float_digits = 1
as $$
declare
  v_actor app.people;
begin
  -- A read: it works while the platform is read-only, and (by the gate) from
  -- anywhere. Everything is found by the caller's own person AND the
  -- caller's own Google subject, the way each thing is read elsewhere: a
  -- person row that passed from one account to another brings the later
  -- account nothing the earlier one wrote or was shown.
  v_actor := app.actor(ws, 'STAFF');
  return app.ok(jsonb_build_object(
    'format', 'orbit-my-data',
    'formatVersion', 1,
    'exportedAt', app.iso(app.now_ms()),
    'organisation', (
      select jsonb_build_object('name', w.name, 'slug', w.slug)
      from app.workspaces w where w.id = ws
    ),
    'person', jsonb_build_object(
      'id', v_actor.id,
      'username', v_actor.username,
      'email', v_actor.email,
      'displayName', v_actor.display_name,
      'jobTitle', v_actor.job_title,
      'role', v_actor.role,
      'isActive', v_actor.is_active,
      'manager', app.person_ref_of(ws, v_actor.manager_id),
      'division', app.unit_label(ws, v_actor.division_id),
      'branch', app.unit_label(ws, v_actor.branch_id),
      'unit', app.unit_label(ws, v_actor.unit_id),
      'acceptedAt', app.iso(v_actor.accepted_at),
      'createdAt', app.iso(v_actor.created_at)
    ),
    -- The reviews the caller wrote, saved or submitted: their own words
    -- about a colleague, which the colleague never sees under their name
    -- unless the group is an identified one.
    'answers', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'assignmentId', a.id,
        'cycle', app.cycle_ref(c),
        'ratee', app.person_ref_of(ws, a.ratee_id),
        'raterGroupType', a.rater_group_type,
        'status', a.status,
        'submittedAt', app.iso(a.submitted_at),
        'answers', (
          select coalesce(jsonb_agg(app.answer_json(r) order by r.question_id), '[]'::jsonb)
          from app.responses r where r.assignment_id = a.id
        )
      ) order by c.created_at, c.id, a.created_at, a.id), '[]'::jsonb)
      from app.assignments a
      join app.cycles c on c.id = a.cycle_id
      where a.workspace_id = ws and a.rater_id = v_actor.id
        and a.answerer_sub = v_actor.google_sub
    ),
    -- The reports about the caller that have been released to them: the
    -- stored, already withheld results, by the one function every report is
    -- read through. The conditions are those of report_cells for a reviewee.
    'reports', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'cycle', jsonb_build_object('id', c.id, 'name', c.name),
        'report', app.report_frame(c) || app.report_of(c, v_actor.id)
      ) order by c.closed_at, c.id), '[]'::jsonb)
      from app.cycle_ratees r
      join app.cycles c on c.id = r.cycle_id
      where r.workspace_id = ws and r.person_id = v_actor.id
        and r.ratee_sub = v_actor.google_sub
        and c.status in ('CLOSED', 'ARCHIVED')
        and c.results_released
        and c.results_status = 'COMPUTED'
        and c.results_computed_at is not null
    ),
    'requests', (
      select coalesce(jsonb_agg(app.request_json(q, false) order by q.made_at desc, q.id), '[]'::jsonb)
      from app.data_requests q
      where q.workspace_id = ws and q.person_id = v_actor.id
        and q.requester_sub = v_actor.google_sub
    ),
    -- What the caller's data was used for: each started run they were in.
    'uses', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'cycle', jsonb_build_object('id', c.id, 'name', c.name, 'status', c.status),
        'purpose', c.purpose,
        'asReviewer', exists (
          select 1 from app.assignments a where a.cycle_id = c.id and a.rater_id = v_actor.id
        ),
        'asReviewee', exists (
          select 1 from app.cycle_ratees r where r.cycle_id = c.id and r.person_id = v_actor.id
        ),
        'noticeSeenAt', app.iso(app.notice_seen_by(c, v_actor.id))
      ) order by c.created_at, c.id), '[]'::jsonb)
      from app.cycles c
      where c.workspace_id = ws and c.status <> 'DRAFT' and (
        exists (select 1 from app.assignments a where a.cycle_id = c.id and a.rater_id = v_actor.id)
        or exists (
          select 1 from app.cycle_ratees r where r.cycle_id = c.id and r.person_id = v_actor.id
        )
      )
    )
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'my_data');
end
$$;

comment on function api.my_data(uuid) is
  'A copy of what Orbit holds about the caller in this organisation: their directory entry, the reviews their own account wrote, the released reports about them as they read them, their requests, and the purposes of the runs they were in. Nothing of anybody else''s answers, and no report the caller could not already open.';

-- ─── Kinds and grants ───────────────────────────────────────────────────────

insert into app.function_kinds (name, kind, max_body_bytes) values
  ('my_data', 'export', 8000),
  ('request_data', 'write', 8000),
  ('my_data_requests', 'read', 8000),
  ('data_requests', 'read', 8000),
  ('close_data_request', 'write', 8000);

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function
  api.my_data(uuid),
  api.request_data(uuid, text),
  api.my_data_requests(uuid),
  api.data_requests(uuid, text),
  api.close_data_request(uuid, uuid, text)
from public, anon, authenticated;

grant execute on function
  api.my_data(uuid),
  api.request_data(uuid, text),
  api.my_data_requests(uuid),
  api.data_requests(uuid, text),
  api.close_data_request(uuid, uuid, text)
to authenticated;

-- ─── A deletion by hand waits as well ───────────────────────────────────────

-- As migration 0026 wrote it, with one more refusal: a run in which somebody
-- has asked for their data, or was refused it in the last 30 days, is not
-- deleted by hand either. What was refused has to be there if the refusal is
-- taken further.
create or replace function api.delete_cycle(ws uuid, cycle_id uuid, confirm_name text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
  v_bytes bigint;
  v_assignments bigint;
  v_hold jsonb;
begin
  v_actor := app.actor(ws, 'SUPER_ADMIN', true);
  v_cycle := app.cycle_in(ws, cycle_id, 'update');
  if v_cycle.status not in ('DRAFT', 'CLOSED') then
    perform app.refuse(
      'CYCLE_TRANSITION_NOT_ALLOWED', 'Only a draft or a closed run can be deleted.',
      jsonb_build_object('status', v_cycle.status)
    );
  end if;
  if confirm_name is distinct from v_cycle.name then
    perform app.invalid('confirmName', 'Type the name of the run exactly to delete it.');
  end if;
  perform app.lock_usage(ws);
  v_hold := app.hold_of(ws, v_cycle.id);
  if v_hold is not null then
    perform app.refuse(
      'CONFLICT',
      'Somebody in this run has a request about their data that is open or was refused in the last 30 days. It cannot be deleted until then.',
      v_hold
    );
  end if;
  v_bytes := app.cycle_bytes(v_cycle);
  select count(*) into v_assignments from app.assignments a where a.cycle_id = v_cycle.id;
  delete from app.cycles c where c.id = v_cycle.id;
  perform app.credit(ws, v_bytes);
  perform app.audit(
    ws, v_actor.id, 'CYCLE_DELETED', 'CYCLE', v_cycle.id, v_cycle.name,
    jsonb_build_object(
      'status', v_cycle.status, 'assignments', v_assignments, 'bytesGivenBack', v_bytes
    ),
    'always'
  );
  return app.ok(jsonb_build_object('bytesGivenBack', v_bytes));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'delete_cycle');
end
$$;

comment on function api.delete_cycle(uuid, uuid, text) is
  'Deletes a draft or a closed run with everything of it, answers included, and gives its bytes back. The name must be typed. Refused while somebody in the run has a request about their data open, or refused in the last 30 days.';

-- As migration 0011 wrote it, with the same refusal for the organisation.
create or replace function api.delete_workspace(ws uuid, confirm_name text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_name text;
  v_hold jsonb;
begin
  v_actor := app.actor(ws, 'SUPER_ADMIN', true);
  select w.name into v_name from app.workspaces w where w.id = ws;
  if confirm_name is null or octet_length(confirm_name) > 400 or btrim(confirm_name) <> v_name then
    perform app.refuse(
      'VALIDATION_FAILED', 'Type the name of the workspace exactly to delete it.',
      jsonb_build_object('fields', jsonb_build_array(jsonb_build_object(
        'path', 'confirmName', 'message', 'Must be the name of the workspace.'
      )))
    );
  end if;
  perform app.lock_usage(ws);
  v_hold := app.hold_of(ws);
  if v_hold is not null then
    perform app.refuse(
      'CONFLICT',
      'A member has a request about their data that is open or was refused in the last 30 days. The organisation cannot be deleted until then.',
      v_hold
    );
  end if;
  perform app.drop_workspace(ws, 'DELETED_BY_OWNER');
  return app.ok(jsonb_build_object('deleted', true));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'delete_workspace');
end
$$;

comment on function api.delete_workspace(uuid, text) is
  'Deletes the workspace and everything in it. The name must be typed. Refused while a member has a request about their data open, or refused in the last 30 days.';
