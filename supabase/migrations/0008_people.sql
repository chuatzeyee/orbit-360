-- Orbit platform, migration 0008: people, invitations and the actor.
--
-- A person is a member of one workspace: at once the contract's User and the
-- membership. A person with no account yet is "pending", and is at the same
-- time an invitation to whoever holds that address at Google. Nothing is
-- bound at sign-in: the invited account accepts or declines, and a decline is
-- invisible to the workspace.
--
-- A membership is held by Google subject, not by address and not by the
-- Supabase user alone: people.google_sub is written at acceptance and compared
-- on every call.

create table app.people (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references app.workspaces (id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9._-]{3,64}$'),
  email text not null check (
    char_length(email) <= 254
    and email = lower(btrim(email))
    and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'
  ),
  display_name text not null check (
    char_length(display_name) between 1 and 100
    and display_name = btrim(display_name)
    and app.one_line(display_name)
  ),
  job_title text null check (
    job_title is null
    or (char_length(job_title) between 1 and 100 and app.one_line(job_title))
  ),
  role text not null check (role in ('SUPER_ADMIN', 'HR_ADMIN', 'MANAGER', 'STAFF')),
  is_active boolean not null default true,
  manager_id uuid null,
  division_id uuid null,
  branch_id uuid null,
  unit_id uuid null,
  user_id uuid null references auth.users (id) on delete set null,
  google_sub text null,
  accepted_at timestamptz null,
  added_by uuid null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id),
  unique (workspace_id, email),
  foreign key (workspace_id, manager_id) references app.people (workspace_id, id),
  foreign key (workspace_id, added_by) references app.people (workspace_id, id),
  check (manager_id <> id),
  -- linked or pending, never half of each
  check (
    (user_id is null) = (google_sub is null)
    and (user_id is null) = (accepted_at is null)
  ),
  -- a lower level of the organisation is never held without the higher
  check (branch_id is null or division_id is not null),
  check (unit_id is null or branch_id is not null)
);
alter table app.people enable row level security;

create unique index people_username_idx on app.people (workspace_id, lower(username));
create unique index people_user_idx on app.people (workspace_id, user_id) where user_id is not null;
create unique index people_sub_idx on app.people (workspace_id, google_sub) where google_sub is not null;
create index people_by_user_idx on app.people (user_id) where user_id is not null;
create index people_pending_email_idx on app.people (email) where user_id is null;
create index people_manager_idx on app.people (workspace_id, manager_id);

comment on table app.people is
  'A member of one workspace, with a role, a reporting line and an address. Pending until a Google account accepts; then held by that account''s subject.';
comment on column app.people.google_sub is
  'The Google subject of the account that accepted. Compared with the caller''s on every call.';
comment on column app.people.added_by is
  'The person who added this one: who the invitation says is asking.';

create table app.declined_invitations (
  google_sub text not null,
  person_id uuid not null references app.people (id) on delete cascade,
  declined_at timestamptz not null default now(),
  primary key (google_sub, person_id)
);
alter table app.declined_invitations enable row level security;
create index declined_invitations_person_idx on app.declined_invitations (person_id);

comment on table app.declined_invitations is
  'Invitations an account has declined. No function of a workspace reads it: to the workspace a decline and a person who never signs in look the same.';

create function app.role_rank(role text) returns int
language sql immutable
set search_path = ''
as $$
  select case role
    when 'SUPER_ADMIN' then 4
    when 'HR_ADMIN' then 3
    when 'MANAGER' then 2
    when 'STAFF' then 1
  end
$$;

create function app.writable() returns void
language plpgsql stable
set search_path = ''
as $$
begin
  if (select s.read_only from app.platform_settings s where s.id) then
    perform app.refuse(
      'SERVICE_UNAVAILABLE',
      'Orbit is in read-only mode for the moment. Nothing can be changed.',
      jsonb_build_object('reason', 'READ_ONLY')
    );
  end if;
end
$$;

comment on function app.writable() is
  'Refuses a function that writes while the platform is in read-only mode.';

create function app.actor(ws uuid, min_role text, writes boolean default false)
returns app.people
language plpgsql stable
set search_path = ''
as $$
declare
  v_caller app.caller_t := app.caller();
  v_suspended timestamptz;
  v_person app.people;
begin
  -- Nothing here comes from an argument except which workspace is meant.
  if writes then
    perform app.writable();
  end if;

  select p.* into v_person
  from app.people p
  where p.workspace_id = ws
    and p.user_id = v_caller.user_id
    and p.google_sub = v_caller.google_sub
    and p.is_active;
  if not found then
    -- Never "forbidden": a stranger is not told the workspace exists.
    perform app.refuse('NOT_FOUND', 'There is no such workspace.');
  end if;

  select w.suspended_at into v_suspended
  from app.workspaces w
  where w.id = ws;
  if v_suspended is not null then
    perform app.refuse(
      'WORKSPACE_SUSPENDED',
      'This workspace has been suspended by the operator.'
    );
  end if;

  if app.role_rank(min_role) is null then
    raise exception 'app.actor: unknown role %', min_role;
  end if;
  if app.role_rank(v_person.role) < app.role_rank(min_role) then
    perform app.refuse('FORBIDDEN', 'Your role does not allow this.');
  end if;
  return v_person;
end
$$;

comment on function app.actor(uuid, text, boolean) is
  'The caller as a person of the workspace, or a refusal. Membership and role come from the token, the session row and the person row, never from an argument.';

create function app.seal_person(person_id uuid, google_sub text) returns void
language plpgsql
set search_path = ''
as $$
begin
  -- Runs before an account and a person part. The package that brings runs
  -- and assignments replaces it: every assignment of the person in a run that
  -- has left draft, not yet opened, is sealed to the departing subject.
  return;
end
$$;

comment on function app.seal_person(uuid, text) is
  'Seals a person''s unopened assignments to the departing Google subject. Nothing to seal until assignments exist.';

create function app.bind_person(person_id uuid, google_sub text) returns void
language plpgsql
set search_path = ''
as $$
begin
  -- Runs when an account accepts a person. The package that brings runs
  -- replaces it: the reports of the person that no account holds yet become
  -- this account's.
  return;
end
$$;

comment on function app.bind_person(uuid, text) is
  'Binds what a person has and no account holds yet to the Google subject that accepts the person. Nothing to bind until runs exist.';

create function app.people_binding() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.user_id is not null and new.user_id is null then
    -- The account and the person part: by an unlink, by leaving, or by the
    -- cascade from the deletion of the account. Seal first.
    perform app.seal_person(old.id, old.google_sub);
    new.google_sub := null;
    new.accepted_at := null;
  elsif old.user_id is null and new.user_id is not null then
    -- An account accepts the person: what nobody held yet is bound to it.
    perform app.bind_person(new.id, new.google_sub);
  elsif old.user_id is not null and (
    new.user_id is distinct from old.user_id
    or new.google_sub is distinct from old.google_sub
  ) then
    raise exception 'A person held by one account cannot be handed to another; detach first.'
      using errcode = 'ORBPB';
  elsif old.user_id is not null and new.email is distinct from old.email then
    raise exception 'The address of a linked person cannot change.'
      using errcode = 'ORBPB';
  end if;
  return new;
end
$$;

create trigger people_binding
  before update on app.people
  for each row execute function app.people_binding();

create function app.detach_person(
  ws uuid,
  person_id uuid,
  action text,
  actor_person uuid,
  facts jsonb default null
) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_person app.people;
begin
  select p.* into v_person
  from app.people p
  where p.workspace_id = ws and p.id = person_id
  for update;
  if not found or v_person.user_id is null then
    return;
  end if;
  -- The trigger seals and clears the subject and the moment of acceptance.
  update app.people p
  set user_id = null, updated_at = greatest(app.now_ms(), p.updated_at + interval '1 millisecond')
  where p.id = v_person.id;
  perform app.audit(
    ws, actor_person, action, 'USER', v_person.id, v_person.display_name, facts, 'always'
  );
end
$$;

comment on function app.detach_person(uuid, uuid, text, uuid, jsonb) is
  'Parts an account and a person: seals, clears the binding and writes the audit row. The one helper behind unlinking, leaving and deleting an account.';

create function app.another_super_admin(ws uuid, except_person uuid, linked boolean default false)
returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select 1
    from app.people p
    where p.workspace_id = ws
      and p.id <> except_person
      and p.role = 'SUPER_ADMIN'
      and p.is_active
      and (not linked or p.user_id is not null)
  )
$$;

comment on function app.another_super_admin(uuid, uuid, boolean) is
  'Whether the workspace has an active super administrator other than this person; with linked, one who has accepted.';

create function app.manages(actor_role text, role text) returns boolean
language sql immutable
set search_path = ''
as $$
  select actor_role = 'SUPER_ADMIN'
      or (actor_role = 'HR_ADMIN' and role in ('STAFF', 'MANAGER'))
$$;

comment on function app.manages(text, text) is
  'The who-manages-whom rule: a super administrator manages every account, an HR administrator those of managers and staff.';

revoke all on all functions in schema app from public, anon, authenticated;
