-- Orbit platform, migration 0093: an organisation defines its own structure.
--
-- The levels travel with the site settings, so that every page has the
-- organisation's words from a read it makes anyway. A super administrator
-- saves the whole ordered list at once: names, order, what is added and what
-- is taken away. A level that holds entries is removed by a function of its
-- own, which moves its people and the entries below it up, and loses nobody.

-- ─── Reading the structure ──────────────────────────────────────────────────

create function app.org_structure_json(ws uuid, counted boolean default false) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'levels', (
      select coalesce(jsonb_agg(
        jsonb_build_object('id', l.id, 'singular', l.singular, 'plural', l.plural)
        || case when counted then jsonb_build_object(
          'unitCount', (
            select count(*) from app.org_units o
            where o.workspace_id = ws and o.level_id = l.id
          ),
          'peopleCount', (
            select count(*) from app.people p
            join app.org_units o on o.workspace_id = p.workspace_id and o.id = p.org_unit_id
            where p.workspace_id = ws and o.level_id = l.id
          )
        ) else '{}'::jsonb end
        order by l.position
      ), '[]'::jsonb)
      from app.org_levels l where l.workspace_id = ws
    ),
    'nameLevelId', (select s.name_level_id from app.org_structures s where s.workspace_id = ws),
    'editCounter', coalesce(
      (select s.edit_counter from app.org_structures s where s.workspace_id = ws), 0
    )
  )
$$;

comment on function app.org_structure_json(uuid, boolean) is
  'The levels of an organisation from the top down, the level written beside a name and the counter of the definition; with how many entries and people each level holds where asked.';

create or replace function app.site_json(s app.workspace_settings) returns jsonb
language sql stable
set search_path = ''
as $$
  select s.site || jsonb_build_object(
    'logo', null,
    'logoVersion', coalesce(
      (select l.version from app.workspace_logos l where l.workspace_id = s.workspace_id), 0
    ),
    'supportContact', s.support_contact,
    'editCounter', s.edit_counter,
    'updatedAt', app.iso(s.updated_at),
    'structure', app.org_structure_json(s.workspace_id)
  )
$$;

comment on function app.site_json(app.workspace_settings) is
  'The settings of a workspace as the contract''s SiteSettings, with no logo in them, the number of the logo beside, and the organisation''s own levels.';

create function api.org_structure(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
begin
  v_actor := app.actor(ws, 'HR_ADMIN');
  return app.ok(app.org_structure_json(ws, true));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'org_structure');
end
$$;

comment on function api.org_structure(uuid) is
  'The levels of the organisation with how many entries and people each holds, for its administrators.';

-- ─── Helpers of a change ────────────────────────────────────────────────────

create function app.unit_code_from(name text) returns text
language sql immutable
set search_path = ''
as $$
  -- The first letter or digit of each word, in capitals.
  select coalesce(nullif(left(upper(string_agg(substr(w.word, 1, 1), '' order by w.n)), 20), ''), 'ORG')
  from regexp_split_to_table(
    btrim(regexp_replace(name, '[^A-Za-z0-9]+', ' ', 'g')), ' '
  ) with ordinality as w(word, n)
  where w.word <> ''
$$;

create function app.org_structure_held(ws uuid, edit_counter int) returns app.org_structures
language plpgsql
set search_path = ''
as $$
declare
  v_structure app.org_structures;
begin
  -- The caller holds the usage row. The row of the structure is made the
  -- first time it is asked for.
  insert into app.org_structures (workspace_id) values (ws)
  on conflict (workspace_id) do nothing;
  select s.* into v_structure from app.org_structures s
  where s.workspace_id = ws
  for update;
  if v_structure.edit_counter <> edit_counter then
    perform app.refuse(
      'ORG_STRUCTURE_STALE', 'The structure was changed since you opened it.',
      jsonb_build_object('editCounter', v_structure.edit_counter)
    );
  end if;
  return v_structure;
end
$$;

create function app.org_structure_settle(ws uuid) returns void
language plpgsql
set search_path = ''
as $$
begin
  -- The checks that waited for the change to be whole are made now, inside
  -- the function, so that a broken rule is a refusal and not a failed commit.
  set constraints app.org_levels_position, app.org_levels_singular, app.org_levels_plural immediate;
  set constraints app.org_levels_position, app.org_levels_singular, app.org_levels_plural deferred;
  perform app.org_structure_check(ws);
  perform set_config('app.structure_change', 'off', true);
end
$$;

-- ─── save_org_levels ────────────────────────────────────────────────────────

create function api.save_org_levels(ws uuid, body text, edit_counter int) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_body jsonb;
  v_list jsonb;
  v_row jsonb;
  v_count int;
  v_at int;
  v_text text;
  v_fill text;
  v_name_index int;
  v_ids uuid[] := '{}';
  v_kept uuid[];
  v_singulars text[] := '{}';
  v_plurals text[] := '{}';
  v_holds boolean[] := '{}';
  v_structure app.org_structures;
  v_plan app.plans;
  v_level app.org_levels;
  v_unit app.org_units;
  v_before jsonb;
  v_last int := 0;
  v_gaps int[] := '{}';
  v_need bigint := 0;
  v_step bigint := 0;
  v_held bigint;
  v_new_id uuid;
  v_name_level uuid;
  v_added int := 0;
  v_removed int := 0;
  v_units_added int := 0;
  v_word text := 'Use 1 to 30 letters, digits, spaces, & '' / or -, starting with a letter or a digit.';
  v_plural_word text := 'Use 1 to 32 letters, digits, spaces, & '' / or -, starting with a letter or a digit.';
begin
  v_actor := app.actor(ws, 'SUPER_ADMIN', true);
  v_body := app.json_object(body, 4000, array['levels', 'nameLevel', 'fill']);
  if save_org_levels.edit_counter is null or save_org_levels.edit_counter < 0 then
    perform app.invalid('editCounter', 'Must be a whole number, 0 or more.');
  end if;
  v_list := v_body -> 'levels';
  if jsonb_typeof(v_list) is distinct from 'array' then
    perform app.invalid('levels', 'Must be the list of levels, from the top down.');
  end if;
  v_count := jsonb_array_length(v_list);
  if v_count > 6 then
    perform app.invalid('levels', 'An organisation has at most 6 levels.');
  end if;
  if v_body ? 'fill' and v_body -> 'fill' <> 'null'::jsonb then
    v_fill := v_body ->> 'fill';
    if jsonb_typeof(v_body -> 'fill') <> 'string' or v_fill <> 'CARRY' then
      perform app.invalid('fill', 'Must be CARRY, or left out.');
    end if;
  end if;
  if v_body ? 'nameLevel' and v_body -> 'nameLevel' <> 'null'::jsonb then
    if jsonb_typeof(v_body -> 'nameLevel') <> 'number'
      or v_body ->> 'nameLevel' !~ '^[0-5]$'
      or (v_body ->> 'nameLevel')::int >= v_count
    then
      perform app.invalid('nameLevel', 'Must be the place of one of the levels sent, from 0.');
    end if;
    v_name_index := (v_body ->> 'nameLevel')::int + 1;
  end if;

  -- 1. Each level by itself, then against the rest of the list.
  for v_at in 0 .. v_count - 1 loop
    v_row := v_list -> v_at;
    if jsonb_typeof(v_row) is distinct from 'object' then
      perform app.invalid('levels.' || v_at, 'Must be a level: a name and its plural.');
    end if;
    v_row := app.json_object(v_row::text, 4000, array['id', 'singular', 'plural']);
    v_ids := v_ids || app.id_of(v_row, 'id');
    -- One spelling is kept of a name that can be written two ways.
    v_text := normalize(btrim(coalesce(v_row ->> 'singular', '')), NFC);
    if jsonb_typeof(v_row -> 'singular') is distinct from 'string' or not app.level_name(v_text) then
      perform app.invalid('levels.' || v_at || '.singular', v_word);
    end if;
    v_singulars := v_singulars || v_text;
    v_text := normalize(btrim(coalesce(v_row ->> 'plural', '')), NFC);
    if jsonb_typeof(v_row -> 'plural') is distinct from 'string' or not app.level_name(v_text, 32) then
      perform app.invalid('levels.' || v_at || '.plural', v_plural_word);
    end if;
    v_plurals := v_plurals || v_text;
  end loop;
  for v_at in 1 .. v_count loop
    if v_ids[v_at] is not null and array_position(v_ids, v_ids[v_at]) < v_at then
      perform app.invalid('levels.' || (v_at - 1) || '.id', 'A level is sent once.');
    end if;
    if exists (
      select 1 from unnest(v_singulars) with ordinality as u(name, n)
      where u.n < v_at and app.level_key(u.name) = app.level_key(v_singulars[v_at])
    ) then
      perform app.refuse(
        'ORG_LEVEL_TAKEN', 'Another level already has that name.',
        jsonb_build_object('index', v_at - 1, 'field', 'singular')
      );
    end if;
    if exists (
      select 1 from unnest(v_plurals) with ordinality as u(name, n)
      where u.n < v_at and app.level_key(u.name) = app.level_key(v_plurals[v_at])
    ) then
      perform app.refuse(
        'ORG_LEVEL_TAKEN', 'Another level already has that plural.',
        jsonb_build_object('index', v_at - 1, 'field', 'plural')
      );
    end if;
  end loop;

  -- The levels sent that exist already; a new one has no identifier yet.
  v_kept := array_remove(v_ids, null);

  -- 2. Against what is stored, under the lock of everything that grows.
  perform app.lock_usage(ws);
  v_plan := app.plan_of(ws);
  v_structure := app.org_structure_held(ws, save_org_levels.edit_counter);
  v_before := app.org_structure_json(ws);
  for v_at in 1 .. v_count loop
    if v_ids[v_at] is not null and (app.org_level_in(ws, v_ids[v_at])).id is null then
      perform app.invalid('levels.' || (v_at - 1) || '.id', 'There is no such level.');
    end if;
    v_holds := v_holds || (v_ids[v_at] is not null and exists (
      select 1 from app.org_units o where o.workspace_id = ws and o.level_id = v_ids[v_at]
    ));
    if v_holds[v_at] then
      v_last := v_at;
    end if;
  end loop;
  -- A level left out goes, if it holds nothing. One that holds entries is
  -- removed by remove_org_level, which says what becomes of them.
  select l.* into v_level from app.org_levels l
  where l.workspace_id = ws and l.id <> all (v_kept)
    and exists (select 1 from app.org_units o where o.workspace_id = ws and o.level_id = l.id)
  order by l.position limit 1;
  if v_level.id is not null then
    perform app.refuse(
      'ORG_LEVEL_IN_USE', 'That level holds entries. Remove the level itself, and say what becomes of them.',
      jsonb_build_object(
        'levelId', v_level.id,
        'unitCount', (
          select count(*) from app.org_units o where o.workspace_id = ws and o.level_id = v_level.id
        )
      )
    );
  end if;
  -- Levels that hold entries keep their order among themselves.
  if (
    select coalesce(array_agg(l.id order by l.position), '{}') from app.org_levels l
    where l.workspace_id = ws
      and exists (select 1 from app.org_units o where o.workspace_id = ws and o.level_id = l.id)
  ) is distinct from (
    select coalesce(array_agg(u.id order by u.n), '{}')
    from unnest(v_ids) with ordinality as u(id, n) where v_holds[u.n]
  ) then
    perform app.refuse(
      'ORG_LEVEL_FIXED', 'Levels that hold entries keep their order. Only an empty level can be moved.'
    );
  end if;
  -- A level with nothing in it that stands above entries: each entry below
  -- needs a parent in it.
  for v_at in 1 .. v_last loop
    continue when v_holds[v_at];
    v_gaps := v_gaps || v_at;
    if v_at = 1 then
      v_step := 1;
    elsif v_holds[v_at - 1] then
      select count(*) into v_step from app.org_units o
      where o.workspace_id = ws and o.level_id = v_ids[v_at - 1]
        and exists (
          select 1 from app.org_units c where c.workspace_id = ws and c.parent_id = o.id
        );
    end if;
    -- After another new level, as many again: each entry made there has
    -- entries below it.
    v_need := v_need + v_step;
  end loop;
  if cardinality(v_gaps) > 0 then
    if v_fill is distinct from 'CARRY' then
      perform app.refuse(
        'ORG_LEVEL_NEEDS_FILL',
        'A new level above existing entries needs an entry for each of them to sit in.',
        jsonb_build_object(
          'levels', (select jsonb_agg(g - 1 order by g) from unnest(v_gaps) as g),
          'unitsToAdd', v_need
        )
      );
    end if;
    select count(*) into v_held from app.org_units o where o.workspace_id = ws;
    if v_held + v_need > v_plan.max_org_units then
      perform app.refuse(
        'QUOTA_EXCEEDED', 'This would pass a limit of the plan.',
        jsonb_build_object(
          'limit', 'orgUnits', 'held', v_held, 'most', v_plan.max_org_units, 'needed', v_need
        )
      );
    end if;
  end if;

  -- 3. The change.
  perform set_config('app.structure_change', 'on', true);
  if v_structure.name_level_id is not null and v_structure.name_level_id <> all (v_kept) then
    update app.org_structures s set name_level_id = null where s.workspace_id = ws;
    v_structure.name_level_id := null;
  end if;
  with gone as (
    delete from app.org_levels l
    where l.workspace_id = ws and l.id <> all (v_kept)
    returning 1
  )
  select count(*) into v_removed from gone;
  if v_removed > 0 then
    perform app.credit(ws, v_removed * app.cost('org_unit'));
  end if;
  for v_at in 1 .. v_count loop
    if v_ids[v_at] is null then
      perform app.charge(ws, app.cost('org_unit'), 'grow');
      insert into app.org_levels as l (workspace_id, position, singular, plural, updated_at)
      values (ws, v_at, v_singulars[v_at], v_plurals[v_at], app.now_ms())
      returning l.id into v_new_id;
      v_ids[v_at] := v_new_id;
      v_added := v_added + 1;
    else
      update app.org_levels l
      set position = v_at, singular = v_singulars[v_at], plural = v_plurals[v_at],
          updated_at = greatest(app.now_ms(), l.updated_at + interval '1 millisecond')
      where l.workspace_id = ws and l.id = v_ids[v_at]
        and (l.position, l.singular, l.plural)
          is distinct from (v_at, v_singulars[v_at], v_plurals[v_at]);
    end if;
  end loop;

  -- 4. Each new level above entries is filled, from the top down: every
  --    entry that has entries below it gets one of the new level, carrying
  --    its own name and code, and what was below it moves inside. A new top
  --    level gets one entry named after the organisation. Nobody moves.
  foreach v_at in array v_gaps loop
    if v_at = 1 then
      perform app.charge(ws, app.cost('org_unit'), 'grow');
      insert into app.org_units as o (workspace_id, level_id, name, code, parent_id, updated_at)
      select ws, v_ids[1], left(w.name, 100), app.unit_code_from(w.name), null, app.now_ms()
      from app.workspaces w where w.id = ws
      returning o.id into v_new_id;
      update app.org_units o set parent_id = v_new_id
      where o.workspace_id = ws and o.parent_id is null and o.id <> v_new_id;
      v_units_added := v_units_added + 1;
    else
      for v_unit in
        select o.* from app.org_units o
        where o.workspace_id = ws and o.level_id = v_ids[v_at - 1]
          and exists (
            select 1 from app.org_units c where c.workspace_id = ws and c.parent_id = o.id
          )
        order by o.id
      loop
        perform app.charge(ws, app.cost('org_unit'), 'grow');
        insert into app.org_units as o (
          workspace_id, level_id, name, code, parent_id, is_active, updated_at
        ) values (
          -- Its code with the level's number after it: a code still names one entry.
          ws, v_ids[v_at], v_unit.name,
          left(v_unit.code, 20 - char_length('-' || v_at)) || '-' || v_at,
          v_unit.id, v_unit.is_active, app.now_ms()
        )
        returning o.id into v_new_id;
        update app.org_units o set parent_id = v_new_id
        where o.workspace_id = ws and o.parent_id = v_unit.id and o.id <> v_new_id;
        v_units_added := v_units_added + 1;
      end loop;
    end if;
  end loop;

  -- 5. The level written beside a name: the one chosen; left out, the one
  --    it was while that still exists, and otherwise the top.
  v_name_level := case
    when v_body ? 'nameLevel' then v_ids[v_name_index]
    when v_structure.name_level_id is not null then v_structure.name_level_id
    when v_structure.edit_counter = 0 or (v_before ->> 'nameLevelId') is not null then v_ids[1]
  end;
  update app.org_structures s set name_level_id = v_name_level
  where s.workspace_id = ws and s.name_level_id is distinct from v_name_level;
  perform app.org_structure_settle(ws);

  -- A save that changes nothing writes nothing, once the structure has been
  -- decided. The first save decides it, even where it decides on no levels.
  if v_structure.edit_counter > 0
    and (app.org_structure_json(ws) - 'editCounter') = (v_before - 'editCounter')
  then
    return app.ok(app.org_structure_json(ws, true));
  end if;
  update app.org_structures s
  set edit_counter = s.edit_counter + 1,
      updated_at = greatest(app.now_ms(), s.updated_at + interval '1 millisecond'),
      updated_by = v_actor.id
  where s.workspace_id = ws;
  perform app.audit(
    ws, v_actor.id, 'ORG_STRUCTURE_CHANGED', 'ORG_UNIT', null, 'Structure',
    jsonb_build_object(
      'before', (
        select string_agg(l ->> 'singular', ', ' order by n)
        from jsonb_array_elements(v_before -> 'levels') with ordinality as x(l, n)
      ),
      'after', array_to_string(v_singulars, ', '),
      'levelsAdded', nullif(v_added, 0),
      'levelsRemoved', nullif(v_removed, 0),
      'unitsAdded', nullif(v_units_added, 0)
    ),
    'grow'
  );
  return app.ok(app.org_structure_json(ws, true));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'save_org_levels');
end
$$;

comment on function api.save_org_levels(uuid, text, int) is
  'Saves the levels of the organisation, the whole ordered list at once: renames, adds, moves and removes levels that hold nothing, and chooses the level written beside a name. A new level above existing entries is refused unless the body says how it is filled.';

-- ─── remove_org_level ───────────────────────────────────────────────────────

create function api.remove_org_level(ws uuid, level_id uuid, edit_counter int) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_structure app.org_structures;
  v_level app.org_levels;
  v_clashes jsonb;
  v_units bigint;
  v_people bigint;
  v_children bigint;
  v_names text;
  v_name_level uuid;
begin
  v_actor := app.actor(ws, 'SUPER_ADMIN', true);
  if remove_org_level.edit_counter is null or remove_org_level.edit_counter < 0 then
    perform app.invalid('editCounter', 'Must be a whole number, 0 or more.');
  end if;
  perform app.lock_usage(ws);
  v_structure := app.org_structure_held(ws, remove_org_level.edit_counter);
  v_level := app.org_level_in(ws, level_id);
  if v_level.id is null then
    perform app.refuse('NOT_FOUND', 'There is no such level.');
  end if;

  -- The entries below move up to the parent of their parent. Two of them
  -- cannot arrive there with one name.
  select jsonb_agg(distinct x.name) into v_clashes
  from (
    select min(c.name) as name
    from app.org_units c
    join app.org_units u on u.workspace_id = c.workspace_id and u.id = c.parent_id
    where c.workspace_id = ws and u.level_id = v_level.id
    group by u.parent_id, lower(c.name)
    having count(*) > 1
  ) x;
  if v_clashes is not null then
    perform app.refuse(
      'ORG_LEVEL_CLASH',
      'Entries below this level would share a name once they move up. Rename one of each first.',
      jsonb_build_object('names', v_clashes)
    );
  end if;

  select count(*), string_agg(o.name, ', ' order by lower(o.name)) into v_units, v_names
  from app.org_units o where o.workspace_id = ws and o.level_id = v_level.id;
  select count(*) into v_people
  from app.people p
  join app.org_units o on o.workspace_id = p.workspace_id and o.id = p.org_unit_id
  where p.workspace_id = ws and o.level_id = v_level.id;
  select count(*) into v_children
  from app.org_units c
  join app.org_units u on u.workspace_id = c.workspace_id and u.id = c.parent_id
  where c.workspace_id = ws and u.level_id = v_level.id;

  perform set_config('app.structure_change', 'on', true);
  -- People move to the entry above; from the top level, to no entry.
  update app.people p
  set org_unit_id = o.parent_id,
      updated_at = greatest(app.now_ms(), p.updated_at + interval '1 millisecond')
  from app.org_units o
  where p.workspace_id = ws and o.workspace_id = ws
    and o.id = p.org_unit_id and o.level_id = v_level.id;
  update app.org_units c
  set parent_id = u.parent_id,
      updated_at = greatest(app.now_ms(), c.updated_at + interval '1 millisecond')
  from app.org_units u
  where c.workspace_id = ws and u.workspace_id = ws
    and u.id = c.parent_id and u.level_id = v_level.id;
  delete from app.org_units o where o.workspace_id = ws and o.level_id = v_level.id;

  -- The level written beside a name, where it was this one: the level
  -- above, or else the new top.
  if v_structure.name_level_id = v_level.id then
    select l.id into v_name_level from app.org_levels l
    where l.workspace_id = ws and l.position in (v_level.position - 1, v_level.position + 1)
    order by l.position limit 1;
    update app.org_structures s set name_level_id = v_name_level where s.workspace_id = ws;
  end if;
  delete from app.org_levels l where l.workspace_id = ws and l.id = v_level.id;
  update app.org_levels l set position = l.position - 1
  where l.workspace_id = ws and l.position > v_level.position;
  perform app.credit(ws, (v_units + 1) * app.cost('org_unit'));
  perform app.org_structure_settle(ws);

  update app.org_structures s
  set edit_counter = s.edit_counter + 1,
      updated_at = greatest(app.now_ms(), s.updated_at + interval '1 millisecond'),
      updated_by = v_actor.id
  where s.workspace_id = ws;
  perform app.audit(
    ws, v_actor.id, 'ORG_LEVEL_REMOVED', 'ORG_UNIT', null, v_level.singular,
    jsonb_build_object(
      'level', v_level.singular,
      'units', v_units,
      'peopleMoved', v_people,
      'unitsMoved', v_children,
      'names', v_names
    ),
    'always'
  );
  return app.ok(app.org_structure_json(ws, true));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'remove_org_level');
end
$$;

comment on function api.remove_org_level(uuid, uuid, int) is
  'Removes a level and every entry of it. The people of those entries move to the entry above, or to none from the top level, and the entries below move up under the parent of their parent. Refused whole where two of them would share a name.';

-- ─── Kinds and grants ───────────────────────────────────────────────────────

insert into app.function_kinds (name, kind, max_body_bytes) values
  ('org_structure', 'read', 8000),
  ('save_org_levels', 'write', 8000),
  ('remove_org_level', 'write', 8000);

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function
  api.org_structure(uuid),
  api.save_org_levels(uuid, text, int),
  api.remove_org_level(uuid, uuid, int)
from public, anon, authenticated;

grant execute on function
  api.org_structure(uuid),
  api.save_org_levels(uuid, text, int),
  api.remove_org_level(uuid, uuid, int)
to authenticated;
