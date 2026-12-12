-- Orbit platform, migration 0082: what the coach's Edge Function calls.
--
-- The function holds a provider key and nothing of the database's: it calls
-- these functions through the Data API with the reader's own token, so each
-- runs as that person and gives what that person may have.
--
--   my_report_cells   the caller's OWN released report and nobody else's.
--                     api.report_cells also serves the manager recorded at
--                     close and administrators; this door does not, so that
--                     no employer can hold a coaching conversation about a
--                     worker;
--   coach_status      whether the coach is offered to the caller for a run;
--   coach_reserve     takes the worst case of one call out of every ceiling,
--                     in one transaction, before the provider is called;
--   coach_settle      sets a reservation to what the provider counted, down
--                     or up, and switches the coach off for the whole
--                     service when the provider's account turns out not to
--                     be on its free plan;
--   coach_useful      a yes or a no, counted for the day.
--
-- Any signed-in person can call any function of api. So reserve and settle
-- ask for a proof only the Edge Function holds (the database keeps its
-- digest): without it a caller could neither spend the service's allowance
-- nor hand it back.

create function api.my_report_cells(ws uuid, cycle_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
  v_ratee_sub text;
begin
  v_actor := app.actor(ws, 'STAFF');
  select c.* into v_cycle from app.cycles c
  where c.workspace_id = ws and c.id = my_report_cells.cycle_id;
  if v_cycle.id is not null then
    select r.ratee_sub into v_ratee_sub
    from app.cycle_ratees r
    where r.workspace_id = ws and r.cycle_id = v_cycle.id and r.person_id = v_actor.id;
  end if;
  -- The reviewee's branch of api.report_cells and no other: the caller's own
  -- person, by the Google account the report was bound to, once the results
  -- are computed and released. A manager, an administrator and a later
  -- holder of the person row are answered as for a report that does not
  -- exist.
  if not coalesce(
    v_cycle.id is not null
      and v_cycle.status in ('CLOSED', 'ARCHIVED')
      and v_cycle.results_released
      and v_cycle.results_status = 'COMPUTED'
      and v_cycle.results_computed_at is not null
      and v_ratee_sub is not null
      and v_ratee_sub = v_actor.google_sub,
    false
  ) then
    perform app.refuse('REPORT_NOT_FOUND', 'There is no such report.');
  end if;
  -- The same stored, already withheld rows api.report_cells gives, without
  -- the report design: the coach lays nothing out.
  return app.ok((app.report_frame(v_cycle) - 'template') || app.report_of(v_cycle, v_actor.id));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'my_report_cells');
end
$$;

comment on function api.my_report_cells(uuid, uuid) is
  'The caller''s own released report of a run: the stored, already withheld results with the questionnaire, as api.report_cells gives the reviewee, without the report design. For the reviewee alone, by the Google account the report was bound to. It takes no person: a manager, an administrator and anyone else are answered that there is no such report.';

create function app.coach_offered(actor app.people, c app.cycles) returns boolean
language sql stable
set search_path = ''
as $$
  -- Every switch, and a released report of the caller's own in the run.
  select coalesce(
    c.id is not null
    and c.coach
    and app.coach_on(c.workspace_id)
    -- to the provider, the places and the sentence its reviewers were told
    -- at the start, and no other
    and c.coach_told is not null
    and exists (
      select 1 from app.coach_config k
      where k.id
        and k.provider = c.coach_told ->> 'provider'
        and k.provider_name = c.coach_told ->> 'providerName'
        and k.provider_places = c.coach_told ->> 'providerPlaces'
        and k.retention_line = c.coach_told ->> 'retentionLine'
    )
    and c.status in ('CLOSED', 'ARCHIVED')
    and c.results_released
    and c.results_status = 'COMPUTED'
    and c.results_computed_at is not null
    and exists (
      select 1 from app.cycle_ratees r
      where r.workspace_id = c.workspace_id and r.cycle_id = c.id
        and r.person_id = actor.id and r.ratee_sub = actor.google_sub
    ),
    false
  )
$$;

comment on function app.coach_offered(app.people, app.cycles) is
  'Whether the coach is offered to this person for this run: the operator''s switch and leave, the organisation''s switch, the run''s flag, the same provider, places and sentence the run''s reviewers were told when it started, and a released report of their own in it.';

create function api.coach_status(ws uuid, cycle_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
  v_offered boolean;
begin
  v_actor := app.actor(ws, 'STAFF');
  perform app.coach_sweep();
  select c.* into v_cycle from app.cycles c
  where c.workspace_id = ws and c.id = coach_status.cycle_id;
  v_offered := app.coach_offered(v_actor, v_cycle);
  -- Not offered is one answer for every reason: off, another person's run,
  -- no such run, not released. Nothing of the budgets is said either way.
  return app.ok((
    select jsonb_build_object(
      'offered', v_offered,
      'providerName', case when v_offered then k.provider_name end,
      'providerPlaces', case when v_offered then k.provider_places end,
      'retentionLine', case when v_offered then k.retention_line end,
      'supportContact', case when v_offered then (
        select w.support_contact from app.workspace_coach w where w.workspace_id = ws
      ) end
    )
    from app.coach_config k where k.id
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'coach_status');
end
$$;

comment on function api.coach_status(uuid, uuid) is
  'Whether the AI coach is offered to the caller for their own report of a run, with the provider''s name, places and what it keeps for the notice, and the organisation''s support contact. Says nothing of budgets, and nothing but "not offered" otherwise.';

create function app.coach_refused(code text, message text, details jsonb default null) returns jsonb
language sql
set search_path = ''
as $$
  -- A refusal answered without raising, so that what the function wrote
  -- before it (that the service reached its limit today) is kept.
  select app.refusal(
    'ORBIT',
    jsonb_build_object('code', code, 'message', message, 'details', details)::text,
    'coach_reserve'
  )
$$;

create function api.coach_reserve(
  ws uuid,
  cycle_id uuid,
  proof text,
  provider text,
  model text,
  prompt_hash text,
  tokens int,
  retry_of uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_config app.coach_config;
  v_cycle app.cycles;
  v_key bytea;
  v_day date := app.today();
  v_now timestamptz := clock_timestamp();
  v_is_retry boolean := false;
  v_turns int;
  v_used bigint;
  v_requests int;
  v_org bigint;
  v_window bigint;
  v_id uuid;
begin
  v_actor := app.actor(ws, 'STAFF', true);
  -- One reservation at a time, service-wide: every ceiling is read and
  -- written under this lock, so calls that race are counted one after
  -- another and the last of them is refused.
  select c.* into v_config from app.coach_config c where c.id for update;

  -- The function proves itself, and says what it is running. Anything that
  -- does not match what the operator stored and the suite passed on is off:
  -- one answer for all of it.
  select c.* into v_cycle from app.cycles c
  where c.workspace_id = ws and c.id = coach_reserve.cycle_id;
  if not app.coach_ready(v_config)
    or proof is null
    or sha256(convert_to(proof, 'UTF8')) is distinct from v_config.proof_hash
    or provider is distinct from v_config.provider
    or model is distinct from v_config.model
    or prompt_hash is distinct from v_config.evaluated_prompt
    or not app.coach_offered(v_actor, v_cycle)
  then
    perform app.refuse('COACH_OFF', 'The coach is not available.');
  end if;
  if tokens is null or tokens < 1 or tokens > v_config.request_tokens_max then
    perform app.invalid('tokens', 'One call is from 1 token to the largest request the coach sends.');
  end if;

  -- Yesterday goes: its salt first, so that its counts name nobody.
  perform app.coach_sweep();

  v_key := app.coach_person_key(v_actor.google_sub, true);
  -- A second call for the same turn (the first reply failed its check) is
  -- not a second turn of the person. It is a second request and its tokens
  -- count in full.
  v_is_retry := retry_of is not null and exists (
    select 1 from app.coach_reservations r
    where r.id = retry_of and r.workspace_id = ws and r.day = v_day and r.person_key = v_key
  );

  select coalesce((
    select p.turns from app.coach_person_days p where p.day = v_day and p.person_key = v_key
  ), 0) into v_turns;
  if not v_is_retry and v_turns >= v_config.person_turns_per_day then
    return app.coach_refused('COACH_LIMIT_PERSON', 'You have reached today''s limit with the coach.');
  end if;

  insert into app.coach_days (day) values (v_day) on conflict do nothing;
  select d.tokens, d.requests into v_used, v_requests from app.coach_days d where d.day = v_day;
  if v_used + tokens > v_config.service_tokens_per_day
    or v_requests + 1 > v_config.service_requests_per_day
  then
    update app.coach_days d set limit_reached = true where d.day = v_day;
    return app.coach_refused('COACH_LIMIT_SERVICE', 'The coach has reached today''s limit.');
  end if;

  select coalesce((
    select o.tokens from app.coach_org_days o where o.workspace_id = ws and o.day = v_day
  ), 0) into v_org;
  if v_org + tokens > v_config.org_tokens_per_day then
    return app.coach_refused(
      'COACH_LIMIT_ORGANISATION', 'The coach has reached today''s limit for this organisation.'
    );
  end if;

  if v_config.service_tokens_per_minute is not null then
    select coalesce(sum(r.tokens), 0) into v_window
    from app.coach_reservations r where r.made_at > v_now - interval '60 seconds';
    if v_window + tokens > v_config.service_tokens_per_minute then
      -- The minute is the whole service's: the call that filled it may be
      -- another organisation's. So the wait said is always the same, and
      -- not how long is left of somebody else's minute.
      return app.coach_refused(
        'COACH_BUSY', 'The coach is busy. Try again in a minute.',
        jsonb_build_object('retryAfterSeconds', 60)
      );
    end if;
  end if;

  update app.coach_days d set tokens = d.tokens + coach_reserve.tokens, requests = d.requests + 1
  where d.day = v_day;
  insert into app.coach_org_days as o (workspace_id, day, tokens) values (ws, v_day, tokens)
  on conflict (workspace_id, day) do update set tokens = o.tokens + excluded.tokens;
  if not v_is_retry then
    insert into app.coach_person_days as p (day, person_key, turns) values (v_day, v_key, 1)
    on conflict (day, person_key) do update set turns = p.turns + 1;
  end if;
  insert into app.coach_reservations (workspace_id, day, person_key, tokens, made_at)
  values (ws, v_day, v_key, tokens, v_now)
  returning id into v_id;
  return app.ok(jsonb_build_object('reservation', v_id));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'coach_reserve');
end
$$;

comment on function api.coach_reserve(uuid, uuid, text, text, text, text, integer, uuid) is
  'For the coach''s Edge Function, as the reader: takes the worst case of one call to the provider out of every ceiling in one transaction, or refuses. Needs the function''s proof, the provider, model and prompt the evaluation passed on, every switch on, and a released report of the caller''s own. Refusals: COACH_OFF, COACH_LIMIT_PERSON, COACH_LIMIT_SERVICE, COACH_LIMIT_ORGANISATION, COACH_BUSY with retryAfterSeconds, which is always 60.';

create function api.coach_settle(
  reservation uuid, proof text, tokens int, not_free boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller app.caller_t;
  v_config app.coach_config;
  v_row app.coach_reservations;
  v_counted int;
  v_change int;
begin
  v_caller := app.caller();
  select c.* into v_config from app.coach_config c where c.id for update;
  if proof is null or v_config.proof_hash is null
    or sha256(convert_to(proof, 'UTF8')) is distinct from v_config.proof_hash
  then
    perform app.refuse('COACH_OFF', 'The coach is not available.');
  end if;
  if tokens is null or tokens < 0 then
    perform app.invalid('tokens', 'Must be zero or more.');
  end if;
  -- The provider answered from an account that is not on its free plan, or
  -- would not say: the call may have been charged for. The coach goes off
  -- for the whole service, at once, until the operator has looked and
  -- switched it on again. Nothing is ever paid for twice.
  if coalesce(not_free, false) and v_config.enabled then
    update app.coach_config c set enabled = false, updated_at = now() where c.id;
    perform app.platform_audit(
      'PLATFORM_COACH_SET', 'PLATFORM', null, null,
      jsonb_build_object('enabled', false, 'reason', 'PROVIDER_NOT_FREE')
    );
  end if;
  -- The caller's own reservation of today, once. One that is gone, another
  -- person's or already settled changes nothing.
  select r.* into v_row from app.coach_reservations r
  where r.id = reservation and not r.settled
    and r.person_key = app.coach_person_key(v_caller.google_sub)
  for update;
  if v_row.id is null then
    return app.ok(jsonb_build_object('settled', false));
  end if;
  -- What the provider counted is what was drawn from its allowance, so it
  -- is what the ceilings count: less than was reserved, or more where the
  -- estimate fell short. Never more than four times the largest request,
  -- so that no one answer can empty the day.
  v_counted := least(tokens, 4 * v_config.request_tokens_max);
  v_change := v_counted - v_row.tokens;
  update app.coach_reservations r
  set settled = true, tokens = v_counted
  where r.id = v_row.id;
  if v_change <> 0 then
    update app.coach_days d set tokens = greatest(0, d.tokens + v_change) where d.day = v_row.day;
    update app.coach_org_days o set tokens = greatest(0, o.tokens + v_change)
    where o.workspace_id = v_row.workspace_id and o.day = v_row.day;
  end if;
  return app.ok(jsonb_build_object('settled', true));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'coach_settle');
end
$$;

comment on function api.coach_settle(uuid, text, integer, boolean) is
  'For the coach''s Edge Function, as the reader: sets the caller''s own reservation to the tokens the provider counted, down or up, once, and only with the function''s proof. A reservation never settled stays spent. With not_free, the provider''s account is not on its free plan: the coach is switched off for the whole service.';

create function api.coach_useful(ws uuid, cycle_id uuid, useful boolean) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
begin
  v_actor := app.actor(ws, 'STAFF', true);
  perform app.coach_sweep();
  if useful is null then
    perform app.invalid('useful', 'Must be true or false.');
  end if;
  select c.* into v_cycle from app.cycles c
  where c.workspace_id = ws and c.id = coach_useful.cycle_id;
  if not app.coach_offered(v_actor, v_cycle) then
    perform app.refuse('COACH_OFF', 'The coach is not available.');
  end if;
  -- One more yes or one more no for the day. Not who, not where, not when.
  insert into app.coach_days as d (day, useful_yes, useful_no)
  values (app.today(), useful::int, (not useful)::int)
  on conflict (day) do update
  set useful_yes = d.useful_yes + excluded.useful_yes,
      useful_no = d.useful_no + excluded.useful_no;
  return app.ok(jsonb_build_object('counted', true));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'coach_useful');
end
$$;

comment on function api.coach_useful(uuid, uuid, boolean) is
  'A reader''s yes or no to whether the coach was useful, added to the count of the day for the whole service. It records no person, no organisation and nothing that was said, and is never sent to the provider.';

insert into app.function_kinds (name, kind, max_body_bytes) values
  ('my_report_cells', 'read', 8000),
  ('coach_status', 'read', 8000),
  ('coach_reserve', 'write', 8000),
  ('coach_settle', 'write', 8000),
  ('coach_useful', 'write', 8000);

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function
  api.my_report_cells(uuid, uuid),
  api.coach_status(uuid, uuid),
  api.coach_reserve(uuid, uuid, text, text, text, text, integer, uuid),
  api.coach_settle(uuid, text, integer, boolean),
  api.coach_useful(uuid, uuid, boolean)
from public, anon, authenticated;

grant execute on function
  api.my_report_cells(uuid, uuid),
  api.coach_status(uuid, uuid),
  api.coach_reserve(uuid, uuid, text, text, text, text, integer, uuid),
  api.coach_settle(uuid, text, integer, boolean),
  api.coach_useful(uuid, uuid, boolean)
to authenticated;
