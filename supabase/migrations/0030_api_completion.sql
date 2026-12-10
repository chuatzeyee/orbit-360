-- Completion, for administrators: how far a run is, in counts. Who has
-- submitted is something an administrator sees already (the README says so);
-- what anyone answered is not here and is nowhere.

create function api.cycle_completion(ws uuid, cycle_id uuid) returns jsonb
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
    )
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'cycle_completion');
end
$$;

comment on function api.cycle_completion(uuid, uuid) is
  'How far a run is: counts of reviews assigned and submitted, in all, by group, by reviewee and by reviewer. Counts only.';


create function api.admin_home(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_plan app.plans;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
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
    )
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'admin_home');
end
$$;

comment on function api.admin_home(uuid) is
  'What the administrators'' home page folds: counts of people and questionnaires, each run with its dates and counts, and the storage used. Counts and dates only.';


insert into app.function_kinds (name, kind, max_body_bytes) values
  ('cycle_completion', 'read', 8000),
  ('admin_home', 'read', 8000);

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function api.cycle_completion(uuid, uuid), api.admin_home(uuid)
from public, anon, authenticated;
grant execute on function api.cycle_completion(uuid, uuid), api.admin_home(uuid)
to authenticated;
