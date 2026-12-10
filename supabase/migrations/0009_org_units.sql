-- Orbit platform, migration 0009: the organisation list.
--
-- Divisions, the Branches within each, and the Units within each Branch. A
-- person holds at most one entry of each level, and a lower one only inside
-- the higher one they hold.

create table app.org_units (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references app.workspaces (id) on delete cascade,
  level text not null check (level in ('DIVISION', 'BRANCH', 'UNIT')),
  name text not null check (
    char_length(name) between 1 and 100 and name = btrim(name) and app.one_line(name)
  ),
  code text not null check (code ~ '^[A-Za-z0-9&-]{1,20}$'),
  parent_id uuid null,
  external_id text null check (external_id is null or char_length(external_id) <= 200),
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (workspace_id, id),
  foreign key (workspace_id, parent_id) references app.org_units (workspace_id, id),
  -- a Division has no parent; every other entry has one
  check ((level = 'DIVISION') = (parent_id is null))
);
alter table app.org_units enable row level security;

create unique index org_units_code_idx on app.org_units (workspace_id, level, lower(code));
create index org_units_parent_idx on app.org_units (workspace_id, parent_id);

comment on table app.org_units is
  'One entry of a workspace''s organisation list. The parent of a Branch is a Division and of a Unit a Branch, and never changes.';

create function app.org_units_level() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_parent_level text;
begin
  if tg_op = 'UPDATE' and (
    new.level is distinct from old.level
    or new.parent_id is distinct from old.parent_id
    or new.workspace_id is distinct from old.workspace_id
  ) then
    raise exception 'The place of an entry of the organisation list never changes.'
      using errcode = 'ORBOU';
  end if;
  if new.parent_id is not null then
    select o.level into v_parent_level
    from app.org_units o
    where o.workspace_id = new.workspace_id and o.id = new.parent_id;
    if v_parent_level is distinct from (
      case new.level when 'BRANCH' then 'DIVISION' when 'UNIT' then 'BRANCH' end
    ) then
      raise exception 'The parent of a % must be the level above it.', new.level
        using errcode = 'ORBOU';
    end if;
  end if;
  return new;
end
$$;

create trigger org_units_level
  before insert or update on app.org_units
  for each row execute function app.org_units_level();

-- A person's place, now that the list exists.
alter table app.people
  add constraint people_division_fk
    foreign key (workspace_id, division_id) references app.org_units (workspace_id, id),
  add constraint people_branch_fk
    foreign key (workspace_id, branch_id) references app.org_units (workspace_id, id),
  add constraint people_unit_fk
    foreign key (workspace_id, unit_id) references app.org_units (workspace_id, id);

create index people_division_idx on app.people (workspace_id, division_id) where division_id is not null;
create index people_branch_idx on app.people (workspace_id, branch_id) where branch_id is not null;
create index people_unit_idx on app.people (workspace_id, unit_id) where unit_id is not null;

create function app.people_place() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_level text;
  v_parent uuid;
begin
  if tg_op = 'UPDATE'
    and new.division_id is not distinct from old.division_id
    and new.branch_id is not distinct from old.branch_id
    and new.unit_id is not distinct from old.unit_id
  then
    return new;
  end if;
  if new.division_id is not null then
    select o.level into v_level from app.org_units o
    where o.workspace_id = new.workspace_id and o.id = new.division_id;
    if v_level is distinct from 'DIVISION' then
      raise exception 'A person''s Division must be a Division.' using errcode = 'ORBOU';
    end if;
  end if;
  if new.branch_id is not null then
    select o.level, o.parent_id into v_level, v_parent from app.org_units o
    where o.workspace_id = new.workspace_id and o.id = new.branch_id;
    if v_level is distinct from 'BRANCH' or v_parent is distinct from new.division_id then
      raise exception 'A person''s Branch must be a Branch of their Division.' using errcode = 'ORBOU';
    end if;
  end if;
  if new.unit_id is not null then
    select o.level, o.parent_id into v_level, v_parent from app.org_units o
    where o.workspace_id = new.workspace_id and o.id = new.unit_id;
    if v_level is distinct from 'UNIT' or v_parent is distinct from new.branch_id then
      raise exception 'A person''s Unit must be a Unit of their Branch.' using errcode = 'ORBOU';
    end if;
  end if;
  return new;
end
$$;

create trigger people_place
  before insert or update on app.people
  for each row execute function app.people_place();

create function app.unit_ref(ws uuid, unit_id uuid) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object('id', o.id, 'name', o.name, 'code', o.code, 'isActive', o.is_active)
  from app.org_units o
  where o.workspace_id = ws and o.id = unit_id
$$;

comment on function app.unit_ref(uuid, uuid) is
  'An entry of the organisation list as it names a person''s place, or null.';

create function app.unit_label(ws uuid, unit_id uuid) returns text
language sql stable
set search_path = ''
as $$
  select case
    when lower(o.name) = lower(o.code) then o.name
    else o.name || ' (' || o.code || ')'
  end
  from app.org_units o
  where o.workspace_id = ws and o.id = unit_id
$$;

comment on function app.unit_label(uuid, uuid) is
  'An entry as the audit trail writes it: its name, with its code where the two differ.';

create function app.person_ref(p app.people) returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'displayName', p.display_name,
    'username', p.username,
    'division', (
      select jsonb_build_object('id', o.id, 'name', o.name, 'code', o.code, 'isActive', o.is_active)
      from app.org_units o
      where o.workspace_id = p.workspace_id and o.id = p.division_id
    ),
    'isActive', p.is_active
  )
$$;

comment on function app.person_ref(app.people) is
  'A person as an administrator is shown them where a person is named: with the username, the Division and whether they are active.';

revoke all on all functions in schema app from public, anon, authenticated;
