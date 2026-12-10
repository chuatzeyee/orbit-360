-- Results as an administrator handles them (their state, a recomputation, the
-- release) and the two lists of reports a person has to read. None of these
-- returns a figure or a comment: results leave through api.report_cells and
-- api.cycle_export_rows alone (the next migration). What administrators do
-- get here and elsewhere is who submitted, group by group; that is the
-- completion they manage a run by, and it is not hidden from them.

-- The state of a run's results. It holds no result.
create function app.results_detail(c app.cycles) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'cycleId', c.id,
    'cycleName', c.name,
    'cycleStatus', c.status,
    'closedAt', app.iso(c.closed_at),
    'rateeCount', (select count(*) from app.cycle_ratees r where r.cycle_id = c.id),
    'resultsStatus', c.results_status,
    'resultsComputedAt', app.iso(c.results_computed_at),
    'resultsFailureReason', c.results_failure_reason,
    'excludedAnswerCount',
      -- Of shown groups only: a stored row of a withheld group is said to nobody.
      case when c.results_computed_at is not null then c.results_excluded_shown_count end,
    'resultsReleased', c.results_released,
    'canRecompute', c.status = 'CLOSED' and c.results_status is distinct from 'COMPUTING'
  )
$$;

-- The cycle at the head of a report or of a row of a reader's list.
create function app.report_cycle(c app.cycles) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object('id', c.id, 'name', c.name, 'closedAt', app.iso(c.closed_at))
$$;

-- Refuses a run that has no reports to give an administrator: not closed, or
-- without complete results.
create function app.require_results(c app.cycles, prefix text) returns void
language plpgsql stable
set search_path = ''
as $$
begin
  if c.status not in ('CLOSED', 'ARCHIVED') then
    perform app.refuse(
      prefix || '_CYCLE_NOT_CLOSED', 'Reports appear once the run is closed.',
      jsonb_build_object('cycleStatus', c.status)
    );
  end if;
  if c.results_status is distinct from 'COMPUTED' or c.results_computed_at is null then
    perform app.refuse(
      prefix || '_RESULTS_NOT_READY', 'The results of this run are not ready.',
      jsonb_build_object('resultsStatus', coalesce(c.results_status, 'NOT_COMPUTED'))
    );
  end if;
end
$$;


create function api.cycle_reports(ws uuid, cycle_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  return app.ok(app.results_detail(app.cycle_in(ws, cycle_id)));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'cycle_reports');
end
$$;

comment on function api.cycle_reports(uuid, uuid) is
  'The state of a run''s results: computed or not, when, why not, released or not. No result is in it.';


create function api.recompute_results(ws uuid, cycle_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_cycle := app.cycle_in(ws, cycle_id, 'update');
  if v_cycle.status <> 'CLOSED' then
    perform app.refuse(
      'RESULTS_NOT_RECOMPUTABLE', 'Results can be computed only for a closed run.',
      jsonb_build_object('cycleStatus', v_cycle.status)
    );
  end if;
  if v_cycle.results_status = 'COMPUTING' then
    perform app.refuse('RESULTS_COMPUTATION_IN_PROGRESS', 'The results are already being computed.');
  end if;
  perform app.lock_usage(ws);
  -- The answers and the reviewer set have been frozen since the run closed,
  -- so the same rows come out: there is no second result to compare with the
  -- first.
  perform app.compute_results(v_cycle.id);
  select c.* into v_cycle from app.cycles c where c.id = v_cycle.id;
  perform app.audit(
    ws, v_actor.id, 'RESULTS_RECOMPUTED', 'CYCLE', v_cycle.id, v_cycle.name,
    jsonb_build_object('resultsStatus', v_cycle.results_status), 'always'
  );
  return app.ok(app.results_detail(v_cycle));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'recompute_results');
end
$$;

comment on function api.recompute_results(uuid, uuid) is
  'Computes the results of a closed run again from the same frozen answers, replacing the stored rows.';


create function api.release_results(ws uuid, cycle_id uuid, released boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  if released is null then
    perform app.invalid('released', 'Must be true or false.');
  end if;
  v_cycle := app.cycle_in(ws, cycle_id, 'update');
  if v_cycle.status <> 'CLOSED' then
    perform app.refuse(
      'CYCLE_TRANSITION_NOT_ALLOWED', 'Only the results of a closed run can be released or withdrawn.',
      jsonb_build_object('status', v_cycle.status)
    );
  end if;
  -- "Already released" is tested before "not ready".
  if released and v_cycle.results_released then
    perform app.refuse('CYCLE_RESULTS_ALREADY_RELEASED', 'The results are already released.');
  end if;
  if not released and not v_cycle.results_released then
    perform app.refuse('CYCLE_RESULTS_NOT_RELEASED', 'The results are not released.');
  end if;
  if released
    and (v_cycle.results_status is distinct from 'COMPUTED' or v_cycle.results_computed_at is null)
  then
    perform app.refuse(
      'CYCLE_RESULTS_NOT_READY', 'The results of this run are not ready to release.',
      jsonb_build_object('resultsStatus', coalesce(v_cycle.results_status, 'NOT_COMPUTED'))
    );
  end if;
  update app.cycles c
  set results_released = released,
      results_release_changed_at = app.now_ms(),
      results_release_changed_by = v_actor.id
  where c.id = v_cycle.id
  returning c.* into v_cycle;
  perform app.audit(
    ws, v_actor.id, case when released then 'RESULTS_RELEASED' else 'RESULTS_WITHDRAWN' end,
    'CYCLE', v_cycle.id, v_cycle.name, null, 'light'
  );
  return app.ok(app.cycle_detail(v_cycle));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'release_results');
end
$$;

comment on function api.release_results(uuid, uuid, boolean) is
  'Lets the reviewees of a closed run and the managers recorded at its close read their reports, or takes that back.';


create function api.cycle_report_ratees(ws uuid, cycle_id uuid, filter text default '{}')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
  v_filter jsonb;
  v_search text;
  v_sort text;
  v_down boolean;
  v_offset int;
  v_size int;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  v_filter := app.json_object(
    coalesce(filter, '{}'), 2000, array['search', 'sort', 'direction', 'page', 'pageSize']
  );
  v_search := lower(app.text_of(v_filter, 'search', 100, false));
  v_sort := coalesce(v_filter ->> 'sort', 'displayName');
  if v_sort not in ('displayName', 'completion') then
    perform app.invalid('sort', 'Must be displayName or completion.');
  end if;
  if coalesce(v_filter ->> 'direction', 'asc') not in ('asc', 'desc') then
    perform app.invalid('direction', 'Must be asc or desc.');
  end if;
  v_down := v_filter ->> 'direction' = 'desc';
  select p.page_offset, p.page_size into v_offset, v_size from app.page_of(v_filter) p;
  v_cycle := app.cycle_in(ws, cycle_id);
  perform app.require_results(v_cycle, 'REPORT');

  return app.ok((
    with listed as (
      select p, n.assigned, n.submitted,
             case when n.assigned = 0 then 0 else n.submitted::numeric / n.assigned end as share,
             row_number() over (order by lower(p.display_name), p.id) as by_name
      from app.cycle_ratees r
      join app.people p on p.workspace_id = r.workspace_id and p.id = r.person_id
      cross join lateral (
        select count(*) as assigned, count(*) filter (where a.status = 'SUBMITTED') as submitted
        from app.assignments a where a.cycle_id = r.cycle_id and a.ratee_id = r.person_id
      ) n
      where r.cycle_id = v_cycle.id
        and (v_search is null or position(v_search in lower(p.display_name)) > 0)
    ),
    ordered as (
      select l.*, row_number() over (order by
        case when v_sort = 'completion' then (case when v_down then -l.share else l.share end) end,
        case when v_sort = 'displayName' and v_down then -l.by_name else l.by_name end
      ) as place
      from listed l
    )
    select jsonb_build_object(
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
          'ratee', app.person_ref(o.p),
          'completion', jsonb_build_object(
            'submittedCount', o.submitted, 'assignedCount', o.assigned
          ),
          -- That a group is withheld is said. The count of its responses is
          -- not stored; but an administrator sees which reviews were
          -- submitted (the completion above, and review by review in
          -- cycle_completion and cycle_assignments), so who submitted in a
          -- withheld group is known to administrators, and to nobody else.
          'groupsNotShown', (
            select coalesce(jsonb_agg(g.rater_group_type order by
              array_position(array['PEER', 'DIRECT_REPORT'], g.rater_group_type)), '[]'::jsonb)
            from app.result_groups g
            where g.cycle_id = v_cycle.id and g.ratee_id = (o.p).id and g.outcome = 'WITHHELD'
          )
        ) order by o.place)
        from ordered o where o.place > v_offset and o.place <= v_offset + v_size
      ), '[]'::jsonb),
      'total', (select count(*) from listed)
    )
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'cycle_report_ratees');
end
$$;

comment on function api.cycle_report_ratees(uuid, uuid, text) is
  'The reviewees of a run with results: how many of each one''s reviews were submitted, and which of their anonymous groups are withheld.';


create function api.reports_mine(ws uuid) returns jsonb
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
      'cycle', app.report_cycle(c), 'rateeId', r.person_id
    ) order by c.closed_at desc, c.id), '[]'::jsonb)
    from app.cycle_ratees r
    join app.cycles c on c.workspace_id = r.workspace_id and c.id = r.cycle_id
    where r.workspace_id = ws and r.person_id = v_actor.id
      -- By the account as well as the person: a report stays with the Google
      -- account it was bound to, whoever holds the person now.
      and r.ratee_sub = v_actor.google_sub
      and c.status in ('CLOSED', 'ARCHIVED') and c.results_released
      and c.results_status = 'COMPUTED'
  )));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'reports_mine');
end
$$;

comment on function api.reports_mine(uuid) is
  'The released reports about the caller that belong to the caller''s Google account, most recently closed first.';


create function api.reports_team(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'STAFF');
  -- By the manager recorded when the run closed, never by the reporting line
  -- as it is now: a later edit of the line opens no old report. And by the
  -- account recorded for that manager: a later holder of the manager's person
  -- reads none of them.
  return app.ok(jsonb_build_object('items', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'cycle', app.report_cycle(c),
      'ratees', (
        select jsonb_agg(app.person_ref(p) order by lower(p.display_name), p.id)
        from app.cycle_ratees r
        join app.people p on p.workspace_id = r.workspace_id and p.id = r.person_id
        where r.cycle_id = c.id and r.manager_at_close = v_actor.id
          and r.manager_sub = v_actor.google_sub
      )
    ) order by c.closed_at desc, c.id), '[]'::jsonb)
    from app.cycles c
    where c.workspace_id = ws
      and c.status in ('CLOSED', 'ARCHIVED') and c.results_released
      and c.results_status = 'COMPUTED'
      and exists (
        select 1 from app.cycle_ratees r
        where r.cycle_id = c.id and r.manager_at_close = v_actor.id
          and r.manager_sub = v_actor.google_sub
      )
  )));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'reports_team');
end
$$;

comment on function api.reports_team(uuid) is
  'The released reports about the people the caller managed when each run closed, by run: those recorded for the caller''s Google account.';


insert into app.function_kinds (name, kind, max_body_bytes) values
  ('cycle_reports', 'read', 8000),
  ('recompute_results', 'write', 8000),
  ('release_results', 'write', 8000),
  ('cycle_report_ratees', 'read', 8000),
  ('reports_mine', 'read', 8000),
  ('reports_team', 'read', 8000);

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function
  api.cycle_reports(uuid, uuid),
  api.recompute_results(uuid, uuid),
  api.release_results(uuid, uuid, boolean),
  api.cycle_report_ratees(uuid, uuid, text),
  api.reports_mine(uuid),
  api.reports_team(uuid)
from public, anon, authenticated;

grant execute on function
  api.cycle_reports(uuid, uuid),
  api.recompute_results(uuid, uuid),
  api.release_results(uuid, uuid, boolean),
  api.cycle_report_ratees(uuid, uuid, text),
  api.reports_mine(uuid),
  api.reports_team(uuid)
to authenticated;
