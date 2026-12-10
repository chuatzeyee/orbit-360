-- Orbit platform, migration 0013: the organisation list, for administrators.

create function app.org_unit_in(ws uuid, unit_id uuid, for_update boolean default false)
returns app.org_units
language plpgsql
set search_path = ''
as $$
declare
  v_unit app.org_units;
begin
  if for_update then
    select o.* into v_unit from app.org_units o
    where o.workspace_id = ws and o.id = unit_id
    for update;
  else
    select o.* into v_unit from app.org_units o
    where o.workspace_id = ws and o.id = unit_id;
  end if;
  if v_unit.id is null then
    perform app.refuse('NOT_FOUND', 'There is no such entry.');
  end if;
  return v_unit;
end
$$;

comment on function app.org_unit_in(uuid, uuid, boolean) is
  'An entry of the organisation list by identifier, only within the workspace given.';

create function app.org_unit_json(o app.org_units) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', o.id,
    'name', o.name,
    'code', o.code,
    'isActive', o.is_active,
    'level', o.level,
    'parentId', o.parent_id,
    'externalId', o.external_id,
    'peopleCount', (
      select count(*) from app.people p
      where p.workspace_id = o.workspace_id
        and case o.level
          when 'DIVISION' then p.division_id
          when 'BRANCH' then p.branch_id
          else p.unit_id
        end = o.id
    ),
    'childCount', (
      select count(*) from app.org_units c
      where c.workspace_id = o.workspace_id and c.parent_id = o.id
    ),
    'updatedAt', app.iso(o.updated_at)
  )
$$;

create function app.org_unit_free(
  ws uuid, level text, parent_id uuid, name text, code text, except_id uuid
) returns void
language plpgsql
set search_path = ''
as $$
begin
  -- A name belongs to one entry among those of the same parent, and a code
  -- to one entry of its level, both without regard to case.
  if exists (
    select 1 from app.org_units o
    where o.workspace_id = ws
      and o.parent_id is not distinct from org_unit_free.parent_id
      and o.level = org_unit_free.level
      and lower(o.name) = lower(org_unit_free.name)
      and o.id is distinct from except_id
  ) then
    perform app.refuse(
      'ORG_UNIT_TAKEN', 'Another entry here already has that name.',
      jsonb_build_object('field', 'name')
    );
  end if;
  if exists (
    select 1 from app.org_units o
    where o.workspace_id = ws
      and o.level = org_unit_free.level
      and lower(o.code) = lower(org_unit_free.code)
      and o.id is distinct from except_id
  ) then
    perform app.refuse(
      'ORG_UNIT_TAKEN', 'Another entry of this level already has that code.',
      jsonb_build_object('field', 'code')
    );
  end if;
end
$$;

create function app.org_unit_code(body jsonb) returns text
language plpgsql immutable
set search_path = ''
as $$
declare
  v_code text := app.text_of(body, 'code', 20, true);
begin
  if v_code !~ '^[A-Za-z0-9&-]+$' then
    perform app.invalid('code', 'Use letters, digits, & and - only.');
  end if;
  return v_code;
end
$$;

-- ─── org_units ──────────────────────────────────────────────────────────────

create function api.org_units(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  -- Divisions by name, each followed by its Branches by name, each followed
  -- by its Units by name.
  return app.ok(jsonb_build_object('items', (
    select coalesce(jsonb_agg(app.org_unit_json(o) order by
      lower(coalesce(dd.name, d.name, o.name)), coalesce(dd.id, d.id, o.id),
      case when o.level = 'DIVISION' then 0 else 1 end,
      lower(case o.level when 'BRANCH' then o.name when 'UNIT' then d.name end),
      case o.level when 'BRANCH' then o.id when 'UNIT' then d.id end,
      case when o.level = 'UNIT' then 1 else 0 end,
      lower(o.name), o.id
    ), '[]'::jsonb)
    from app.org_units o
    left join app.org_units d on d.workspace_id = o.workspace_id and d.id = o.parent_id
    left join app.org_units dd on dd.workspace_id = d.workspace_id and dd.id = d.parent_id
    where o.workspace_id = ws
  )));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'org_units');
end
$$;

comment on function api.org_units(uuid) is
  'The whole organisation list of the workspace, active and retired, in the order it is shown.';

-- ─── save_org_unit ──────────────────────────────────────────────────────────

create function api.save_org_unit(ws uuid, body text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_body jsonb;
  v_plan app.plans;
  v_level text;
  v_parent_id uuid;
  v_parent app.org_units;
  v_name text;
  v_code text;
  v_unit app.org_units;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_body := app.json_object(body, 2000, array['level', 'parentId', 'name', 'code']);
  v_level := v_body ->> 'level';
  if v_level is null or v_level not in ('DIVISION', 'BRANCH', 'UNIT') then
    perform app.invalid('level', 'Must be DIVISION, BRANCH or UNIT.');
  end if;
  v_parent_id := app.id_of(v_body, 'parentId');
  v_name := app.text_of(v_body, 'name', 100, true);
  v_code := app.org_unit_code(v_body);

  perform app.lock_usage(ws);
  v_plan := app.plan_of(ws);
  perform app.limit_reached(
    'orgUnits',
    (select count(*) from app.org_units o where o.workspace_id = ws),
    v_plan.max_org_units
  );
  if v_level = 'DIVISION' then
    if v_parent_id is not null then
      perform app.invalid('parentId', 'A Division has no parent.');
    end if;
  else
    select o.* into v_parent from app.org_units o
    where o.workspace_id = ws and o.id = v_parent_id;
    if v_parent.id is null
      or v_parent.level <> (case v_level when 'BRANCH' then 'DIVISION' else 'BRANCH' end)
      or not v_parent.is_active
    then
      perform app.invalid(
        'parentId',
        case v_level when 'BRANCH' then 'Choose a Division.' else 'Choose a Branch.' end
      );
    end if;
  end if;
  perform app.org_unit_free(ws, v_level, v_parent_id, v_name, v_code, null);

  perform app.charge(ws, app.cost('org_unit'), 'grow');
  insert into app.org_units as o (workspace_id, level, name, code, parent_id, updated_at)
  values (ws, v_level, v_name, v_code, v_parent_id, app.now_ms())
  returning o.* into v_unit;
  perform app.audit(
    ws, v_actor.id, 'ORG_UNIT_ADDED', 'ORG_UNIT', v_unit.id, app.unit_label(ws, v_unit.id),
    jsonb_build_object('level', v_level, 'parentId', v_parent_id, 'name', v_name, 'code', v_code),
    'grow'
  );
  return app.ok(app.org_unit_json(v_unit));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'save_org_unit');
end
$$;

comment on function api.save_org_unit(uuid, text) is
  'Adds an entry to the organisation list: a Division, a Branch of an active Division, or a Unit of an active Branch.';

-- ─── update_org_unit ────────────────────────────────────────────────────────

create function api.update_org_unit(ws uuid, unit_id uuid, body text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_body jsonb;
  v_before app.org_units;
  v_after app.org_units;
  v_name text;
  v_code text;
  v_active boolean;
  v_facts jsonb;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_body := app.json_object(body, 2000, array['name', 'code', 'isActive']);
  v_name := app.text_of(v_body, 'name', 100, true);
  v_code := app.org_unit_code(v_body);
  if jsonb_typeof(v_body -> 'isActive') is distinct from 'boolean' then
    perform app.invalid('isActive', 'Must be true or false.');
  end if;
  v_active := (v_body ->> 'isActive')::boolean;

  perform app.lock_usage(ws);
  v_before := app.org_unit_in(ws, unit_id, true);
  if v_before.name = v_name and v_before.code = v_code and v_before.is_active = v_active then
    return app.ok(app.org_unit_json(v_before));
  end if;
  perform app.org_unit_free(ws, v_before.level, v_before.parent_id, v_name, v_code, v_before.id);

  update app.org_units o
  set name = v_name, code = v_code, is_active = v_active,
      updated_at = greatest(app.now_ms(), o.updated_at + interval '1 millisecond')
  where o.id = v_before.id
  returning o.* into v_after;

  v_facts := jsonb_build_object('level', v_before.level, 'parentId', v_before.parent_id);
  if v_before.name <> v_name then
    v_facts := v_facts || jsonb_build_object('nameBefore', v_before.name, 'nameAfter', v_name);
  end if;
  if v_before.code <> v_code then
    v_facts := v_facts || jsonb_build_object('codeBefore', v_before.code, 'codeAfter', v_code);
  end if;
  if v_before.is_active <> v_active then
    v_facts := v_facts || jsonb_build_object(
      'isActiveBefore', v_before.is_active, 'isActiveAfter', v_active
    );
  end if;
  perform app.audit(
    ws, v_actor.id, 'ORG_UNIT_CHANGED', 'ORG_UNIT', v_after.id,
    app.unit_label(ws, v_after.id), v_facts, 'light'
  );
  return app.ok(app.org_unit_json(v_after));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'update_org_unit');
end
$$;

comment on function api.update_org_unit(uuid, uuid, text) is
  'Renames, recodes, retires or restores an entry. Its level and its parent never change.';

-- ─── delete_org_unit ────────────────────────────────────────────────────────

create function api.delete_org_unit(ws uuid, unit_id uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_unit app.org_units;
  v_label text;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  perform app.lock_usage(ws);
  v_unit := app.org_unit_in(ws, unit_id, true);
  if exists (
    select 1 from app.people p
    where p.workspace_id = ws
      and (p.division_id = v_unit.id or p.branch_id = v_unit.id or p.unit_id = v_unit.id)
  ) or exists (
    select 1 from app.org_units c
    where c.workspace_id = ws and c.parent_id = v_unit.id
  ) then
    perform app.refuse(
      'ORG_UNIT_IN_USE', 'People or entries below it use this entry. Retire it instead.'
    );
  end if;
  v_label := app.unit_label(ws, v_unit.id);
  delete from app.org_units o where o.id = v_unit.id;
  perform app.credit(ws, app.cost('org_unit'));
  perform app.audit(
    ws, v_actor.id, 'ORG_UNIT_REMOVED', 'ORG_UNIT', v_unit.id, v_label,
    jsonb_build_object(
      'level', v_unit.level, 'parentId', v_unit.parent_id,
      'name', v_unit.name, 'code', v_unit.code
    ),
    'always'
  );
  return app.ok('null'::jsonb);
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'delete_org_unit');
end
$$;

comment on function api.delete_org_unit(uuid, uuid) is
  'Removes an entry that nobody holds and nothing sits below. Otherwise it can only be retired.';

-- ─── Kinds and grants ───────────────────────────────────────────────────────

insert into app.function_kinds (name, kind, max_body_bytes) values
  ('org_units', 'read', 8000),
  ('save_org_unit', 'write', 8000),
  ('update_org_unit', 'write', 8000),
  ('delete_org_unit', 'write', 8000);

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function
  api.org_units(uuid),
  api.save_org_unit(uuid, text),
  api.update_org_unit(uuid, uuid, text),
  api.delete_org_unit(uuid, uuid)
from public, anon, authenticated;

grant execute on function
  api.org_units(uuid),
  api.save_org_unit(uuid, text),
  api.update_org_unit(uuid, uuid, text),
  api.delete_org_unit(uuid, uuid)
to authenticated;
