-- Orbit platform, migration 0006: workspaces and the byte budget.
--
-- The free plan gives 500 MB for everyone together, and above it the project
-- stops for everyone. So bytes are bounded, per workspace and for the whole:
--
--   * every function that adds or enlarges a row charges the workspace's
--     budget through app.charge, under the lock of its usage row;
--   * a function that adds nothing but an audit row is charged like any other
--     but refused only above the budget plus the plan's margin, so a full
--     workspace can still be tidied;
--   * every charge also looks at the measured size of the database.

create table app.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (
    char_length(name) between 1 and 80 and name = btrim(name) and app.one_line(name)
  ),
  plan_code text not null default 'free' references app.plans (code),
  created_by uuid null,
  created_by_sub text not null,
  created_at timestamptz not null default now(),
  suspended_at timestamptz null,
  suspended_reason text null check (
    suspended_reason is null or char_length(suspended_reason) <= 300
  ),
  check ((suspended_at is null) or (suspended_reason is not null))
);
alter table app.workspaces enable row level security;
create index workspaces_created_by_sub_idx on app.workspaces (created_by_sub);

comment on table app.workspaces is
  'One organisation in Orbit. Everything a customer owns hangs from one row here and goes with it.';
comment on column app.workspaces.created_by is
  'The account that created it. Not a foreign key: the workspace outlives the account.';
comment on column app.workspaces.created_by_sub is
  'The Google subject of the creator: what the limit on workspaces per account counts.';

create table app.workspace_usage (
  workspace_id uuid primary key references app.workspaces (id) on delete cascade,
  used_bytes bigint not null default 0 check (used_bytes >= 0),
  reserved_bytes bigint not null default 0 check (reserved_bytes >= 0),
  audit_seq int not null default 0 check (audit_seq >= 0)
);
alter table app.workspace_usage enable row level security;

comment on table app.workspace_usage is
  'The counted bytes of a workspace, the bytes set aside for runs in progress, and the last audit number given. The row every growing write locks.';

create function app.cost(kind text) returns int
language plpgsql immutable
set search_path = ''
as $$
begin
  -- The fixed cost of one row: its heap tuple and its index entries. The
  -- bytes of its variable text are added by the caller. The first three and
  -- the audit row were raised to what the budget test measured (a person has
  -- twelve index entries); the others are judgement until a test of their
  -- package measures them. If the disk grows faster than the plan's factor
  -- allows, these rise, not the factor.
  return case kind
    when 'person' then 1000
    when 'org_unit' then 550
    when 'survey' then 400
    when 'survey_version' then 400
    when 'cycle' then 1200
    when 'rater_group' then 150
    when 'ratee' then 250
    when 'assignment' then 450
    when 'answer' then 130
    when 'result_group' then 150
    when 'result_cell' then 300
    when 'audit' then 350
  end;
end
$$;

comment on function app.cost(text) is
  'The counted bytes of one row of a kind, without its variable text. Null for a kind it does not know, which fails the charge.';

create function app.measure() returns void
language plpgsql
set search_path = ''
as $$
begin
  -- One cheap call, at most once a minute, and never two at once: a call
  -- that finds the row locked leaves the measuring to whoever holds it.
  perform 1 from app.platform_settings s
  where s.id
    and (s.db_bytes_at is null or s.db_bytes_at < clock_timestamp() - interval '60 seconds')
  for update skip locked;
  if found then
    update app.platform_settings s
    set db_bytes = pg_database_size(current_database()),
        db_bytes_at = clock_timestamp()
    where s.id;
  end if;
end
$$;

comment on function app.measure() is
  'Refreshes the measured size of the database when it is older than 60 seconds.';

create function app.committed_mb() returns numeric
language sql stable
set search_path = ''
as $$
  select s.db_base_mb
       + coalesce((select sum(u.used_bytes + u.reserved_bytes) from app.workspace_usage u), 0)
         * s.disk_factor / 1048576.0
  from app.platform_settings s
  where s.id
$$;

comment on function app.committed_mb() is
  'What every workspace together has used and set aside, as megabytes of disk: the counted bytes times the disk factor, plus the base.';

create function app.lock_usage(ws uuid) returns app.workspace_usage
language plpgsql
set search_path = ''
as $$
declare
  v_usage app.workspace_usage;
begin
  select u.* into v_usage
  from app.workspace_usage u
  where u.workspace_id = ws
  for update;
  if not found then
    perform app.refuse('NOT_FOUND', 'There is no such workspace.');
  end if;
  return v_usage;
end
$$;

comment on function app.lock_usage(uuid) is
  'Takes the lock every growing write of a workspace takes, which also serialises its quota counts.';

create function app.plan_of(ws uuid) returns app.plans
language sql stable
set search_path = ''
as $$
  select p
  from app.workspaces w
  join app.plans p on p.code = w.plan_code
  where w.id = ws
$$;

create function app.charge(ws uuid, bytes bigint, mode text default 'grow') returns void
language plpgsql
set search_path = ''
as $$
declare
  v_usage app.workspace_usage;
  v_plan app.plans;
  v_settings app.platform_settings;
  v_limit bigint;
begin
  -- mode: 'grow'   adds or enlarges a row: refused above the budget;
  --       'light'  adds nothing but an audit row: refused above the budget
  --                plus the margin;
  --       'always' closing, deleting and exporting: never refused.
  if bytes is null or bytes < 0 or mode not in ('grow', 'light', 'always') then
    raise exception 'app.charge: bad charge (% bytes, mode %)', bytes, mode;
  end if;
  v_usage := app.lock_usage(ws);
  if mode <> 'always' then
    perform app.measure();
    v_settings := app.settings();
    if v_settings.db_bytes > v_settings.db_hard_limit_mb::bigint * 1048576 then
      perform app.refuse(
        'PLATFORM_FULL',
        'Orbit''s database is full. Nothing can be added until the operator makes room.'
      );
    end if;
    v_plan := app.plan_of(ws);
    v_limit := case mode
      when 'grow' then v_plan.budget_bytes
      else v_plan.budget_bytes * (100 + v_plan.margin_percent) / 100
    end;
    if v_usage.used_bytes + v_usage.reserved_bytes + bytes > v_limit then
      perform app.refuse(
        'QUOTA_EXCEEDED',
        'This workspace has used its storage. Export and delete an old run to make room.',
        jsonb_build_object(
          'limit', 'workspaceBytes',
          'used', v_usage.used_bytes,
          'reserved', v_usage.reserved_bytes,
          'budget', v_plan.budget_bytes,
          'needed', bytes
        )
      );
    end if;
  end if;
  update app.workspace_usage u
  set used_bytes = u.used_bytes + bytes
  where u.workspace_id = ws;
end
$$;

comment on function app.charge(uuid, bigint, text) is
  'Charges a workspace''s byte budget under the lock of its usage row, or refuses with QUOTA_EXCEEDED or PLATFORM_FULL.';

create function app.credit(ws uuid, bytes bigint) returns void
language plpgsql
set search_path = ''
as $$
begin
  if bytes is null or bytes < 0 then
    raise exception 'app.credit: bad credit (% bytes)', bytes;
  end if;
  perform app.lock_usage(ws);
  update app.workspace_usage u
  set used_bytes = greatest(u.used_bytes - bytes, 0)
  where u.workspace_id = ws;
end
$$;

comment on function app.credit(uuid, bigint) is
  'Gives bytes back to a workspace''s budget on a delete or a shrink.';

create function app.limit_reached(what text, held bigint, most bigint) returns void
language plpgsql
set search_path = ''
as $$
begin
  if held >= most then
    perform app.refuse(
      'QUOTA_EXCEEDED',
      'This would pass a limit of the plan.',
      jsonb_build_object('limit', what, 'held', held, 'most', most)
    );
  end if;
end
$$;

comment on function app.limit_reached(text, bigint, bigint) is
  'Refuses with QUOTA_EXCEEDED when a count has reached its ceiling.';

create function app.counted_bytes(ws uuid) returns bigint
language plpgsql stable
set search_path = ''
as $$
declare
  v_total bigint := 0;
begin
  -- What app.charge should have added up to, from the tables themselves.
  -- A later package that adds a kind of row replaces this function.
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
  return v_total;
end
$$;

comment on function app.counted_bytes(uuid) is
  'The counted bytes of a workspace, worked out from its rows. Equal to used_bytes unless a function forgot to charge or to give back.';

revoke all on all functions in schema app from public, anon, authenticated;
