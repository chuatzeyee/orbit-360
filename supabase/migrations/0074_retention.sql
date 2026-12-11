-- Orbit platform, migration 0074: nothing is kept for ever.
--
-- Each organisation keeps a closed run for the period it chose (6, 12, 24 or
-- 36 months; migration 0071). Past it, the run is deleted with everything of
-- it: reviewees, assignments, answers, results. This migration brings the
-- deletion (app.retire_due) and what sets it off.
--
-- What sets it off is ordinary use. The free plan of the host has no worker
-- of Orbit's own, and a project nobody uses is paused by the host and runs
-- nothing at all. So: when anybody signs in (session) or an administrator
-- opens the dashboard (admin_home), and the last sweep was more than an hour
-- ago, one sweep runs, of a few runs at most. A service nobody uses deletes
-- nothing until somebody does, or until the operator runs
-- select app.retire_due(50) by hand. That is stated, not hidden.
--
-- The sweep is not run from the gate: it takes the usage lock of each
-- organisation it deletes from, and a function that then wanted a run's lock
-- in the same transaction would have them in the wrong order. session and
-- admin_home take no lock after it.
--
-- Also swept, a few at a time:
--
--   * a request closed longer ago than the period (never one still holding
--     a deletion);
--   * a person deactivated for longer than the period, and an invitation
--     nobody accepted in 180 days, where the person is in no run, reviewee
--     or reviewer, and has no request: the row stays (others point at it)
--     and is emptied of the name, the address, the title and the place in
--     the organisation.
--
-- Nothing of an organisation is deleted while one of its members has a
-- request open, or within 30 days of one being refused.
--
-- What is deleted is gone from the tables. Whether the host keeps backups
-- that still hold it is the host's matter and is said in the README.

alter table app.platform_settings add column retention_swept_at timestamptz null;
alter table app.people add column forgotten_at timestamptz null;

comment on column app.platform_settings.retention_swept_at is
  'When ordinary traffic last set off the retention sweep. At most once an hour.';
comment on column app.people.forgotten_at is
  'When the sweep emptied this row of its name, address, title and place. Null for everybody else.';

-- The trail is never changed, with one exception that this migration makes:
-- when a person is forgotten, the rows of their organisation that name them
-- lose their label and their facts. Nothing else of a row can change, no row
-- is removed, and only app.retire_due opens the way, for the length of its
-- own statement.
create or replace function app.audit_logs_frozen() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE'
    and old.workspace_id is not null
    and not exists (select 1 from app.workspaces w where w.id = old.workspace_id)
  then
    -- The cascade from the deletion of its workspace: the one way a row goes.
    return old;
  end if;
  if tg_op = 'UPDATE'
    and old.workspace_id is not null
    and nullif(current_setting('app.forgetting', true), '') is not null
    and new.entity_label is null and new.facts = '{}'::jsonb
    and (to_jsonb(new) - 'entity_label' - 'facts') = (to_jsonb(old) - 'entity_label' - 'facts')
  then
    return new;
  end if;
  raise exception 'The audit trail is never changed (% on app.audit_logs).', tg_op
    using errcode = 'ORBAU';
end
$$;

create function app.audit_system(
  ws uuid,
  action text,
  entity_type text,
  entity_id uuid,
  entity_label text,
  facts jsonb default null
) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_facts jsonb := app.fit_facts(facts);
  v_seq int;
begin
  -- As app.audit, but for something Orbit did by itself: no person and no
  -- account stand behind it, least of all whoever happened to make the call
  -- that set it off. Never refused for bytes.
  perform app.charge(ws, app.cost('audit') + octet_length(v_facts::text), 'always');
  update app.workspace_usage u
  set audit_seq = u.audit_seq + 1
  where u.workspace_id = ws
  returning u.audit_seq into v_seq;
  insert into app.audit_logs (
    workspace_id, seq, actor_person_id, actor_user_id,
    action, entity_type, entity_id, entity_label, facts
  ) values (
    ws, v_seq, null, null, action, entity_type, entity_id::text, left(entity_label, 200), v_facts
  );
end
$$;

comment on function app.audit_system(uuid, text, text, uuid, text, jsonb) is
  'Writes one audit row of a workspace for something done by Orbit itself, with no actor.';

create function app.retire_due(most int default 3) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_most int := least(greatest(coalesce(most, 3), 0), 50);
  v_cycle app.cycles;
  v_request app.data_requests;
  v_person app.people;
  v_bytes bigint;
  v_assignments bigint;
  v_cycles int := 0;
  v_requests int := 0;
  v_people int := 0;
begin
  -- 1. Closed runs past their organisation's period, the oldest first. A run
  --    another call holds is left for the next sweep. Lock order as
  --    everywhere: the run's row, then the usage row.
  for v_cycle in
    select c.* from app.cycles c
    where c.status in ('CLOSED', 'ARCHIVED')
      and c.closed_at + make_interval(months => app.cycle_retention(c)) < now()
      and app.hold_of(c.workspace_id, c.id) is null
    order by c.closed_at, c.id
    limit v_most
    for update of c skip locked
  loop
    perform app.lock_usage(v_cycle.workspace_id);
    v_bytes := app.cycle_bytes(v_cycle);
    select count(*) into v_assignments from app.assignments a where a.cycle_id = v_cycle.id;
    delete from app.cycles c where c.id = v_cycle.id;
    perform app.credit(v_cycle.workspace_id, v_bytes);
    perform app.audit_system(
      v_cycle.workspace_id, 'CYCLE_RETIRED', 'CYCLE', v_cycle.id, v_cycle.name,
      jsonb_build_object(
        'closedAt', app.iso(v_cycle.closed_at),
        'retentionMonths', app.cycle_retention(v_cycle),
        'assignments', v_assignments, 'bytesGivenBack', v_bytes
      )
    );
    v_cycles := v_cycles + 1;
  end loop;

  -- 2. Requests closed longer ago than the period.
  for v_request in
    select q.* from app.data_requests q
    where q.status <> 'OPEN'
      and q.closed_at + make_interval(months => app.retention_months(q.workspace_id)) < now()
      and (q.keep_until is null or q.keep_until < app.today())
    order by q.closed_at, q.id
    limit 20
    for update of q skip locked
  loop
    perform app.lock_usage(v_request.workspace_id);
    delete from app.data_requests q where q.id = v_request.id;
    perform app.credit(v_request.workspace_id, app.request_bytes(v_request));
    v_requests := v_requests + 1;
  end loop;

  -- 3. People who are in nothing any more: deactivated for longer than the
  --    period, or invited 180 days ago and never joined. updated_at moves
  --    with every change to a person, so this is never early.
  for v_person in
    select p.* from app.people p
    where p.forgotten_at is null
      and (
        (not p.is_active
          and p.updated_at < now() - make_interval(months => app.retention_months(p.workspace_id)))
        or (p.is_active and p.user_id is null
          and p.created_at < now() - interval '180 days'
          and p.updated_at < now() - interval '180 days')
      )
      and not exists (
        select 1 from app.cycle_ratees r
        where r.workspace_id = p.workspace_id
          and (r.person_id = p.id or r.manager_at_close = p.id)
      )
      and not exists (
        select 1 from app.assignments a
        where a.workspace_id = p.workspace_id and a.rater_id = p.id
      )
      and not exists (
        select 1 from app.data_requests q
        where q.workspace_id = p.workspace_id and q.person_id = p.id
      )
      and not app.deletion_held(p.workspace_id)
    order by p.updated_at, p.id
    limit 20
    for update of p skip locked
  loop
    perform app.lock_usage(v_person.workspace_id);
    delete from app.declined_invitations d where d.person_id = v_person.id;
    update app.people p
    set username = 'removed-' || replace(p.id::text, '-', ''),
        email = 'removed-' || replace(p.id::text, '-', '') || '@removed.invalid',
        display_name = 'Former member',
        job_title = null, manager_id = null,
        division_id = null, branch_id = null, unit_id = null,
        user_id = null, is_active = false,
        forgotten_at = app.now_ms(),
        updated_at = greatest(app.now_ms(), p.updated_at + interval '1 millisecond')
    where p.id = v_person.id;
    -- The trail of the organisation is emptied of them as well: the rows
    -- about the person keep what was done and when, and lose the label and
    -- the facts, which is where a name, a username or an address was written.
    perform set_config('app.forgetting', v_person.id::text, true);
    with emptied as (
      select a.id, octet_length(a.facts::text) as bytes
      from app.audit_logs a
      where a.workspace_id = v_person.workspace_id
        and (
          a.entity_id = v_person.id::text
          or a.entity_label in (v_person.display_name, v_person.username, v_person.email)
          or position(lower(v_person.email) in lower(a.facts::text)) > 0
          or position(v_person.username in a.facts::text) > 0
          or position(to_jsonb(v_person.display_name)::text in a.facts::text) > 0
        )
    ), done as (
      update app.audit_logs a
      set entity_label = null, facts = '{}'::jsonb
      from emptied e where a.id = e.id
      returning e.bytes
    )
    select coalesce(sum(d.bytes - octet_length('{}')), 0) into v_bytes from done d;
    perform set_config('app.forgetting', '', true);
    perform app.credit(v_person.workspace_id, v_bytes);
    -- The row of the trail says that it happened, and holds no name.
    perform app.audit_system(
      v_person.workspace_id, 'PERSON_FORGOTTEN', 'USER', v_person.id, null,
      jsonb_build_object(
        'reason', case when v_person.is_active then 'NEVER_JOINED' else 'DEACTIVATED' end
      )
    );
    v_people := v_people + 1;
  end loop;

  return jsonb_build_object('cycles', v_cycles, 'requests', v_requests, 'people', v_people);
end
$$;

comment on function app.retire_due(integer) is
  'Deletes closed runs past their organisation''s period (at most the number given, 3 unless said, never over 50), requests closed longer ago than the period, and empties the rows of people who are in nothing any more. Leaves alone a run in which somebody has a request open or refused in the last 30 days, and forgets nobody of an organisation with such a request. A person forgotten is also taken out of the labels and facts of the organisation''s trail. Answers with the three counts. Run by ordinary traffic once an hour, and by the operator at will.';

create or replace function app.sweep_if_due() returns void
language plpgsql
set search_path = ''
as $$
begin
  -- At most once an hour, never two at once, never while read-only. A call
  -- that finds the settings row held (a registration in progress, another
  -- sweep) leaves it for the next.
  perform 1 from app.platform_settings s
  where s.id and not s.read_only
    and (s.retention_swept_at is null or s.retention_swept_at < now() - interval '1 hour')
  for update skip locked;
  if not found then
    return;
  end if;
  update app.platform_settings s set retention_swept_at = now() where s.id;
  begin
    perform app.retire_due(3);
  exception when others then
    -- A sweep that fails must not fail the call that set it off. It is
    -- written where the operator looks.
    insert into app.faults (function_name, sqlstate, message)
    values ('retire_due', sqlstate, left(sqlerrm, 500));
  end;
end
$$;

comment on function app.sweep_if_due() is
  'Runs the retention sweep if the last one was more than an hour ago. Called by session and admin_home.';

create function app.retention_watch() returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'sweptAt', (select app.iso(s.retention_swept_at) from app.platform_settings s where s.id),
    -- Closed runs past their period that the next sweeps will delete.
    'due', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'slug', w.slug, 'cycleId', c.id, 'closedAt', app.iso(c.closed_at),
        'deleteOn', app.delete_on(c), 'held', app.hold_of(w.id, c.id) is not null
      ) order by c.closed_at, c.id), '[]'::jsonb)
      from app.cycles c join app.workspaces w on w.id = c.workspace_id
      where c.status in ('CLOSED', 'ARCHIVED')
        and c.closed_at + make_interval(months => app.cycle_retention(c)) < now()
    ),
    -- Organisations whose deletions wait for a request.
    'held', (
      select coalesce(jsonb_agg(w.slug order by w.slug), '[]'::jsonb)
      from app.workspaces w where app.deletion_held(w.id)
    ),
    -- Runs still in progress more than a year after their end date: nothing
    -- deletes those, because nobody closed them.
    'neverClosed', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'slug', w.slug, 'cycleId', c.id, 'endDate', c.end_date
      ) order by c.end_date, c.id), '[]'::jsonb)
      from app.cycles c join app.workspaces w on w.id = c.workspace_id
      where c.status = 'ACTIVE' and c.end_date < app.today() - 365
    ),
    'requestsOverdue', (
      select count(*) from app.data_requests q where q.status = 'OPEN' and q.due_on < app.today()
    )
  )
$$;

comment on function app.retention_watch() is
  'Operator: when traffic last swept, the closed runs past their period (and whether a request holds them), the organisations on hold, the runs in progress a year past their end date, and how many requests are overdue. Addresses and identifiers only, no name.';

-- ─── admin_home counts the requests and sets off the sweep ─────────────────

create or replace function api.admin_home(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_plan app.plans;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  perform app.sweep_if_due();
  v_plan := app.plan_of(ws);
  return app.ok(jsonb_build_object(
    'today', app.today(),
    'people', (
      select jsonb_build_object(
        'total', count(*),
        'active', count(*) filter (where p.is_active),
        'pending', count(*) filter (where p.is_active and p.user_id is null)
      )
      from app.people p where p.workspace_id = ws
    ),
    'surveys', (
      select jsonb_build_object(
        'total', count(*),
        'published', count(*) filter (where s.status = 'PUBLISHED'),
        'withDraft', count(*) filter (where s.draft is not null)
      )
      from app.surveys s where s.workspace_id = ws
    ),
    'cycles', (
      select coalesce(jsonb_agg(app.cycle_summary(c) order by c.created_at desc, c.id), '[]'::jsonb)
      from app.cycles c where c.workspace_id = ws and c.status <> 'ARCHIVED'
    ),
    'storage', (
      select jsonb_build_object(
        'usedBytes', u.used_bytes, 'reservedBytes', u.reserved_bytes,
        'budgetBytes', v_plan.budget_bytes
      )
      from app.workspace_usage u where u.workspace_id = ws
    ),
    -- Requests members have made that wait for an answer, and how many of
    -- them are past the day it was due.
    'openDataRequests', (
      select count(*) from app.data_requests q where q.workspace_id = ws and q.status = 'OPEN'
    ),
    'overdueDataRequests', (
      select count(*) from app.data_requests q
      where q.workspace_id = ws and q.status = 'OPEN' and q.due_on < app.today()
    )
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'admin_home');
end
$$;

comment on function api.admin_home(uuid) is
  'What the administrators'' home page folds: counts of people and questionnaires, each run with its dates and counts, the storage used, and how many requests of members wait for an answer. Counts and dates only.';

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function api.admin_home(uuid) from public, anon, authenticated;
grant execute on function api.admin_home(uuid) to authenticated;
