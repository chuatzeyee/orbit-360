-- Orbit platform, migration 0064: what open registration needs watched.
--
-- With registration open to anybody Google has verified, three things were
-- found by attacking the migrations before this one:
--
--   * Somebody who left an organisation kept a pending person there, and so
--     an invitation back with the role they had, a super administrator's
--     among them. Leaving now deactivates the person: the remaining
--     administrators see them under the deactivated people and decide
--     whether to ask them back.
--   * A handful of accounts can fill the day's ceiling and, in time, the
--     ceiling of the whole service. The ceilings stay (they are what keeps
--     the free plan standing); the operator is given one function that says
--     how near they are, and one that removes organisations nobody but their
--     founder ever entered.
--   * Organisations may share a name, and people may be invited by one they
--     never heard of. The same function lists the names shared by several
--     organisations and the organisations whose invitations are declined.
--     Nothing here suspends anybody by itself: a rule that did would let a
--     few invited people shut an organisation.

-- ─── Leaving ────────────────────────────────────────────────────────────────

create or replace function api.leave_workspace(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'STAFF', true);
  perform app.lock_usage(ws);
  if v_actor.role = 'SUPER_ADMIN' and not app.another_super_admin(ws, v_actor.id, true) then
    perform app.refuse(
      'LAST_SUPER_ADMIN',
      'Another active super administrator who has accepted must exist first.'
    );
  end if;
  perform app.detach_person(ws, v_actor.id, 'MEMBERSHIP_LEFT', v_actor.id);
  -- Whoever leaves is no longer invited: without this the person would be
  -- pending again, and the address that left could accept its way back in
  -- with the role it had.
  update app.people p
  set is_active = false,
      updated_at = greatest(app.now_ms(), p.updated_at + interval '1 millisecond')
  where p.workspace_id = ws and p.id = v_actor.id and p.is_active;
  return app.ok(jsonb_build_object('left', true));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'leave_workspace');
end
$$;

comment on function api.leave_workspace(uuid) is
  'Parts the caller''s account from their person in the workspace and deactivates the person, so that no invitation back is left. Refused for the only super administrator who has accepted.';

-- ─── The operator's watch ───────────────────────────────────────────────────

create function app.idle_workspaces(older_than interval default interval '30 days')
returns table (workspace_id uuid, slug text, created_at timestamptz)
language sql stable
set search_path = ''
as $$
  -- An organisation nobody but its founder ever entered: one person, no
  -- questionnaire and no cycle, registered longer ago than the time given.
  select w.id, w.slug, w.created_at
  from app.workspaces w
  where w.created_at < now() - older_than
    and (select count(*) from app.people p where p.workspace_id = w.id) <= 1
    and not exists (select 1 from app.surveys s where s.workspace_id = w.id)
    and not exists (select 1 from app.cycles c where c.workspace_id = w.id)
  order by w.created_at, w.id
$$;

comment on function app.idle_workspaces(interval) is
  'Operator: the organisations that have one person, no questionnaire and no cycle and were registered longer ago than the time given (30 days unless said).';

create function app.drop_idle_workspaces(older_than interval default interval '30 days')
returns int
language plpgsql
set search_path = ''
as $$
declare
  v_row record;
  v_count int := 0;
begin
  if older_than is null or older_than < interval '7 days' then
    raise exception 'Give a time of 7 days or more.';
  end if;
  for v_row in select i.workspace_id from app.idle_workspaces(older_than) i loop
    perform app.drop_workspace(v_row.workspace_id, 'IDLE');
    v_count := v_count + 1;
  end loop;
  return v_count;
end
$$;

comment on function app.drop_idle_workspaces(interval) is
  'Operator: deletes every organisation app.idle_workspaces lists, and holds its address. Returns how many went. Never run by anything but the operator.';

create function app.registration_watch() returns jsonb
language sql stable
set search_path = ''
as $$
  -- One look at what open registration costs. "near" is true from 80% of
  -- either ceiling.
  with s as (select * from app.platform_settings where id),
  counts as (
    select
      (select count(*) from app.workspaces) as held,
      (select count(*) from app.workspaces w where w.created_at > now() - interval '1 day') as today
  )
  select jsonb_build_object(
    'listedOnly', s.listed_only,
    'open', s.workspace_creation_open,
    'organisations', jsonb_build_object(
      'held', counts.held, 'most', s.max_workspaces,
      'near', counts.held * 5 >= s.max_workspaces * 4
    ),
    'registeredToday', jsonb_build_object(
      'held', counts.today, 'most', s.max_workspaces_per_day,
      'near', counts.today * 5 >= s.max_workspaces_per_day * 4
    ),
    'full', app.platform_full(),
    'idle', (
      select coalesce(jsonb_agg(i.slug order by i.created_at), '[]'::jsonb)
      from app.idle_workspaces() i
    ),
    'sharedNames', (
      select coalesce(jsonb_agg(g.slugs order by g.slugs), '[]'::jsonb)
      from (
        select jsonb_agg(w.slug order by w.created_at, w.id) as slugs
        from app.workspaces w
        group by lower(regexp_replace(btrim(w.name), '\s+', ' ', 'g'))
        having count(*) > 1
      ) g
    ),
    'declined', (
      select coalesce(jsonb_agg(
        jsonb_build_object('slug', d.slug, 'declined', d.declined, 'waiting', d.waiting)
        order by d.declined desc, d.slug
      ), '[]'::jsonb)
      from (
        select w.slug,
          count(distinct x.person_id) as declined,
          (select count(*) from app.people q
           where q.workspace_id = w.id and q.user_id is null and q.is_active) as waiting
        from app.declined_invitations x
        join app.people p on p.id = x.person_id
        join app.workspaces w on w.id = p.workspace_id
        group by w.id, w.slug
        having count(distinct x.person_id) >= 3
      ) d
    )
  )
  from s, counts
$$;

comment on function app.registration_watch() is
  'Operator: how near the service is to its ceilings (near from 80%), the organisations only their founder entered, the names several organisations share, and the organisations three or more people declined.';

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function api.leave_workspace(uuid) from public, anon, authenticated;
grant execute on function api.leave_workspace(uuid) to authenticated;
