-- Runs as the browser calls them: the list, one run, a new one, deleting one,
-- its reviewees, its assignments and its report template. Reviewees,
-- assignments and the template can change only while the run is a draft, and
-- every such change is made under the run's row lock.
--
-- Lock order, kept by every function: the run's row first, then the
-- workspace's usage row.

create function app.cycle_in(ws uuid, cycle_id uuid, lock_mode text default null)
returns app.cycles
language plpgsql
set search_path = ''
as $$
declare
  v_cycle app.cycles;
begin
  if lock_mode = 'update' then
    select c.* into v_cycle from app.cycles c
    where c.workspace_id = ws and c.id = cycle_in.cycle_id for update;
  elsif lock_mode = 'share' then
    select c.* into v_cycle from app.cycles c
    where c.workspace_id = ws and c.id = cycle_in.cycle_id for share;
  else
    select c.* into v_cycle from app.cycles c
    where c.workspace_id = ws and c.id = cycle_in.cycle_id;
  end if;
  if v_cycle.id is null then
    perform app.refuse('NOT_FOUND', 'There is no such run.');
  end if;
  return v_cycle;
end
$$;

comment on function app.cycle_in(uuid, uuid, text) is
  'A run by identifier, only within the workspace given, with the lock asked for.';

create function app.cycle_must_be_draft(c app.cycles) returns void
language plpgsql
set search_path = ''
as $$
begin
  if c.status <> 'DRAFT' then
    perform app.refuse(
      'CYCLE_NOT_DRAFT', 'This can change only while the run is a draft.',
      jsonb_build_object('status', c.status)
    );
  end if;
end
$$;

create function app.date_of(body jsonb, key text) returns date
language plpgsql immutable
set search_path = ''
as $$
begin
  if jsonb_typeof(body -> key) is distinct from 'string'
    or body ->> key !~ '^\d{4}-\d{2}-\d{2}$'
  then
    perform app.invalid(key, 'Must be a date, as YYYY-MM-DD.');
  end if;
  begin
    return (body ->> key)::date;
  exception when others then
    perform app.invalid(key, 'Must be a date, as YYYY-MM-DD.');
  end;
end
$$;

-- The page of a list: 1-based, at most 200 rows.
create function app.page_of(filter jsonb, out page_offset int, out page_size int)
language plpgsql immutable
set search_path = ''
as $$
declare
  v_page int := 1;
begin
  page_size := 50;
  if filter ? 'pageSize' then
    page_size := app.doc_int(filter -> 'pageSize', 'pageSize');
  end if;
  if filter ? 'page' then
    v_page := app.doc_int(filter -> 'page', 'page');
  end if;
  if page_size not between 1 and 200 then
    perform app.invalid('pageSize', 'Must be from 1 to 200.');
  end if;
  if v_page < 1 then
    perform app.invalid('page', 'Must be 1 or more.');
  end if;
  page_offset := (v_page - 1) * page_size;
end
$$;

create function app.version_ref(ws uuid, version_id uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', v.id, 'title', v.canonical_text::jsonb ->> 'title', 'versionNumber', v.version_number
  )
  from app.survey_versions v where v.workspace_id = ws and v.id = version_id
$$;

create function app.cycle_summary(c app.cycles) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id,
    'name', c.name,
    'surveyVersion', app.version_ref(c.workspace_id, c.survey_version_id),
    'status', c.status,
    'startDate', c.start_date,
    'endDate', c.end_date,
    'isPastEndDate', c.end_date < app.today(),
    'assignmentCount', (select count(*) from app.assignments a where a.cycle_id = c.id),
    'submittedAssignmentCount', (
      select count(*) from app.assignments a where a.cycle_id = c.id and a.status = 'SUBMITTED'
    ),
    'resultsStatus', c.results_status,
    'resultsComputedAt', app.iso(c.results_computed_at),
    'resultsReleased', c.results_released,
    'createdAt', app.iso(c.created_at)
  )
$$;

create function app.cycle_detail(c app.cycles) returns jsonb
language sql stable
set search_path = ''
as $$
  select app.cycle_summary(c) || jsonb_build_object(
    'description', c.description,
    'raterGroups', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'raterGroupType', g.group_type,
        'isAnonymous', g.is_anonymous,
        'minimum', g.min_responses,
        'assignmentCount', (
          select count(*) from app.assignments a
          where a.cycle_id = c.id and a.rater_group_type = g.group_type
        )
      ) order by array_position(array['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'], g.group_type)),
      '[]'::jsonb)
      from app.cycle_rater_groups g where g.cycle_id = c.id
    ),
    'minimum', (
      select max(g.min_responses) from app.cycle_rater_groups g where g.cycle_id = c.id
    ),
    'rateeCount', (select count(*) from app.cycle_ratees r where r.cycle_id = c.id),
    'rateesWithoutAssignmentsCount', (
      select count(*) from app.cycle_ratees r
      where r.cycle_id = c.id and not exists (
        select 1 from app.assignments a where a.cycle_id = c.id and a.ratee_id = r.person_id
      )
    ),
    'reportTemplateVersionId', c.report_template_version_id,
    'reservedBytes', c.reserved_bytes,
    'createdBy', app.person_ref_of(c.workspace_id, c.created_by),
    'activatedBy', app.person_ref_of(c.workspace_id, c.activated_by),
    'activatedAt', app.iso(c.activated_at),
    'closedBy', app.person_ref_of(c.workspace_id, c.closed_by),
    'closedAt', app.iso(c.closed_at),
    'archivedBy', app.person_ref_of(c.workspace_id, c.archived_by),
    'archivedAt', app.iso(c.archived_at),
    'resultsReleaseChangedBy', app.person_ref_of(c.workspace_id, c.results_release_changed_by),
    'resultsReleaseChangedAt', app.iso(c.results_release_changed_at)
  )
$$;

create function app.assignment_json(a app.assignments) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', a.id,
    'rater', app.person_ref_of(a.workspace_id, a.rater_id),
    'ratee', app.person_ref_of(a.workspace_id, a.ratee_id),
    'raterGroupType', a.rater_group_type,
    'status', a.status
  )
$$;

comment on function app.assignment_json(app.assignments) is
  'An assignment as an administrator sees it: who reviews whom, in which group, and how far it is. Nothing of its answers, and not the account it belongs to.';

-- What the rows of a run count as, to give back when it is deleted.
create function app.cycle_bytes(c app.cycles) returns bigint
language sql stable
set search_path = ''
as $$
  select app.cost('cycle') + coalesce(octet_length(c.description), 0)
    + (select count(*) from app.cycle_rater_groups g where g.cycle_id = c.id) * app.cost('rater_group')
    + (select count(*) from app.cycle_ratees r where r.cycle_id = c.id) * app.cost('ratee')
    + (select count(*) from app.assignments a where a.cycle_id = c.id) * app.cost('assignment')
    + case when c.status = 'ACTIVE' then 0 else (
        select coalesce(sum(app.cost('answer') + app.answer_bytes(r)), 0)
        from app.responses r join app.assignments a on a.id = r.assignment_id
        where a.cycle_id = c.id
      ) end
$$;


create function api.cycles(ws uuid, filter text default '{}') returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_filter jsonb;
  v_status text;
  v_search text;
  v_offset int;
  v_size int;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  v_filter := app.json_object(
    coalesce(filter, '{}'), 2000, array['status', 'search', 'includeArchived', 'page', 'pageSize']
  );
  v_status := v_filter ->> 'status';
  if v_status is not null and v_status not in ('DRAFT', 'ACTIVE', 'CLOSED', 'ARCHIVED') then
    perform app.invalid('status', 'Must be DRAFT, ACTIVE, CLOSED or ARCHIVED.');
  end if;
  v_search := lower(app.text_of(v_filter, 'search', 100, false));
  select p.page_offset, p.page_size into v_offset, v_size from app.page_of(v_filter) p;
  return app.ok((
    with matching as (
      select c from app.cycles c
      where c.workspace_id = ws
        and (v_status is null or c.status = v_status)
        and (c.status <> 'ARCHIVED' or v_status = 'ARCHIVED'
          or v_filter -> 'includeArchived' = 'true'::jsonb)
        and (v_search is null or position(v_search in lower(c.name)) > 0)
    )
    select jsonb_build_object(
      'items', coalesce((
        select jsonb_agg(app.cycle_summary(p.c) order by (p.c).created_at desc, (p.c).id)
        from (
          select m.c from matching m
          order by (m.c).created_at desc, (m.c).id offset v_offset limit v_size
        ) p
      ), '[]'::jsonb),
      'total', (select count(*) from matching)
    )
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'cycles');
end
$$;

comment on function api.cycles(uuid, text) is
  'The runs of the workspace, newest first, a page at a time.';


create function api.cycle(ws uuid, cycle_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  return app.ok(app.cycle_detail(app.cycle_in(ws, cycle_id)));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'cycle');
end
$$;

comment on function api.cycle(uuid, uuid) is
  'One run with its groups, its counts and its stamps.';


create function api.create_cycle(ws uuid, body text) returns jsonb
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
  v_cycle app.cycles;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_body := app.json_object(body, 6000, array[
    'name', 'description', 'surveyVersionId', 'startDate', 'endDate', 'raterGroups', 'minimum'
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
  -- A new run starts on the latest version of the standard template.
  select v.id into v_template
  from app.report_template_versions v
  join app.report_templates t on t.id = v.template_id
  where t.is_standard
  order by v.version_number desc limit 1;

  perform app.charge(
    ws,
    app.cost('cycle') + coalesce(octet_length(v_description), 0)
      + cardinality(v_groups) * app.cost('rater_group'),
    'grow'
  );
  insert into app.cycles as c (
    workspace_id, name, description, start_date, end_date, survey_version_id,
    report_template_version_id, created_at, created_by
  ) values (
    ws, v_name, v_description, v_start, v_end, v_version.id, v_template, app.now_ms(), v_actor.id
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
      'raterGroups', to_jsonb(v_groups), 'minimum', v_minimum
    ),
    'grow'
  );
  return app.ok(app.cycle_detail(v_cycle));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'create_cycle');
end
$$;

comment on function api.create_cycle(uuid, text) is
  'A new run, as a draft, bound to a questionnaire version on offer and to the standard report template.';


create function api.delete_cycle(ws uuid, cycle_id uuid, confirm_name text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
  v_bytes bigint;
  v_assignments bigint;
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
  'Deletes a draft or a closed run with everything of it, answers included, and gives its bytes back. The name must be typed.';


create function api.cycle_ratees(ws uuid, cycle_id uuid) returns jsonb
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
  return app.ok(jsonb_build_object('items', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'ratee', app.person_ref(p),
      'manager', app.person_ref_of(ws, coalesce(r.manager_at_close, p.manager_id)),
      'assignmentCount', (
        select count(*) from app.assignments a
        where a.cycle_id = v_cycle.id and a.ratee_id = p.id
      ),
      'groups', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'raterGroupType', g.group_type,
          'assignedCount', n.assigned,
          'cannotReachMinimum', g.is_anonymous and n.assigned < g.min_responses
        ) order by array_position(array['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'], g.group_type)),
        '[]'::jsonb)
        from app.cycle_rater_groups g
        cross join lateral (
          select count(*) as assigned from app.assignments a
          where a.cycle_id = v_cycle.id and a.ratee_id = p.id
            and a.rater_group_type = g.group_type
        ) n
        where g.cycle_id = v_cycle.id
      )
    ) order by lower(p.display_name), p.id), '[]'::jsonb)
    from app.cycle_ratees r
    join app.people p on p.workspace_id = r.workspace_id and p.id = r.person_id
    where r.cycle_id = v_cycle.id
  )));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'cycle_ratees');
end
$$;

comment on function api.cycle_ratees(uuid, uuid) is
  'The reviewees of a run, each with how many reviewers each group has.';


create function api.set_cycle_ratees(ws uuid, cycle_id uuid, people text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_plan app.plans;
  v_cycle app.cycles;
  v_list jsonb;
  v_wanted uuid[];
  v_unknown uuid[];
  v_inactive uuid[];
  v_added int;
  v_removed int;
  v_dropped int;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  if people is null or octet_length(people) > 8000 then
    perform app.invalid('people', 'Send the list of reviewees, at most 8000 bytes.');
  end if;
  begin
    v_list := people::jsonb;
  exception when others then
    perform app.invalid('people', 'Must be a list of identifiers.');
  end;
  perform app.doc_list(v_list, 'people', 200);
  if exists (select 1 from jsonb_array_elements(v_list) e where not app.is_id(e.value)) then
    perform app.invalid('people', 'Must be a list of identifiers.');
  end if;
  select coalesce(array_agg(distinct e.value::uuid), '{}') into v_wanted
  from jsonb_array_elements_text(v_list) e;

  v_cycle := app.cycle_in(ws, cycle_id, 'update');
  perform app.cycle_must_be_draft(v_cycle);
  perform app.lock_usage(ws);
  v_plan := app.plan_of(ws);
  if cardinality(v_wanted) > v_plan.max_ratees then
    perform app.limit_reached('ratees', cardinality(v_wanted), v_plan.max_ratees);
  end if;

  -- Someone already on the list may stay though deactivated since; a person
  -- being added must exist here and be active.
  select coalesce(array_agg(x.id) filter (where p.id is null), '{}'),
         coalesce(array_agg(x.id) filter (where p.id is not null and not p.is_active), '{}')
  into v_unknown, v_inactive
  from unnest(v_wanted) x(id)
  left join app.people p on p.workspace_id = ws and p.id = x.id
  where not exists (
    select 1 from app.cycle_ratees r where r.cycle_id = v_cycle.id and r.person_id = x.id
  );
  if cardinality(v_unknown) > 0 or cardinality(v_inactive) > 0 then
    perform app.refuse(
      'CYCLE_PERSON_NOT_AVAILABLE', 'Someone on the list is not an active person of this workspace.',
      jsonb_build_object(
        'notFoundUserIds', to_jsonb(v_unknown), 'deactivatedUserIds', to_jsonb(v_inactive)
      )
    );
  end if;

  select count(*) into v_dropped from app.assignments a
  where a.cycle_id = v_cycle.id and not (a.ratee_id = any (v_wanted));
  with gone as (
    delete from app.cycle_ratees r
    where r.cycle_id = v_cycle.id and not (r.person_id = any (v_wanted))
    returning 1
  )
  select count(*) into v_removed from gone;
  with come as (
    insert into app.cycle_ratees (cycle_id, person_id, workspace_id)
    select v_cycle.id, x.id, ws from unnest(v_wanted) x(id)
    on conflict on constraint cycle_ratees_pkey do nothing
    returning 1
  )
  select count(*) into v_added from come;

  if v_removed > 0 or v_dropped > 0 then
    perform app.credit(
      ws, v_removed * app.cost('ratee')::bigint + v_dropped * app.cost('assignment')::bigint
    );
  end if;
  if v_added > 0 then
    perform app.charge(ws, v_added * app.cost('ratee')::bigint, 'grow');
  end if;
  if v_added > 0 or v_removed > 0 then
    perform app.audit(
      ws, v_actor.id, 'CYCLE_RATEES_CHANGED', 'CYCLE', v_cycle.id, v_cycle.name,
      jsonb_build_object(
        'addedCount', v_added, 'removedCount', v_removed, 'removedAssignmentCount', v_dropped
      ),
      case when v_added > 0 then 'grow' else 'light' end
    );
  end if;
  return app.ok(jsonb_build_object(
    'addedCount', v_added, 'removedCount', v_removed, 'removedAssignmentCount', v_dropped,
    'rateeCount', cardinality(v_wanted)
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'set_cycle_ratees');
end
$$;

comment on function api.set_cycle_ratees(uuid, uuid, text) is
  'Sets the list of reviewees of a draft run: who is not on the list sent leaves it, with the assignments about them.';


create function api.cycle_assignments(ws uuid, cycle_id uuid, filter text default '{}')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
  v_filter jsonb;
  v_ratee uuid;
  v_rater uuid;
  v_group text;
  v_status text;
  v_offset int;
  v_size int;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  v_filter := app.json_object(coalesce(filter, '{}'), 2000, array[
    'rateeId', 'raterId', 'raterGroupType', 'status', 'page', 'pageSize'
  ]);
  v_ratee := app.id_of(v_filter, 'rateeId');
  v_rater := app.id_of(v_filter, 'raterId');
  v_group := v_filter ->> 'raterGroupType';
  v_status := v_filter ->> 'status';
  select p.page_offset, p.page_size into v_offset, v_size from app.page_of(v_filter) p;
  v_cycle := app.cycle_in(ws, cycle_id);
  return app.ok((
    with matching as (
      select a, lower(rr.display_name) as rater_name, lower(re.display_name) as ratee_name
      from app.assignments a
      join app.people rr on rr.id = a.rater_id
      join app.people re on re.id = a.ratee_id
      where a.cycle_id = v_cycle.id
        and (v_ratee is null or a.ratee_id = v_ratee)
        and (v_rater is null or a.rater_id = v_rater)
        and (v_group is null or a.rater_group_type = v_group)
        and (v_status is null or a.status = v_status)
    )
    select jsonb_build_object(
      'items', coalesce((
        select jsonb_agg(app.assignment_json(p.a) order by p.ratee_name, p.rater_name, (p.a).id)
        from (
          select m.* from matching m
          order by m.ratee_name, m.rater_name, (m.a).id offset v_offset limit v_size
        ) p
      ), '[]'::jsonb),
      'total', (select count(*) from matching)
    )
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'cycle_assignments');
end
$$;

comment on function api.cycle_assignments(uuid, uuid, text) is
  'The assignments of a run, a page at a time: who reviews whom and how far each is. Never an answer.';


create function api.add_assignments(ws uuid, cycle_id uuid, assignment_rows text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_plan app.plans;
  v_cycle app.cycles;
  v_rows jsonb;
  v_row jsonb;
  v_at int := -1;
  v_rater app.people;
  v_ratee app.people;
  v_group text;
  v_held text;
  v_existing app.assignments;
  v_ids uuid[] := '{}';
  v_id uuid;
  v_count int;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  if assignment_rows is null or octet_length(assignment_rows) > 80000 then
    perform app.invalid('rows', 'Send the assignments to add, at most 80000 bytes.');
  end if;
  begin
    v_rows := assignment_rows::jsonb;
  exception when others then
    perform app.invalid('rows', 'Must be a list of assignments.');
  end;
  perform app.doc_list(v_rows, 'rows', 400);
  v_count := jsonb_array_length(v_rows);
  if v_count = 0 then
    perform app.invalid('rows', 'Send at least one assignment.');
  end if;

  v_cycle := app.cycle_in(ws, cycle_id, 'update');
  perform app.cycle_must_be_draft(v_cycle);
  perform app.lock_usage(ws);
  v_plan := app.plan_of(ws);
  if (select count(*) from app.assignments a where a.cycle_id = v_cycle.id) + v_count
    > v_plan.max_assignments
  then
    perform app.limit_reached('assignments', v_plan.max_assignments, v_plan.max_assignments);
  end if;
  perform app.charge(ws, v_count * app.cost('assignment')::bigint, 'grow');

  -- Every row is checked on its own, whatever the browser's plan said.
  for v_row in select value from jsonb_array_elements(v_rows) loop
    v_at := v_at + 1;
    perform app.doc_keys(v_row, 'rows.' || v_at, array['raterId', 'rateeId', 'raterGroupType']);
    if not app.is_id(v_row -> 'raterId') or not app.is_id(v_row -> 'rateeId') then
      perform app.invalid('rows.' || v_at, 'The reviewer and the reviewee must be identifiers.');
    end if;
    v_group := v_row ->> 'raterGroupType';
    if jsonb_typeof(v_row -> 'raterGroupType') is distinct from 'string'
      or v_group not in ('SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT')
    then
      perform app.invalid('rows.' || v_at || '.raterGroupType', 'There is no such group.');
    end if;
    v_rater := null;
    v_ratee := null;
    select p.* into v_rater from app.people p
    where p.workspace_id = ws and p.id = (v_row ->> 'raterId')::uuid;
    if v_rater.id is null or not v_rater.is_active then
      perform app.refuse(
        'CYCLE_PERSON_NOT_AVAILABLE', 'A reviewer is not an active person of this workspace.',
        jsonb_build_object(
          'row', v_at,
          'notFoundUserIds', case when v_rater.id is null
            then jsonb_build_array(v_row -> 'raterId') else '[]'::jsonb end,
          'deactivatedUserIds', case when v_rater.id is not null
            then jsonb_build_array(v_row -> 'raterId') else '[]'::jsonb end
        )
      );
    end if;
    select p.* into v_ratee
    from app.cycle_ratees r
    join app.people p on p.workspace_id = r.workspace_id and p.id = r.person_id
    where r.cycle_id = v_cycle.id and r.person_id = (v_row ->> 'rateeId')::uuid;
    if v_ratee.id is null then
      perform app.refuse(
        'ASSIGNMENT_RATEE_NOT_IN_CYCLE', 'That person is not a reviewee of this run.',
        jsonb_build_object('row', v_at)
      );
    end if;
    if not exists (
      select 1 from app.cycle_rater_groups g
      where g.cycle_id = v_cycle.id and g.group_type = v_group
    ) then
      perform app.refuse(
        'ASSIGNMENT_RATER_GROUP_NOT_IN_USE', 'This run does not use that group.',
        jsonb_build_object('row', v_at)
      );
    end if;
    if (v_group = 'SELF') <> (v_rater.id = v_ratee.id) then
      perform app.refuse(
        'ASSIGNMENT_SELF_RULE_BROKEN',
        'A self review is of oneself, and no other group may be.',
        jsonb_build_object('row', v_at)
      );
    end if;
    v_held := case
      when v_ratee.manager_id = v_rater.id then 'MANAGER'
      when v_rater.manager_id = v_ratee.id then 'DIRECT_REPORT'
    end;
    if v_group in ('MANAGER', 'DIRECT_REPORT') and v_held is distinct from v_group then
      perform app.refuse(
        'ASSIGNMENT_RELATIONSHIP_NOT_HELD',
        'The reporting line does not hold that relationship between the two.',
        jsonb_build_object('row', v_at, 'recordedRaterGroupType', v_held)
      );
    end if;
    select a.* into v_existing from app.assignments a
    where a.cycle_id = v_cycle.id and a.rater_id = v_rater.id and a.ratee_id = v_ratee.id;
    if v_existing.id is not null then
      perform app.refuse(
        'ASSIGNMENT_ALREADY_EXISTS', 'That reviewer already reviews that person in this run.',
        jsonb_build_object(
          'row', v_at, 'assignmentId', v_existing.id,
          'raterGroupType', v_existing.rater_group_type
        )
      );
    end if;
    insert into app.assignments as a (workspace_id, cycle_id, rater_id, ratee_id, rater_group_type)
    values (ws, v_cycle.id, v_rater.id, v_ratee.id, v_group)
    returning a.id into v_id;
    v_ids := array_append(v_ids, v_id);
  end loop;

  perform app.audit(
    ws, v_actor.id,
    case when v_count = 1 then 'ASSIGNMENT_ADDED' else 'ASSIGNMENTS_GENERATED' end,
    'CYCLE', v_cycle.id, v_cycle.name,
    case when v_count = 1
      then jsonb_build_object(
        'assignmentId', v_ids[1], 'raterId', v_rows -> 0 -> 'raterId',
        'rateeId', v_rows -> 0 -> 'rateeId', 'raterGroupType', v_rows -> 0 -> 'raterGroupType'
      )
      else jsonb_build_object('addedCount', v_count)
    end,
    'grow'
  );
  return app.ok(jsonb_build_object('addedCount', v_count, 'assignmentIds', to_jsonb(v_ids)));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'add_assignments');
end
$$;

comment on function api.add_assignments(uuid, uuid, text) is
  'Adds assignments to a draft run, all or none. Each row is checked here: the reviewer is active, the reviewee is on the list, the group is in use, the self rule, the reporting line, and no second review of the same person by the same reviewer.';


create function api.remove_assignment(ws uuid, cycle_id uuid, assignment_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
  v_assignment app.assignments;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_cycle := app.cycle_in(ws, cycle_id, 'update');
  select a.* into v_assignment from app.assignments a
  where a.workspace_id = ws and a.cycle_id = v_cycle.id and a.id = assignment_id;
  if v_assignment.id is null then
    perform app.refuse('NOT_FOUND', 'There is no such assignment.');
  end if;
  perform app.cycle_must_be_draft(v_cycle);
  delete from app.assignments a where a.id = v_assignment.id;
  perform app.credit(ws, app.cost('assignment'));
  perform app.audit(
    ws, v_actor.id, 'ASSIGNMENT_REMOVED', 'CYCLE', v_cycle.id, v_cycle.name,
    jsonb_build_object(
      'assignmentId', v_assignment.id, 'raterId', v_assignment.rater_id,
      'rateeId', v_assignment.ratee_id, 'raterGroupType', v_assignment.rater_group_type
    ),
    'light'
  );
  return app.ok('null'::jsonb);
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'remove_assignment');
end
$$;

comment on function api.remove_assignment(uuid, uuid, uuid) is
  'Removes one assignment of a draft run.';


create function app.cycle_template_json(c app.cycles) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'template', jsonb_build_object('id', t.id, 'name', t.name, 'isStandard', t.is_standard),
    'version', app.template_version_json(v, false),
    'isFrozen', c.status <> 'DRAFT'
  )
  from app.report_template_versions v
  join app.report_templates t on t.id = v.template_id
  where v.id = c.report_template_version_id
$$;

create function api.cycle_template(ws uuid, cycle_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  return app.ok(app.cycle_template_json(app.cycle_in(ws, cycle_id)));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'cycle_template');
end
$$;

comment on function api.cycle_template(uuid, uuid) is
  'The report template version a run is bound to, and whether the binding is frozen.';


create function api.bind_template(ws uuid, cycle_id uuid, version_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_cycle app.cycles;
  v_version app.report_template_versions;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_cycle := app.cycle_in(ws, cycle_id, 'update');
  select v.* into v_version from app.report_template_versions v
  where v.id = version_id and (v.workspace_id is null or v.workspace_id = ws);
  if v_version.id is null then
    perform app.refuse('NOT_FOUND', 'There is no such report template.');
  end if;
  if v_cycle.status <> 'DRAFT' then
    perform app.refuse(
      'CYCLE_REPORT_TEMPLATE_FROZEN',
      'The report template of a run is fixed once the run has started.',
      jsonb_build_object('status', v_cycle.status)
    );
  end if;
  if v_cycle.report_template_version_id <> v_version.id then
    update app.cycles c set report_template_version_id = v_version.id
    where c.id = v_cycle.id
    returning c.* into v_cycle;
    perform app.audit(
      ws, v_actor.id, 'CYCLE_REPORT_TEMPLATE_CHANGED', 'CYCLE', v_cycle.id, v_cycle.name,
      jsonb_build_object(
        'templateId', v_version.template_id, 'versionId', v_version.id,
        'versionNumber', v_version.version_number
      ),
      'light'
    );
  end if;
  return app.ok(app.cycle_template_json(v_cycle));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'bind_template');
end
$$;

comment on function api.bind_template(uuid, uuid, uuid) is
  'Binds a draft run to a version of the standard template or of one of the workspace''s own.';


create function api.generation_inputs(ws uuid, cycle_id uuid) returns jsonb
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
    'status', v_cycle.status,
    'raterGroups', (
      select coalesce(jsonb_agg(g.group_type), '[]'::jsonb)
      from app.cycle_rater_groups g where g.cycle_id = v_cycle.id
    ),
    'rateeIds', (
      select coalesce(jsonb_agg(r.person_id), '[]'::jsonb)
      from app.cycle_ratees r where r.cycle_id = v_cycle.id
    ),
    'people', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'managerId', p.manager_id, 'isActive', p.is_active
      )), '[]'::jsonb)
      from app.people p where p.workspace_id = ws
    ),
    'assignments', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', a.id, 'raterId', a.rater_id, 'rateeId', a.ratee_id,
        'raterGroupType', a.rater_group_type
      )), '[]'::jsonb)
      from app.assignments a where a.cycle_id = v_cycle.id
    )
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'generation_inputs');
end
$$;

comment on function api.generation_inputs(uuid, uuid) is
  'What the engine needs to plan assignments from the reporting line: the groups in use, the reviewees, who reports to whom, and the assignments there already.';


insert into app.function_kinds (name, kind, max_body_bytes) values
  ('cycles', 'read', 8000),
  ('cycle', 'read', 8000),
  ('create_cycle', 'write', 8000),
  ('delete_cycle', 'write', 8000),
  ('cycle_ratees', 'read', 8000),
  ('set_cycle_ratees', 'write', 8000),
  ('cycle_assignments', 'read', 8000),
  ('add_assignments', 'write', 100000),
  ('remove_assignment', 'write', 8000),
  ('cycle_template', 'read', 8000),
  ('bind_template', 'write', 8000),
  ('generation_inputs', 'read', 8000);

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function
  api.cycles(uuid, text),
  api.cycle(uuid, uuid),
  api.create_cycle(uuid, text),
  api.delete_cycle(uuid, uuid, text),
  api.cycle_ratees(uuid, uuid),
  api.set_cycle_ratees(uuid, uuid, text),
  api.cycle_assignments(uuid, uuid, text),
  api.add_assignments(uuid, uuid, text),
  api.remove_assignment(uuid, uuid, uuid),
  api.cycle_template(uuid, uuid),
  api.bind_template(uuid, uuid, uuid),
  api.generation_inputs(uuid, uuid)
from public, anon, authenticated;

grant execute on function
  api.cycles(uuid, text),
  api.cycle(uuid, uuid),
  api.create_cycle(uuid, text),
  api.delete_cycle(uuid, uuid, text),
  api.cycle_ratees(uuid, uuid),
  api.set_cycle_ratees(uuid, uuid, text),
  api.cycle_assignments(uuid, uuid, text),
  api.add_assignments(uuid, uuid, text),
  api.remove_assignment(uuid, uuid, uuid),
  api.cycle_template(uuid, uuid),
  api.bind_template(uuid, uuid, uuid),
  api.generation_inputs(uuid, uuid)
to authenticated;
