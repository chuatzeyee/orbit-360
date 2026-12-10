-- Orbit platform, migration 0005: the gate.
--
-- gate.check() is the Data API's pre-request hook: it runs before every call,
-- in the call's own transaction, and reads only the request's method, path,
-- headers and token claims. It refuses an unknown function, a body whose
-- declared length is missing or too large (before anything is parsed), and an
-- account over a rate limit. Because the api functions return their refusals
-- instead of raising them, the transaction commits and the count stays: a
-- refused call is counted like any other.
--
-- What still escapes the count is stated in the design (4.8): a request the
-- Data API or Postgres rejects before the function body runs, a call
-- cancelled by the time limit, anonymous calls, and many accounts. Of the
-- first kind there are two. A call with an argument of the wrong type fails
-- after this hook ran, so its body was held to the bound and only its count
-- is undone. A call the Data API turns away by itself (a body that is not
-- JSON, an argument no function has) never opens a transaction: this hook
-- does not run, and nothing of Orbit's bounds or counts it. Whatever stands
-- in front of the Data API is the only limit on those.

create table app.function_kinds (
  name text primary key check (name ~ '^[a-z][a-z0-9_]*$'),
  kind text not null check (kind in ('read', 'write', 'answer', 'logo', 'export', 'create')),
  max_body_bytes int not null check (max_body_bytes between 2 and 150000)
);
alter table app.function_kinds enable row level security;

comment on table app.function_kinds is
  'One row per function of api: what the gate counts it as and the largest body it takes. A test compares the rows with the catalogue.';

create unlogged table app.rate_minutes (
  user_id uuid not null,
  minute timestamptz not null,
  calls int not null default 0,
  writes int not null default 0,
  answers int not null default 0,
  logos int not null default 0,
  primary key (user_id, minute)
);
alter table app.rate_minutes enable row level security;

comment on table app.rate_minutes is
  'Calls of an account in one minute. Unlogged: losing it in a crash loses nothing that matters. The logo limit is hourly and is the sum of the last 60 rows.';

create unlogged table app.rate_days (
  user_id uuid not null,
  day date not null,
  bytes_out bigint not null default 0,
  exports int not null default 0,
  creations int not null default 0,
  people_added int not null default 0,
  primary key (user_id, day)
);
alter table app.rate_days enable row level security;

comment on table app.rate_days is
  'What an account did in one day (UTC): bytes of answers drawn, exports, workspaces attempted, people added.';

create function gate.check() returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text := coalesce(current_setting('request.path', true), '');
  v_method text := upper(coalesce(current_setting('request.method', true), ''));
  v_headers jsonb := coalesce(
    nullif(current_setting('request.headers', true), ''), '{}'
  )::jsonb;
  v_claims jsonb := coalesce(
    nullif(current_setting('request.jwt.claims', true), ''), '{}'
  )::jsonb;
  v_kind app.function_kinds;
  v_length text;
  v_user uuid;
  v_plan app.plans;
  v_calls int;
  v_writes int;
  v_answers int;
  v_logos bigint;
  v_day app.rate_days;
  v_write int;
  v_minute timestamptz := date_trunc('minute', now());
begin
  -- 1. Only functions of api, by name.
  if v_path !~ '^/rpc/[a-z][a-z0-9_]*$' then
    raise sqlstate 'PT404' using
      message = 'NOT_FOUND', hint = 'There is nothing at this address.';
  end if;
  select k.* into v_kind
  from app.function_kinds k
  where k.name = substring(v_path from 6);
  if not found then
    raise sqlstate 'PT404' using
      message = 'NOT_FOUND', hint = 'There is nothing at this address.';
  end if;

  if v_method in ('GET', 'HEAD') then
    if v_kind.name <> 'platform_status' then
      raise sqlstate 'PT405' using
        message = 'METHOD_NOT_ALLOWED', hint = 'Call this function with POST.';
    end if;
    return;
  elsif v_method <> 'POST' then
    raise sqlstate 'PT405' using
      message = 'METHOD_NOT_ALLOWED', hint = 'Call this function with POST.';
  end if;

  -- 2. The declared length of the body, before anything is parsed. A body
  --    sent in chunks has no length that can be believed: where a request
  --    carries both, the server follows the chunks and the declared length
  --    says nothing. So any transfer coding is refused, with or without a
  --    length beside it.
  v_length := v_headers ->> 'content-length';
  if v_headers ? 'transfer-encoding' then
    raise sqlstate 'PT411' using
      message = 'PAYLOAD_TOO_LARGE',
      hint = 'Send the body whole, with its length, not in chunks.';
  end if;
  if v_length is null or v_length !~ '^[0-9]{1,9}$' then
    raise sqlstate 'PT411' using
      message = 'PAYLOAD_TOO_LARGE', hint = 'State the length of the body.';
  end if;
  if v_length::int > v_kind.max_body_bytes then
    raise sqlstate 'PT413' using
      message = 'PAYLOAD_TOO_LARGE',
      detail = jsonb_build_object('maxBytes', v_kind.max_body_bytes)::text,
      hint = 'The body is larger than this function takes.';
  end if;

  -- 3. Count the call against the account. platform_status is stable, so the
  --    Data API runs it in a read-only transaction and nothing can be counted.
  if v_kind.name = 'platform_status' or (v_claims ->> 'role') is distinct from 'authenticated' then
    return;
  end if;
  v_user := app.uuid_or_null(v_claims ->> 'sub');
  if v_user is null then
    return;
  end if;
  v_plan := app.account_plan();
  v_write := case when v_kind.kind in ('write', 'export', 'create') then 1 else 0 end;

  insert into app.rate_minutes as m (user_id, minute, calls, writes, answers, logos)
  values (
    v_user, v_minute, 1, v_write,
    case when v_kind.kind = 'answer' then 1 else 0 end,
    case when v_kind.kind = 'logo' then 1 else 0 end
  )
  on conflict (user_id, minute) do update set
    calls = m.calls + 1,
    writes = m.writes + excluded.writes,
    answers = m.answers + excluded.answers,
    logos = m.logos + excluded.logos
  returning m.calls, m.writes, m.answers into v_calls, v_writes, v_answers;

  insert into app.rate_days as d (user_id, day, exports, creations, people_added)
  values (
    v_user, app.today(),
    case when v_kind.kind = 'export' then 1 else 0 end,
    case when v_kind.kind = 'create' then 1 else 0 end,
    case when v_kind.name = 'create_person' then 1 else 0 end
  )
  on conflict (user_id, day) do update set
    exports = d.exports + excluded.exports,
    creations = d.creations + excluded.creations,
    people_added = d.people_added + excluded.people_added
  returning d.* into v_day;

  -- A refusal here undoes this call's own increment. That does not matter:
  -- the counter is at its limit and stays there until the window passes.
  if v_calls > v_plan.calls_per_minute then
    raise sqlstate 'PT429' using
      message = 'RATE_LIMITED', detail = '{"limit":"callsPerMinute"}',
      hint = 'Too many calls. Wait a minute.';
  end if;
  if v_write = 1 and v_writes > v_plan.writes_per_minute then
    raise sqlstate 'PT429' using
      message = 'RATE_LIMITED', detail = '{"limit":"writesPerMinute"}',
      hint = 'Too many changes. Wait a minute.';
  end if;
  if v_kind.kind = 'answer' and v_answers > v_plan.answers_per_minute then
    raise sqlstate 'PT429' using
      message = 'RATE_LIMITED', detail = '{"limit":"answersPerMinute"}',
      hint = 'Too many saves. Wait a minute.';
  end if;
  if v_kind.kind = 'logo' then
    select coalesce(sum(m.logos), 0) into v_logos
    from app.rate_minutes m
    where m.user_id = v_user and m.minute > v_minute - interval '60 minutes';
    if v_logos > v_plan.logos_per_hour then
      raise sqlstate 'PT429' using
        message = 'RATE_LIMITED', detail = '{"limit":"logosPerHour"}',
        hint = 'Too many logo fetches. Wait an hour.';
    end if;
  end if;
  if v_kind.kind = 'export' and v_day.exports > v_plan.exports_per_day then
    raise sqlstate 'PT429' using
      message = 'RATE_LIMITED', detail = '{"limit":"exportsPerDay"}',
      hint = 'Too many exports today.';
  end if;
  if v_kind.kind = 'create' and v_day.creations > v_plan.creations_per_day then
    raise sqlstate 'PT429' using
      message = 'RATE_LIMITED', detail = '{"limit":"creationsPerDay"}',
      hint = 'Too many workspaces attempted today.';
  end if;
  if v_kind.name = 'create_person' and v_day.people_added > v_plan.people_added_per_day then
    raise sqlstate 'PT429' using
      message = 'RATE_LIMITED', detail = '{"limit":"peopleAddedPerDay"}',
      hint = 'Too many people added today.';
  end if;
  if v_day.bytes_out >= v_plan.bytes_out_per_day then
    raise sqlstate 'PT429' using
      message = 'RATE_LIMITED', detail = '{"limit":"bytesOutPerDay"}',
      hint = 'This account has drawn its allowance for today.';
  end if;

  -- Old rows go, one call in fifty.
  if random() < 0.02 then
    delete from app.rate_minutes m where m.minute < now() - interval '2 hours';
    delete from app.rate_days d where d.day < app.today() - 2;
  end if;
end
$$;

comment on function gate.check() is
  'The pre-request hook of the Data API. Not callable as an RPC: gate is not an exposed schema.';

revoke all on function gate.check() from public;
grant execute on function gate.check() to anon, authenticated;

-- The Data API reads this setting of its own role and runs the function
-- before every request.
alter role authenticator set pgrst.db_pre_request = 'gate.check';

revoke all on all functions in schema app from public, anon, authenticated;
