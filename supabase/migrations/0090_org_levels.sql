-- Orbit platform, migration 0090: the levels of an organisation.
--
-- Until now every organisation had the same three levels, a Division, a
-- Branch and a Unit, written into the schema. From here each organisation
-- names its own: none at all, or up to six, top to bottom. An entry of the
-- organisation list belongs to one level and to a parent in the level above,
-- and a person holds one entry, at any level.
--
-- Every organisation that exists when this runs keeps what it has: its three
-- levels become its starting definition, each entry keeps its level, and
-- each person keeps their place (the deepest entry they held carries the
-- ones above it).

-- ─── What a level may be called ─────────────────────────────────────────────

create function app.level_name(value text, most int default 30) returns boolean
language sql immutable
set search_path = ''
as $$
  -- One to thirty characters on one line (a plural: thirty-two, for the "es"
  -- a full name takes), beginning with a letter or a digit: letters and
  -- digits of any script, spaces, and & ' / -. Nothing that looks blank (a
  -- space other than the plain one, the blank of Braille), no punctuation or
  -- symbol of any script, no picture, and no mark with no letter under it.
  -- The ranges are written out, so that the answer does not depend on the
  -- locale of the database.
  select value is not null
     and char_length(value) between 1 and most
     and value = btrim(value)
     and app.plain_name(value)
     and value !~ '^[&''/ -]'
     and value !~ '[!-%(-,.:-@[-`{-~]'
     and value !~ '[\u00a0-\u00a9\u00ab-\u00b1\u00b4\u00b6-\u00b8\u00bb\u00bf\u00d7\u00f7\u1680\u2000-\u206f\u20a0-\u20cf\u2190-\u245f\u2500-\u2bff\u2e00-\u2e7f\u3000-\u3004\u3008-\u3020\u3030\u303d-\u303f\ue000-\uf8ff\ufe00-\ufe1f\ufe30-\ufe6f\uff01-\uff0f\uff1a-\uff20\uff3b-\uff40\uff5b-\uff65\uffe0-\uffee\ufffc\ufffd\U0001f000-\U0001fbff\U000f0000-\U0010ffff]'
     and value !~ '^[\u0300-\u036f\u0483-\u0489\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]'
$$;

comment on function app.level_name(text, int) is
  'Whether a text can name a level of an organisation: 1 to 30 visible characters on one line (or to as many as given), no punctuation but & '' / and -, nothing that looks blank, no symbol and no picture.';

create function app.level_key(value text) returns text
language sql immutable
set search_path = ''
as $$
  -- What two names of a level are compared by: one spelling of each
  -- character (a letter with its accent, a full-width letter as the plain
  -- one), in small letters.
  select lower(normalize(value, NFKC))
$$;

comment on function app.level_key(text) is
  'The form two names of a level are compared in: one spelling of each character, in small letters.';

-- ─── The tables ─────────────────────────────────────────────────────────────

create table app.org_levels (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references app.workspaces (id) on delete cascade,
  position smallint not null check (position between 1 and 6),
  singular text not null check (app.level_name(singular)),
  plural text not null check (app.level_name(plural, 32)),
  singular_key text generated always as (app.level_key(singular)) stored,
  plural_key text generated always as (app.level_key(plural)) stored,
  updated_at timestamptz not null default now(),
  unique (workspace_id, id),
  -- Checked when the change is whole, so that two levels can change places.
  constraint org_levels_position unique (workspace_id, position) deferrable initially deferred,
  constraint org_levels_singular unique (workspace_id, singular_key) deferrable initially deferred,
  constraint org_levels_plural unique (workspace_id, plural_key) deferrable initially deferred
);
alter table app.org_levels enable row level security;

comment on table app.org_levels is
  'One level of an organisation''s structure, in the organisation''s own words. At most six, numbered from the top.';

create table app.org_structures (
  workspace_id uuid primary key references app.workspaces (id) on delete cascade,
  -- The level written beside a person''s name; null writes none.
  name_level_id uuid null,
  -- 0 until the structure is first decided; one more with every change.
  edit_counter int not null default 0 check (edit_counter >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid null,
  foreign key (workspace_id, name_level_id) references app.org_levels (workspace_id, id)
);
alter table app.org_structures enable row level security;

comment on table app.org_structures is
  'What an organisation has decided about its structure as a whole. No row: nothing decided yet.';

alter table app.org_units add column level_id uuid null;
alter table app.people add column org_unit_id uuid null;

-- ─── What exists keeps what it has ──────────────────────────────────────────

insert into app.org_levels (workspace_id, position, singular, plural)
select w.id, v.position, v.singular, v.plural
from app.workspaces w
cross join (values
  (1, 'Division', 'Divisions'), (2, 'Branch', 'Branches'), (3, 'Unit', 'Units')
) as v(position, singular, plural);

insert into app.org_structures (workspace_id, name_level_id, edit_counter)
select l.workspace_id, l.id, 1
from app.org_levels l where l.position = 1;

update app.org_units o
set level_id = l.id
from app.org_levels l
where l.workspace_id = o.workspace_id
  and l.position = case o.level when 'DIVISION' then 1 when 'BRANCH' then 2 else 3 end;

-- The deepest entry a person held. The trigger of 0009 kept each lower one
-- inside the higher, so it carries the others; the check below proves it.
update app.people p
set org_unit_id = coalesce(p.unit_id, p.branch_id, p.division_id)
where coalesce(p.unit_id, p.branch_id, p.division_id) is not null;

do $$
declare
  v_wrong bigint;
begin
  select count(*) into v_wrong
  from app.people p
  left join app.org_units held on held.workspace_id = p.workspace_id and held.id = p.org_unit_id
  left join app.org_units above on above.workspace_id = held.workspace_id and above.id = held.parent_id
  left join app.org_units top on top.workspace_id = above.workspace_id and top.id = above.parent_id
  where (p.division_id, p.branch_id, p.unit_id) is distinct from (
    case held.level
      when 'DIVISION' then (held.id, null::uuid, null::uuid)
      when 'BRANCH' then (above.id, held.id, null::uuid)
      when 'UNIT' then (top.id, above.id, held.id)
      else (null::uuid, null::uuid, null::uuid)
    end
  );
  if v_wrong > 0 then
    raise exception '% people would not keep their place in the organisation.', v_wrong;
  end if;
  select count(*) into v_wrong from app.org_units o where o.level_id is null;
  if v_wrong > 0 then
    raise exception '% entries of the organisation list found no level.', v_wrong;
  end if;
end
$$;

-- A level is counted as an entry is. What exists is written to the usage of
-- its organisation as it stands, with no question of a limit.
update app.workspace_usage u
set used_bytes = u.used_bytes + 3 * app.cost('org_unit')
where exists (select 1 from app.org_levels l where l.workspace_id = u.workspace_id);

-- ─── The new columns, bound ─────────────────────────────────────────────────

alter table app.org_units
  alter column level_id set not null,
  add constraint org_units_level_fk
    foreign key (workspace_id, level_id) references app.org_levels (workspace_id, id);

alter table app.people
  add constraint people_org_unit_fk
    foreign key (workspace_id, org_unit_id) references app.org_units (workspace_id, id);

create index people_org_unit_idx on app.people (workspace_id, org_unit_id) where org_unit_id is not null;

-- The fixed levels let go of the table. The column itself goes in 0094, when
-- nothing reads it any more.
drop trigger org_units_level on app.org_units;
drop function app.org_units_level();
drop trigger people_place on app.people;
drop function app.people_place();
drop index app.org_units_code_idx;
alter table app.org_units alter column level drop not null;
do $$
declare
  v_name text;
begin
  for v_name in
    select k.conname from pg_constraint k
    where k.conrelid = 'app.org_units'::regclass and k.contype = 'c'
      and pg_get_constraintdef(k.oid) like '%DIVISION%'
  loop
    execute format('alter table app.org_units drop constraint %I', v_name);
  end loop;
end
$$;

create unique index org_units_code_idx on app.org_units (workspace_id, level_id, lower(code));
create index org_units_level_idx on app.org_units (workspace_id, level_id);

comment on table app.org_units is
  'One entry of a workspace''s organisation list. It belongs to one level; an entry of the top level has no parent, and any other has one in the level above.';

-- ─── The rule of the list, held by the table itself ─────────────────────────

create function app.org_units_place() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_position int;
  v_parent_position int;
begin
  -- The functions that change the structure move entries between levels and
  -- parents, and check the whole list themselves when they are done.
  if coalesce(current_setting('app.structure_change', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'UPDATE' and (
    new.level_id is distinct from old.level_id
    or new.parent_id is distinct from old.parent_id
    or new.workspace_id is distinct from old.workspace_id
  ) then
    raise exception 'The place of an entry of the organisation list never changes.'
      using errcode = 'ORBOU';
  end if;
  select l.position into v_position
  from app.org_levels l
  where l.workspace_id = new.workspace_id and l.id = new.level_id;
  if v_position is null then
    raise exception 'An entry belongs to a level of its own organisation.'
      using errcode = 'ORBOU';
  end if;
  if (v_position = 1) <> (new.parent_id is null) then
    raise exception 'An entry of the top level has no parent, and every other entry has one.'
      using errcode = 'ORBOU';
  end if;
  if new.parent_id is not null then
    select l.position into v_parent_position
    from app.org_units o
    join app.org_levels l on l.workspace_id = o.workspace_id and l.id = o.level_id
    where o.workspace_id = new.workspace_id and o.id = new.parent_id;
    if v_parent_position is distinct from v_position - 1 then
      raise exception 'The parent of an entry must be of the level above it.'
        using errcode = 'ORBOU';
    end if;
  end if;
  return new;
end
$$;

create trigger org_units_place
  before insert or update on app.org_units
  for each row execute function app.org_units_place();

create function app.org_structure_check(ws uuid) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_count bigint;
begin
  -- Levels numbered 1 to n with no gap; every entry in a level, with no
  -- parent at the top and a parent of the level above everywhere else.
  select count(*) into v_count
  from (
    select l.position, row_number() over (order by l.position) as n
    from app.org_levels l where l.workspace_id = ws
  ) x where x.position <> x.n;
  if v_count > 0 then
    raise exception 'The levels of the organisation are not numbered from the top.'
      using errcode = 'ORBOU';
  end if;
  select count(*) into v_count
  from app.org_units o
  join app.org_levels l on l.workspace_id = o.workspace_id and l.id = o.level_id
  left join app.org_units p on p.workspace_id = o.workspace_id and p.id = o.parent_id
  left join app.org_levels pl on pl.workspace_id = p.workspace_id and pl.id = p.level_id
  where o.workspace_id = ws
    and (
      (l.position = 1) <> (o.parent_id is null)
      or (o.parent_id is not null and pl.position is distinct from l.position - 1)
    );
  if v_count > 0 then
    raise exception 'An entry of the organisation list would lose its place.'
      using errcode = 'ORBOU';
  end if;
end
$$;

comment on function app.org_structure_check(uuid) is
  'Raises unless the levels are numbered from the top and every entry sits in a level, under a parent of the level above.';

-- ─── Refusals and the trail ─────────────────────────────────────────────────

insert into app.error_status (code, status) values
  ('ORG_STRUCTURE_STALE', 409),
  ('ORG_LEVEL_TAKEN', 409),
  ('ORG_LEVEL_IN_USE', 409),
  ('ORG_LEVEL_FIXED', 409),
  ('ORG_LEVEL_NEEDS_FILL', 409),
  ('ORG_LEVEL_CLASH', 409);

do $$
declare
  v_definition text;
begin
  select pg_get_constraintdef(k.oid) into strict v_definition
  from pg_constraint k
  where k.conrelid = 'app.audit_logs'::regclass and k.conname = 'audit_logs_actions';
  alter table app.audit_logs drop constraint audit_logs_actions;
  execute format(
    'alter table app.audit_logs add constraint audit_logs_actions %s',
    replace(
      v_definition, '''ORG_UNIT_REMOVED''::text',
      '''ORG_UNIT_REMOVED''::text, ''ORG_STRUCTURE_CHANGED''::text, ''ORG_LEVEL_REMOVED''::text'
    )
  );
  if not exists (
    select 1 from pg_constraint k
    where k.conrelid = 'app.audit_logs'::regclass and k.conname = 'audit_logs_actions'
      and pg_get_constraintdef(k.oid) like '%ORG_LEVEL_REMOVED%'
      and pg_get_constraintdef(k.oid) like '%SIGN_IN_SUCCEEDED%'
  ) then
    raise exception 'The closed list of the audit trail was not extended.';
  end if;
end
$$;

revoke all on all functions in schema app from public, anon, authenticated;
