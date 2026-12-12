-- Orbit platform, migration 0081: who switches the coach on, and when.
--
-- The operator's switch (migration 0080) is the first of four. The others:
--
--   * the operator allows an organisation (app.coach_allow), or opens the
--     coach to all (app.coach_open_to_all);
--   * a super administrator of the organisation switches it on, and names the
--     support contact a reader in distress is shown. Off takes effect at
--     once, for every run;
--   * a run says its reports may be talked through with the coach. That is
--     chosen while the run is a draft and never changes after: reviewers are
--     told in the run's notice before they write, and answers given under one
--     notice are not sent somewhere the notice did not name. What they are
--     told (the provider, where it processes, what it keeps) is written on
--     the run when it starts; if the operator later names another provider,
--     other places or another sentence, the coach is not offered for that
--     run. Super administrators alone choose it.
--
-- The audit trail records the switches and nothing else: never a count of
-- tokens, never who opened the coach.

create table app.workspace_coach (
  workspace_id uuid primary key references app.workspaces (id) on delete cascade,
  allowed boolean not null default false,
  switched_on boolean not null default false,
  support_contact text null check (
    support_contact is null
    or (char_length(support_contact) between 1 and 200 and support_contact = btrim(support_contact)
        and app.plain_name(support_contact))
  ),
  switched_by uuid null,
  switched_at timestamptz null,
  edit_counter int not null default 0 check (edit_counter >= 0),
  foreign key (workspace_id, switched_by) references app.people (workspace_id, id),
  -- nobody is offered the coach without somebody to turn to
  check (not switched_on or support_contact is not null)
);
alter table app.workspace_coach enable row level security;

comment on table app.workspace_coach is
  'The coach in one organisation: whether the operator allows it, whether a super administrator has switched it on, and whom a reader in distress is pointed to. An organisation with no row has none of the three.';

alter table app.cycles add column coach boolean not null default false;

comment on column app.cycles.coach is
  'Whether the reports of this run may be talked through with the AI coach. Chosen in draft, fixed once the run starts.';

alter table app.cycles add column coach_told jsonb null check (
  coach_told is null or (
    coach and jsonb_typeof(coach_told) = 'object'
    and coach_told ? 'provider' and coach_told ? 'providerName'
    and coach_told ? 'providerPlaces' and coach_told ? 'retentionLine'
  )
);

comment on column app.cycles.coach_told is
  'What the reviewers of a run with the coach were told when it started: the provider, its name, where it processes and the sentence on what it keeps. Written once, at the start, and never changed. The coach is offered for the run only while the operator''s row still says the same.';

create function app.coach_available(ws uuid) returns boolean
language sql stable
set search_path = ''
as $$
  -- The operator's part: the service is on, and this organisation may use it.
  select app.coach_ready(c) and (
    c.open_to_all
    or exists (select 1 from app.workspace_coach w where w.workspace_id = ws and w.allowed)
  )
  from app.coach_config c where c.id
$$;

create function app.coach_on(ws uuid) returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce(app.coach_available(ws), false) and exists (
    select 1 from app.workspace_coach w where w.workspace_id = ws and w.switched_on
  )
$$;

comment on function app.coach_on(uuid) is
  'Whether the coach is on for an organisation today: the operator''s switch, the operator''s leave for this organisation, and its own super administrator''s switch.';

create function app.cycles_coach_frozen() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.status <> 'DRAFT'
    and (new.coach is distinct from old.coach or new.coach_told is distinct from old.coach_told)
  then
    raise exception 'Whether a run''s reports may go to the coach, and to whom, is fixed once it has started.'
      using errcode = 'ORBCC';
  end if;
  if tg_op = 'INSERT' or new.status = 'DRAFT' then
    -- A draft has told nobody anything yet.
    new.coach_told := null;
  elsif old.status = 'DRAFT' then
    -- The run starts. What its notice says of the coach from now on is
    -- written down here, once. A run that starts while the coach is off for
    -- the organisation starts without it: its reviewers are told nothing of
    -- a coach, so no answer of theirs goes to one.
    if new.coach and app.coach_on(new.workspace_id) then
      select jsonb_build_object(
        'provider', k.provider,
        'providerName', k.provider_name,
        'providerPlaces', k.provider_places,
        'retentionLine', k.retention_line
      ) into new.coach_told
      from app.coach_config k where k.id;
    else
      new.coach := false;
      new.coach_told := null;
    end if;
  end if;
  if new.coach and (tg_op = 'INSERT' or not old.coach) then
    if new.status <> 'DRAFT' then
      raise exception 'The coach is chosen for a run while it is a draft.'
        using errcode = 'ORBCC';
    end if;
    if not app.coach_on(new.workspace_id) then
      raise exception 'The coach is not switched on for this organisation.'
        using errcode = 'ORBCC';
    end if;
  end if;
  return new;
end
$$;

create trigger cycles_coach_frozen
  before insert or update on app.cycles
  for each row execute function app.cycles_coach_frozen();

-- ─── The audit trail learns the switches ────────────────────────────────────

do $$
declare
  v_definition text;
begin
  select pg_get_constraintdef(k.oid) into strict v_definition
  from pg_constraint k
  where k.conrelid = 'app.audit_logs'::regclass and k.conname = 'audit_logs_actions';
  alter table app.audit_logs drop constraint audit_logs_actions;
  execute format(
    'alter table app.audit_logs add constraint audit_logs_actions %s',
    replace(
      v_definition, '''PERSON_FORGOTTEN''::text',
      '''PERSON_FORGOTTEN''::text, ''COACH_ALLOWED''::text, ''COACH_SWITCHED_ON''::text, '
      || '''COACH_SWITCHED_OFF''::text, ''CYCLE_COACH_SET''::text'
    )
  );
  if not exists (
    select 1 from pg_constraint k
    where k.conrelid = 'app.audit_logs'::regclass and k.conname = 'audit_logs_actions'
      and pg_get_constraintdef(k.oid) like '%CYCLE_COACH_SET%'
      and pg_get_constraintdef(k.oid) like '%SIGN_IN_SUCCEEDED%'
  ) then
    raise exception 'The closed list of the audit trail was not extended.';
  end if;
end
$$;

-- ─── The operator allows an organisation ────────────────────────────────────

create function app.coach_allow(ws uuid, allow boolean) returns void
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from app.workspaces w where w.id = ws) then
    raise exception 'No such workspace.';
  end if;
  perform app.lock_usage(ws);
  insert into app.workspace_coach as c (workspace_id, allowed)
  values (ws, coalesce(allow, false))
  on conflict (workspace_id) do update set allowed = excluded.allowed;
  perform app.audit(
    ws, null, 'COACH_ALLOWED', 'WORKSPACE', ws, null,
    jsonb_build_object('allowed', coalesce(allow, false)), 'always'
  );
  perform app.platform_audit(
    'WORKSPACE_COACH_ALLOWED', 'WORKSPACE', ws, null,
    jsonb_build_object('allowed', coalesce(allow, false))
  );
end
$$;

comment on function app.coach_allow(uuid, boolean) is
  'Operator: lets an organisation switch the coach on, or takes that leave back, which turns the coach off for it at once. The organisation''s own trail says so.';

-- ─── What a super administrator reads and sets ──────────────────────────────

create function app.coach_settings_json(ws uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'available', coalesce(app.coach_available(ws), false),
    'allowed', c.open_to_all or coalesce(w.allowed, false),
    'on', coalesce(w.switched_on, false),
    'supportContact', w.support_contact,
    -- The provider is named only where the coach could be switched on: the
    -- sentence beside the switch must be true on the day it is read.
    'providerName', case when app.coach_available(ws) then c.provider_name end,
    'providerPlaces', case when app.coach_available(ws) then c.provider_places end,
    'retentionLine', case when app.coach_available(ws) then c.retention_line end,
    'editCounter', coalesce(w.edit_counter, 0)
  )
  from app.coach_config c
  left join app.workspace_coach w on w.workspace_id = ws
  where c.id
$$;

create function api.coach_settings(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'SUPER_ADMIN');
  return app.ok(app.coach_settings_json(ws));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'coach_settings');
end
$$;

comment on function api.coach_settings(uuid) is
  'The coach in this organisation: whether the operator makes it available, whether it is switched on, the support contact, and the provider''s name, places and what it keeps for the sentence beside the switch. Super administrators only.';

create function api.save_coach_settings(ws uuid, body text, edit_counter int) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_body jsonb;
  v_on boolean;
  v_contact text;
  v_row app.workspace_coach;
begin
  v_actor := app.actor(ws, 'SUPER_ADMIN', true);
  v_body := app.json_object(body, 2000, array['on', 'supportContact']);
  if jsonb_typeof(v_body -> 'on') is distinct from 'boolean' then
    perform app.invalid('on', 'Must be true or false.');
  end if;
  v_on := (v_body ->> 'on')::boolean;
  v_contact := app.text_of(v_body, 'supportContact', 200, false);
  if v_contact is not null and not app.plain_name(v_contact) then
    perform app.invalid('supportContact', 'Must be visible characters on one line.');
  end if;
  if v_on and v_contact is null then
    perform app.invalid('supportContact', 'Name a person or a helpline a reader can turn to.');
  end if;
  perform app.lock_usage(ws);
  insert into app.workspace_coach (workspace_id) values (ws) on conflict do nothing;
  select w.* into v_row from app.workspace_coach w where w.workspace_id = ws for update;
  if save_coach_settings.edit_counter is distinct from v_row.edit_counter then
    perform app.refuse(
      'CONFLICT', 'Someone else changed this a moment ago. Read it again.',
      jsonb_build_object('reason', 'STALE', 'editCounter', v_row.edit_counter)
    );
  end if;
  -- On needs the operator's part. Off is always possible.
  if v_on and not v_row.switched_on and not coalesce(app.coach_available(ws), false) then
    perform app.refuse('COACH_OFF', 'The coach is not available to this organisation.');
  end if;
  update app.workspace_coach w
  set switched_on = v_on, support_contact = v_contact,
      switched_by = case when v_on is distinct from v_row.switched_on then v_actor.id else w.switched_by end,
      switched_at = case when v_on is distinct from v_row.switched_on then app.now_ms() else w.switched_at end,
      edit_counter = w.edit_counter + 1
  where w.workspace_id = ws;
  if v_on is distinct from v_row.switched_on then
    perform app.audit(
      ws, v_actor.id, case when v_on then 'COACH_SWITCHED_ON' else 'COACH_SWITCHED_OFF' end,
      'WORKSPACE', ws, null, null, 'light'
    );
  end if;
  return app.ok(app.coach_settings_json(ws));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'save_coach_settings');
end
$$;

comment on function api.save_coach_settings(uuid, text, integer) is
  'Switches the coach on or off for the organisation and names the support contact shown to a reader in distress. On needs a contact and the operator''s leave; off takes effect at once for every run. Super administrators only.';

-- ─── A run says whether its reports may go to the coach ─────────────────────

alter function app.cycle_summary(app.cycles) rename to cycle_summary_purpose;

create function app.cycle_summary(c app.cycles) returns jsonb
language sql stable
set search_path = ''
as $$
  select app.cycle_summary_purpose(c) || jsonb_build_object('coach', c.coach)
$$;

create function api.set_cycle_coach(ws uuid, cycle_id uuid, coach boolean) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
begin
  -- The same people who switch the coach on for the organisation: sending
  -- feedback to a model provider is not an HR administrator's to choose.
  v_actor := app.actor(ws, 'SUPER_ADMIN', true);
  if coach is null then
    perform app.invalid('coach', 'Must be true or false.');
  end if;
  v_cycle := app.cycle_in(ws, cycle_id, 'update');
  perform app.cycle_must_be_draft(v_cycle);
  if coach and not app.coach_on(ws) then
    perform app.refuse('COACH_OFF', 'The coach is not switched on for this organisation.');
  end if;
  if v_cycle.coach is distinct from coach then
    perform app.lock_usage(ws);
    update app.cycles c set coach = set_cycle_coach.coach where c.id = v_cycle.id;
    perform app.audit(
      ws, v_actor.id, 'CYCLE_COACH_SET', 'CYCLE', v_cycle.id, v_cycle.name,
      jsonb_build_object('coach', coach), 'light'
    );
    select c.* into v_cycle from app.cycles c where c.id = v_cycle.id;
  end if;
  return app.ok(app.cycle_detail(v_cycle));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'set_cycle_coach');
end
$$;

comment on function api.set_cycle_coach(uuid, uuid, boolean) is
  'Says whether the reports of a draft run may be talked through with the AI coach. Only where the organisation has the coach switched on, and fixed once the run starts. Super administrators only.';

-- create_cycle as it stands moves to app, out of reach of the browser, under
-- its own name (its body names its arguments by it); the new one in api
-- takes `coach` out of the body, lets the old one make the run, and sets the
-- flag in the same transaction. A refusal of the flag undoes the run with it.
-- cycle_notice and my_assignment are extended the same way further down.
alter function api.create_cycle(uuid, text) set schema app;
revoke all on function app.create_cycle(uuid, text) from public, anon, authenticated;

create function api.create_cycle(ws uuid, body text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_body jsonb;
  v_coach boolean := false;
  v_answer jsonb;
  v_cycle app.cycles;
begin
  begin
    v_body := body::jsonb;
  exception when others then
    v_body := null;
  end;
  if jsonb_typeof(v_body) = 'object' and v_body ? 'coach' then
    if jsonb_typeof(v_body -> 'coach') is distinct from 'boolean' then
      perform app.invalid('coach', 'Must be true or false.');
    end if;
    v_coach := (v_body ->> 'coach')::boolean;
    v_answer := app.create_cycle(ws, (v_body - 'coach')::text);
  else
    v_answer := app.create_cycle(ws, body);
  end if;
  if not v_coach or v_answer ? 'code' or app.uuid_or_null(v_answer ->> 'id') is null then
    return v_answer;
  end if;
  -- The run is anybody's to make who may make runs; the coach is a super
  -- administrator's to choose. A refusal here undoes the run with it.
  perform app.actor(ws, 'SUPER_ADMIN', true);
  if not app.coach_on(ws) then
    perform app.refuse('COACH_OFF', 'The coach is not switched on for this organisation.');
  end if;
  update app.cycles c set coach = true
  where c.workspace_id = ws and c.id = (v_answer ->> 'id')::uuid
  returning c.* into v_cycle;
  perform app.audit(
    ws, v_cycle.created_by, 'CYCLE_COACH_SET', 'CYCLE', v_cycle.id, v_cycle.name,
    jsonb_build_object('coach', true), 'light'
  );
  return v_answer || jsonb_build_object('coach', true);
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'create_cycle');
end
$$;

comment on function api.create_cycle(uuid, text) is
  'A new run, as a draft, bound to a questionnaire version on offer and to the Reel, the default report design. May say its purpose, and, from a super administrator, whether its reports may go to the AI coach where the organisation has it switched on.';

-- ─── Reviewers are told before they write ───────────────────────────────────

create function app.coach_notice(c app.cycles) returns jsonb
language sql stable
set search_path = ''
as $$
  -- What the notice of a run says of the coach: the provider's name, where
  -- it processes and what it keeps. A draft says what the operator's row
  -- says today; a run that has started says what was written on it at the
  -- start, whatever the operator has changed since. Null where the run's
  -- reports never go to the coach.
  select case
    when not c.coach then null
    when c.status = 'DRAFT' then (
      select jsonb_build_object(
        'providerName', k.provider_name,
        'providerPlaces', k.provider_places,
        'retentionLine', k.retention_line
      )
      from app.coach_config k where k.id
    )
    else c.coach_told - 'provider'
  end
$$;

alter function api.cycle_notice(uuid, uuid) set schema app;
revoke all on function app.cycle_notice(uuid, uuid) from public, anon, authenticated;

create function api.cycle_notice(ws uuid, cycle_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_answer jsonb;
  v_cycle app.cycles;
begin
  -- The notice as migration 0072 wrote it decides who reads it. Only an
  -- answer that is a notice gains the coach's part.
  v_answer := app.cycle_notice(ws, cycle_id);
  if v_answer ? 'code' or not v_answer ? 'cycleId' then
    return v_answer;
  end if;
  select c.* into v_cycle from app.cycles c
  where c.workspace_id = ws and c.id = cycle_notice.cycle_id;
  return v_answer || jsonb_build_object('coach', app.coach_notice(v_cycle));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'cycle_notice');
end
$$;

comment on function api.cycle_notice(uuid, uuid) is
  'The facts of a run''s notice, for the page to put into words: what the feedback is for, which groups answer and the least number shown together, how long it is kept, whom to ask, when the caller saw it, and, where the run''s reports may go to the AI coach, the provider it is sent to. For the run''s reviewers and reviewees once it has started, and for administrators.';

alter function api.my_assignment(uuid, uuid) set schema app;
revoke all on function app.my_assignment(uuid, uuid) from public, anon, authenticated;

create function api.my_assignment(ws uuid, assignment_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_answer jsonb;
  v_cycle app.cycles;
begin
  v_answer := app.my_assignment(ws, assignment_id);
  if v_answer ? 'code' or not v_answer ? 'cycle' then
    return v_answer;
  end if;
  select c.* into v_cycle from app.cycles c
  where c.workspace_id = ws and c.id = app.uuid_or_null(v_answer -> 'cycle' ->> 'id');
  return v_answer || jsonb_build_object('coach', app.coach_notice(v_cycle));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'my_assignment');
end
$$;

comment on function api.my_assignment(uuid, uuid) is
  'One of the caller''s reviews with the answers saved so far, and, where the run''s reports may go to the AI coach, the provider named in its notice. The first opening binds the review to the caller''s Google account for good.';

-- ─── The meter ──────────────────────────────────────────────────────────────

create function api.coach_meter(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_config app.coach_config;
  v_tokens bigint;
  v_readers int;
  v_band int;
begin
  v_actor := app.actor(ws, 'SUPER_ADMIN');
  perform app.coach_sweep();
  select c.* into v_config from app.coach_config c where c.id;
  select coalesce(sum(d.tokens), 0) into v_tokens from app.coach_org_days d
  where d.workspace_id = ws and d.day = app.today() - 1;
  -- How many people are likely to have opened the coach yesterday: those
  -- whose report, in a run that has it, was released within the last 30
  -- days. A report released long ago does not hide the one reader whose
  -- report came out this week. With fewer than three, any use at all would
  -- say who, so nothing is shown.
  select count(distinct r.person_id) into v_readers
  from app.cycle_ratees r
  join app.cycles c on c.id = r.cycle_id
  where r.workspace_id = ws and c.coach and c.coach_told is not null and c.results_released
    and c.status in ('CLOSED', 'ARCHIVED')
    and c.results_release_changed_at > now() - interval '30 days';
  if v_readers >= 3 then
    v_band := case
      when v_tokens <= 0 or v_config.org_tokens_per_day <= 0 then 0
      else least(4, ceil(v_tokens * 4.0 / v_config.org_tokens_per_day)::int)
    end;
  end if;
  return app.ok(jsonb_build_object(
    'day', app.today() - 1,
    'band', v_band,
    'serviceLimitReached', coalesce((
      select d.limit_reached from app.coach_days d where d.day = app.today() - 1
    ), false)
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'coach_meter');
end
$$;

comment on function api.coach_meter(uuid) is
  'Yesterday''s use of the coach by the organisation, as a band from 0 to 4 quarters of its daily ceiling, and whether the whole service reached its limit yesterday. Never today, never a count, never a person; no band at all unless at least three people had a report released to them in the last 30 days in a run with the coach. Super administrators only.';

-- ─── Ordinary traffic sweeps the coach's counters too ───────────────────────

create or replace function app.sweep_if_due() returns void
language plpgsql
set search_path = ''
as $$
begin
  -- The coach's counters first, on every call: a few deletes by key. They
  -- must not wait for the next reader of the coach, who may never come.
  begin
    if not (select s.read_only from app.platform_settings s where s.id) then
      perform app.coach_sweep();
    end if;
  exception when others then
    insert into app.faults (function_name, sqlstate, message)
    values ('coach_sweep', sqlstate, left(sqlerrm, 500));
  end;
  -- Then the retention sweep as migration 0074 wrote it: at most once an
  -- hour, never two at once, never while read-only. A call that finds the
  -- settings row held (a registration in progress, another sweep) leaves
  -- it for the next.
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
  'Deletes what the coach''s counters no longer need, on every call, and runs the retention sweep if the last one was more than an hour ago. Called by session and admin_home.';

insert into app.function_kinds (name, kind, max_body_bytes) values
  ('coach_settings', 'read', 8000),
  ('save_coach_settings', 'write', 8000),
  ('set_cycle_coach', 'write', 8000),
  ('coach_meter', 'read', 8000);

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function
  api.coach_settings(uuid),
  api.save_coach_settings(uuid, text, integer),
  api.set_cycle_coach(uuid, uuid, boolean),
  api.create_cycle(uuid, text),
  api.cycle_notice(uuid, uuid),
  api.my_assignment(uuid, uuid),
  api.coach_meter(uuid)
from public, anon, authenticated;

grant execute on function
  api.coach_settings(uuid),
  api.save_coach_settings(uuid, text, integer),
  api.set_cycle_coach(uuid, uuid, boolean),
  api.create_cycle(uuid, text),
  api.cycle_notice(uuid, uuid),
  api.my_assignment(uuid, uuid),
  api.coach_meter(uuid)
to authenticated;
