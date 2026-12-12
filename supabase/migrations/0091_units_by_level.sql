-- Orbit platform, migration 0091: the organisation list by level.
--
-- The functions of the list read the level of an entry from the
-- organisation's own definition. What they answer keeps its shape, with
-- `levelId` where `level` was.

-- ─── Reading the list ───────────────────────────────────────────────────────

create function app.org_level_in(ws uuid, level_id uuid) returns app.org_levels
language sql stable
set search_path = ''
as $$
  select l from app.org_levels l where l.workspace_id = ws and l.id = level_id
$$;

create function app.unit_path(ws uuid, unit_id uuid)
returns table (id uuid, level_id uuid, depth int)
language sql stable
set search_path = ''
as $$
  -- The entry and everything above it. depth 0 is the entry itself.
  with recursive up as (
    select o.id, o.level_id, o.parent_id, 0 as depth
    from app.org_units o
    where o.workspace_id = ws and o.id = unit_id
    union all
    select p.id, p.level_id, p.parent_id, up.depth + 1
    from up
    join app.org_units p on p.workspace_id = ws and p.id = up.parent_id
    where up.depth < 6
  )
  select up.id, up.level_id, up.depth from up
$$;

comment on function app.unit_path(uuid, uuid) is
  'An entry of the organisation list and every entry above it, the entry itself at depth 0.';

create function app.unit_tree(ws uuid, unit_id uuid) returns setof uuid
language sql stable
set search_path = ''
as $$
  -- The entry and everything below it.
  with recursive down as (
    select o.id, 0 as depth
    from app.org_units o
    where o.workspace_id = ws and o.id = unit_id
    union all
    select c.id, down.depth + 1
    from down
    join app.org_units c on c.workspace_id = ws and c.parent_id = down.id
    where down.depth < 6
  )
  select down.id from down
$$;

comment on function app.unit_tree(uuid, uuid) is
  'An entry of the organisation list and every entry below it.';

create function app.name_unit(ws uuid, unit_id uuid) returns uuid
language sql stable
set search_path = ''
as $$
  -- The entry written beside a person's name: the one above them at the
  -- level the organisation chose; their own where they sit above that
  -- level; none where the organisation writes none.
  select case
    when unit_id is null or s.name_level_id is null then null
    else coalesce(
      (select u.id from app.unit_path(ws, unit_id) u where u.level_id = s.name_level_id),
      (select u.id from app.unit_path(ws, unit_id) u where u.depth = 0)
    )
  end
  from (select 1) as one
  left join app.org_structures s on s.workspace_id = ws
$$;

comment on function app.name_unit(uuid, uuid) is
  'The entry written beside the name of somebody who holds the entry given, or null.';

create function app.unit_order(ws uuid)
returns table (id uuid, n bigint)
language sql stable
set search_path = ''
as $$
  -- The order the list is shown in: the top entries by name, each followed
  -- by what is inside it, by name, and so on down.
  with recursive walk as (
    select o.id, array[lower(o.name), o.id::text] as path, 1 as depth
    from app.org_units o
    where o.workspace_id = ws and o.parent_id is null
    union all
    select c.id, walk.path || array[lower(c.name), c.id::text], walk.depth + 1
    from walk
    join app.org_units c on c.workspace_id = ws and c.parent_id = walk.id
    where walk.depth < 6
  )
  select walk.id, row_number() over (order by walk.path) from walk
$$;

comment on function app.unit_order(uuid) is
  'Every entry of the organisation list with its number in the order the list is shown.';

create or replace function app.unit_ref(ws uuid, unit_id uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', o.id, 'name', o.name, 'code', o.code, 'isActive', o.is_active,
    'levelId', o.level_id
  )
  from app.org_units o
  where o.workspace_id = ws and o.id = unit_id
$$;

create function app.unit_place(ws uuid, unit_id uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(app.unit_ref(ws, u.id) order by u.depth desc), '[]'::jsonb)
  from app.unit_path(ws, unit_id) u
$$;

comment on function app.unit_place(uuid, uuid) is
  'A person''s place in the organisation: the entry they hold and those above it, from the top down.';

create or replace function app.person_ref(p app.people) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'displayName', p.display_name,
    'username', p.username,
    'unit', app.unit_ref(p.workspace_id, app.name_unit(p.workspace_id, p.org_unit_id)),
    'isActive', p.is_active
  )
$$;

comment on function app.person_ref(app.people) is
  'A person as an administrator is shown them where a person is named: with the username, the entry the organisation writes beside a name and whether they are active.';

create or replace function app.org_unit_json(o app.org_units) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', o.id,
    'name', o.name,
    'code', o.code,
    'isActive', o.is_active,
    'levelId', o.level_id,
    'parentId', o.parent_id,
    'externalId', o.external_id,
    'peopleCount', (
      select count(*) from app.people p
      where p.workspace_id = o.workspace_id
        and p.org_unit_id in (select app.unit_tree(o.workspace_id, o.id))
    ),
    'childCount', (
      select count(*) from app.org_units c
      where c.workspace_id = o.workspace_id and c.parent_id = o.id
    ),
    'updatedAt', app.iso(o.updated_at)
  )
$$;

drop function app.org_unit_free(uuid, text, uuid, text, text, uuid);

create function app.org_unit_free(
  ws uuid, level_id uuid, parent_id uuid, name text, code text, except_id uuid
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
      and o.level_id = org_unit_free.level_id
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
      and o.level_id = org_unit_free.level_id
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

-- ─── org_units ──────────────────────────────────────────────────────────────

create or replace function api.org_units(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  return app.ok(jsonb_build_object('items', (
    select coalesce(jsonb_agg(app.org_unit_json(o) order by t.n), '[]'::jsonb)
    from app.unit_order(ws) t
    join app.org_units o on o.workspace_id = ws and o.id = t.id
  )));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'org_units');
end
$$;

-- ─── save_org_unit ──────────────────────────────────────────────────────────

create or replace function api.save_org_unit(ws uuid, body text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_body jsonb;
  v_plan app.plans;
  v_level app.org_levels;
  v_above app.org_levels;
  v_parent_id uuid;
  v_parent app.org_units;
  v_name text;
  v_code text;
  v_unit app.org_units;
begin
  v_actor := app.actor(ws, 'HR_ADMIN', true);
  v_body := app.json_object(body, 2000, array['levelId', 'parentId', 'name', 'code']);
  v_level := app.org_level_in(ws, app.id_of(v_body, 'levelId'));
  if v_level.id is null then
    perform app.invalid('levelId', 'Choose a level of the organisation.');
  end if;
  v_parent_id := app.id_of(v_body, 'parentId');
  v_name := app.text_of(v_body, 'name', 100, true);
  v_code := app.org_unit_code(v_body);

  perform app.lock_usage(ws);
  -- Read again under the lock: the structure may have changed meanwhile.
  v_level := app.org_level_in(ws, v_level.id);
  if v_level.id is null then
    perform app.invalid('levelId', 'Choose a level of the organisation.');
  end if;
  v_plan := app.plan_of(ws);
  perform app.limit_reached(
    'orgUnits',
    (select count(*) from app.org_units o where o.workspace_id = ws),
    v_plan.max_org_units
  );
  if v_level.position = 1 then
    if v_parent_id is not null then
      perform app.invalid('parentId', 'A ' || v_level.singular || ' has no parent.');
    end if;
  else
    select l.* into v_above from app.org_levels l
    where l.workspace_id = ws and l.position = v_level.position - 1;
    select o.* into v_parent from app.org_units o
    where o.workspace_id = ws and o.id = v_parent_id;
    if v_parent.id is null
      or v_parent.level_id is distinct from v_above.id
      or not v_parent.is_active
    then
      perform app.invalid('parentId', 'Choose a ' || v_above.singular || '.');
    end if;
  end if;
  perform app.org_unit_free(ws, v_level.id, v_parent_id, v_name, v_code, null);

  perform app.charge(ws, app.cost('org_unit'), 'grow');
  insert into app.org_units as o (workspace_id, level_id, name, code, parent_id, updated_at)
  values (ws, v_level.id, v_name, v_code, v_parent_id, app.now_ms())
  returning o.* into v_unit;
  perform app.audit(
    ws, v_actor.id, 'ORG_UNIT_ADDED', 'ORG_UNIT', v_unit.id, app.unit_label(ws, v_unit.id),
    jsonb_build_object(
      'level', v_level.singular, 'parentId', v_parent_id, 'name', v_name, 'code', v_code
    ),
    'grow'
  );
  return app.ok(app.org_unit_json(v_unit));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'save_org_unit');
end
$$;

comment on function api.save_org_unit(uuid, text) is
  'Adds an entry to the organisation list: one of the top level, or one of a lower level inside an active entry of the level above.';

-- ─── update_org_unit ────────────────────────────────────────────────────────

create or replace function api.update_org_unit(ws uuid, unit_id uuid, body text) returns jsonb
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
  perform app.org_unit_free(ws, v_before.level_id, v_before.parent_id, v_name, v_code, v_before.id);

  update app.org_units o
  set name = v_name, code = v_code, is_active = v_active,
      updated_at = greatest(app.now_ms(), o.updated_at + interval '1 millisecond')
  where o.id = v_before.id
  returning o.* into v_after;

  v_facts := jsonb_build_object(
    'level', (app.org_level_in(ws, v_before.level_id)).singular, 'parentId', v_before.parent_id
  );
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

-- ─── delete_org_unit ────────────────────────────────────────────────────────

create or replace function api.delete_org_unit(ws uuid, unit_id uuid) returns jsonb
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
    where p.workspace_id = ws and p.org_unit_id = v_unit.id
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
      'level', (app.org_level_in(ws, v_unit.level_id)).singular, 'parentId', v_unit.parent_id,
      'name', v_unit.name, 'code', v_unit.code
    ),
    'always'
  );
  return app.ok('null'::jsonb);
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'delete_org_unit');
end
$$;

revoke all on all functions in schema app from public, anon, authenticated;
