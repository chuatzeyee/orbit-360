-- Orbit platform, migration 0060: the address of an organisation.
--
-- Every workspace has a slug: the one label that stands for it in an address,
-- as a subdomain (https://<slug>.<base domain>/) or as a folder
-- (<site>/o/<slug>/). It is chosen at registration, it is unique, and only the
-- operator can change it afterwards.
--
--   * The shape is one rule, app.slug_shape: 3 to 32 characters, lower-case
--     letters, digits and hyphens, a letter or digit at each end, never two
--     hyphens together. Nothing is trimmed or lowered here: what does not fit
--     is refused, so that the address a person typed is the address they get.
--   * app.reserved_slugs holds the words no organisation may take: the names
--     of Orbit's own pages and of the hosts a domain usually has.
--   * app.retired_slugs holds the slug of a deleted workspace until the
--     operator frees it, so that links to the old organisation cannot be
--     taken over by somebody else.
--   * A slug that reads like a reserved word, like Orbit's own name or like
--     another organisation's slug (app.slug_skeleton) is refused with them.

create function app.slug_shape(slug text) returns boolean
language sql immutable
set search_path = ''
as $$
  -- The length is looked at before the pattern, so that a very long text
  -- costs nothing.
  select slug is not null
     and octet_length(slug) between 3 and 32
     and slug ~ '^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$'
     and position('--' in slug) = 0
$$;

comment on function app.slug_shape(text) is
  'Whether a text has the shape of a slug: 3 to 32 of a to z, 0 to 9 and hyphen, no hyphen at either end and never two together.';

create table app.reserved_slugs (
  slug text primary key check (slug = lower(btrim(slug)) and char_length(slug) between 1 and 32),
  reason text not null default '' check (char_length(reason) <= 300),
  added_at timestamptz not null default now()
);
alter table app.reserved_slugs enable row level security;

comment on table app.reserved_slugs is
  'Words no organisation may take as its address: Orbit''s own pages and the usual hosts of a domain. Operator only.';

insert into app.reserved_slugs (slug, reason) values
  ('www', 'host'), ('app', 'host'), ('api', 'host'), ('auth', 'page'),
  ('admin', 'page'), ('orbit', 'name'), ('o', 'page'), ('assets', 'host'),
  ('static', 'host'), ('cdn', 'host'), ('mail', 'host'), ('smtp', 'host'),
  ('ftp', 'host'), ('ns', 'host'), ('status', 'host'), ('support', 'host'),
  ('help', 'host'), ('docs', 'host'), ('blog', 'host'), ('about', 'page'),
  ('platform', 'name'), ('sign-in', 'page'), ('sign-out', 'page'),
  ('register', 'page'), ('welcome', 'page'), ('organisations', 'page'),
  ('workspaces', 'page'), ('invitations', 'page'), ('privacy', 'page'),
  ('terms', 'page'), ('survey', 'page'), ('reports', 'page'), ('dev', 'host'),
  ('test', 'host'), ('demo', 'host'), ('example', 'host'),
  ('localhost', 'host'), ('security', 'host'), ('abuse', 'host'),
  ('postmaster', 'host'), ('root', 'host'), ('new', 'page'),
  ('account', 'page'), ('login', 'page');

-- Words added after the security review: the other spellings of signing in,
-- the hosts a domain's mail and discovery services look for, and the names of
-- the services Orbit stands on. Look-alikes of every word here are refused by
-- app.slug_skeleton below, so "log-in", "adm1n" and "www2" need no row.
insert into app.reserved_slugs (slug, reason) values
  ('administrator', 'page'), ('signin', 'page'), ('signup', 'page'),
  ('signout', 'page'), ('logout', 'page'), ('callback', 'page'),
  ('oauth', 'page'), ('oauth2', 'page'), ('sso', 'page'), ('saml', 'page'),
  ('accounts', 'page'), ('billing', 'page'), ('payments', 'page'),
  ('secure', 'page'), ('verify', 'page'), ('password', 'page'),
  ('reset', 'page'), ('settings', 'page'), ('dashboard', 'page'),
  ('home', 'page'), ('legal', 'page'), ('contact', 'page'),
  ('operator', 'name'), ('owner', 'name'), ('official', 'name'),
  ('system', 'name'), ('internal', 'name'), ('staging', 'host'),
  ('webmail', 'host'), ('email', 'host'), ('imap', 'host'), ('pop', 'host'),
  ('pop3', 'host'), ('mx', 'host'), ('dns', 'host'), ('wpad', 'host'),
  ('isatap', 'host'), ('autodiscover', 'host'), ('autoconfig', 'host'),
  ('mta-sts', 'host'), ('dmarc', 'host'), ('hostmaster', 'host'),
  ('webmaster', 'host'), ('noreply', 'host'), ('info', 'host'),
  ('vpn', 'host'), ('ssh', 'host'), ('sftp', 'host'), ('git', 'host'),
  ('proxy', 'host'), ('gateway', 'host'), ('origin', 'host'),
  ('edge', 'host'), ('console', 'host'), ('portal', 'host'),
  ('files', 'host'), ('media', 'host'), ('images', 'host'),
  ('download', 'host'), ('health', 'host'), ('metrics', 'host'),
  ('database', 'host'), ('google', 'other'), ('supabase', 'other'),
  ('github', 'other'), ('cloudflare', 'other'), ('microsoft', 'other'),
  ('apple', 'other');

create function app.slug_skeleton(slug text) returns text
language sql immutable
set search_path = ''
as $$
  -- What a slug looks like to an eye in a hurry: hyphens gone, "rn" read as
  -- "m" and "vv" as "w", and 0, 1 and i read as o, l and l. Two slugs with
  -- one skeleton are taken for one another in an address bar.
  select translate(
    replace(replace(replace(lower(coalesce(slug, '')), '-', ''), 'rn', 'm'), 'vv', 'w'),
    '01i', 'oll'
  )
$$;

comment on function app.slug_skeleton(text) is
  'A slug with the differences an eye misses taken out: hyphens, rn for m, vv for w, 0 for o, 1 and i for l.';

create function app.slug_reserved(slug text) returns boolean
language sql stable
set search_path = ''
as $$
  -- A reserved word, a look-alike of one, one with a digit or two put after
  -- it ("www2", "api1"), or anything that reads as holding Orbit's own name.
  select app.slug_skeleton(slug) like '%' || app.slug_skeleton('orbit') || '%'
      or exists (
        select 1 from app.reserved_slugs r
        where app.slug_skeleton(r.slug) in (
          app.slug_skeleton(slug_reserved.slug),
          app.slug_skeleton(regexp_replace(slug_reserved.slug, '([a-z])[0-9]{1,2}$', '\1'))
        )
      )
$$;

comment on function app.slug_reserved(text) is
  'Whether a slug is kept from organisations: a reserved word, a look-alike of one, one followed by a digit or two, or one holding the name Orbit.';

create table app.retired_slugs (
  slug text primary key check (app.slug_shape(slug)),
  until timestamptz not null
);
alter table app.retired_slugs enable row level security;

comment on table app.retired_slugs is
  'The slug of a workspace that was deleted or given another address, held (for good unless the operator says otherwise) so that its old links cannot be taken over. Nothing else of the workspace is kept.';

-- ─── The column ─────────────────────────────────────────────────────────────

alter table app.workspaces add column slug text;

create function app.backfill_slugs() returns int
language plpgsql
set search_path = ''
as $$
declare
  v_row record;
  v_slug text;
  v_length int;
  v_count int := 0;
begin
  -- A workspace made before slugs existed gets one from its identifier:
  -- "org-" and the first eight characters of it, more where that is taken.
  -- Its super administrators see it in their address; the operator can give
  -- another with app.set_slug.
  for v_row in
    select w.id from app.workspaces w where w.slug is null order by w.created_at, w.id
  loop
    v_length := 8;
    loop
      v_slug := 'org-' || left(replace(v_row.id::text, '-', ''), v_length);
      exit when not exists (select 1 from app.workspaces w where w.slug = v_slug)
        and not exists (select 1 from app.retired_slugs r where r.slug = v_slug);
      v_length := v_length + 4;
      if v_length > 28 then
        raise exception 'app.backfill_slugs: no free slug for workspace %', v_row.id;
      end if;
    end loop;
    update app.workspaces w set slug = v_slug where w.id = v_row.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end
$$;

comment on function app.backfill_slugs() is
  'Gives every workspace that has no slug one made from its identifier. Run once by the migration that added the column.';

select app.backfill_slugs();

alter table app.workspaces
  alter column slug set not null,
  add constraint workspaces_slug_shape check (app.slug_shape(slug));
create unique index workspaces_slug_idx on app.workspaces (slug);
create index workspaces_slug_skeleton_idx on app.workspaces (app.slug_skeleton(slug));

comment on column app.workspaces.slug is
  'The label that stands for the organisation in its address. Unique, set at registration, changed by the operator only.';

-- ─── The rule ───────────────────────────────────────────────────────────────

create function app.slug_refusal(slug text) returns text
language sql stable
set search_path = ''
as $$
  -- Why a slug cannot be taken now, or null where it can. A slug held for a
  -- deleted workspace is TAKEN like any other, and so is a look-alike of a
  -- slug that is taken or held: the answer does not tell a living
  -- organisation from one that is gone, nor a slug from its double.
  select case
    when not app.slug_shape(slug) then 'SHAPE'
    when app.slug_reserved(slug) then 'RESERVED'
    when exists (
      select 1 from app.workspaces w
      where app.slug_skeleton(w.slug) = app.slug_skeleton(slug_refusal.slug)
    ) then 'TAKEN'
    when exists (
      select 1 from app.retired_slugs r
      where app.slug_skeleton(r.slug) = app.slug_skeleton(slug_refusal.slug) and r.until > now()
    ) then 'TAKEN'
  end
$$;

comment on function app.slug_refusal(text) is
  'Why a slug cannot be taken: SHAPE, RESERVED or TAKEN, or null where it is free.';

insert into app.error_status (code, status) values
  ('SLUG_TAKEN', 409),
  ('SLUG_NOT_ALLOWED', 422);

-- ─── Deleting a workspace retires its slug ──────────────────────────────────

create or replace function app.drop_workspace(ws uuid, reason text) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_usage app.workspace_usage;
  v_people bigint;
  v_slug text;
begin
  v_usage := app.lock_usage(ws);
  select count(*) into v_people from app.people p where p.workspace_id = ws;
  delete from app.workspaces w where w.id = ws returning w.slug into v_slug;
  -- The address is held until the operator frees it (app.release_slug): a
  -- hold that ran out by itself would hand the old links and bookmarks of
  -- the organisation to whoever registered the word next.
  insert into app.retired_slugs as r (slug, until)
  values (v_slug, 'infinity')
  on conflict (slug) do update set until = excluded.until;
  -- Counts only: the platform's own record keeps no name of a workspace that
  -- is gone.
  perform app.platform_audit(
    'WORKSPACE_DELETED', 'WORKSPACE', ws, null,
    jsonb_build_object(
      'reason', reason,
      'people', v_people,
      'usedBytes', v_usage.used_bytes,
      'auditRows', v_usage.audit_seq
    )
  );
end
$$;

comment on function app.drop_workspace(uuid, text) is
  'Deletes a workspace and everything in it by cascade, holds its slug until the operator frees it, and writes one audit row of the platform with counts.';

-- ─── The operator ───────────────────────────────────────────────────────────

create function app.reserve_slug(slug text, reason text default '') returns void
language plpgsql
set search_path = ''
as $$
declare
  v_slug text := lower(btrim(coalesce(slug, '')));
begin
  if char_length(v_slug) not between 1 and 32 then
    raise exception 'Give a word of 1 to 32 characters.';
  end if;
  insert into app.reserved_slugs as r (slug, reason)
  values (v_slug, left(coalesce(reserve_slug.reason, ''), 300))
  on conflict on constraint reserved_slugs_pkey do update set reason = excluded.reason;
  perform app.platform_audit(
    'PLATFORM_SLUG_RESERVED', 'PLATFORM', null, null, jsonb_build_object('slug', v_slug)
  );
end
$$;

comment on function app.reserve_slug(text, text) is
  'Operator: keeps a word from being taken as an address from now on. An organisation that already has it keeps it.';

create function app.set_slug(ws uuid, slug text) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_old text;
begin
  -- The operator may give a reserved word; nothing else is waived.
  if not app.slug_shape(slug) then
    raise exception 'That is not a slug: 3 to 32 of a to z, 0 to 9 and hyphen.';
  end if;
  select w.slug into v_old from app.workspaces w where w.id = ws for update;
  if not found then
    raise exception 'No such workspace.';
  end if;
  if v_old = slug then
    return;
  end if;
  if exists (select 1 from app.workspaces w where w.slug = set_slug.slug) then
    raise exception 'Another workspace has that slug.';
  end if;
  -- Giving a held slug out is the operator's decision to make.
  delete from app.retired_slugs r where r.slug = set_slug.slug;
  update app.workspaces w set slug = set_slug.slug where w.id = ws;
  insert into app.retired_slugs as r (slug, until)
  values (v_old, 'infinity')
  on conflict on constraint retired_slugs_pkey do update set until = excluded.until;
  perform app.platform_audit('WORKSPACE_SLUG_SET', 'WORKSPACE', ws);
end
$$;

comment on function app.set_slug(uuid, text) is
  'Operator: gives a workspace another address. The old one is held until app.release_slug frees it.';

create function app.release_slug(slug text) returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_found boolean;
begin
  delete from app.retired_slugs r where r.slug = release_slug.slug;
  v_found := found;
  if v_found then
    perform app.platform_audit('PLATFORM_SLUG_RELEASED', 'PLATFORM', null, null, null);
  end if;
  return v_found;
end
$$;

comment on function app.release_slug(text) is
  'Operator: frees the address of a deleted or moved workspace, so that another organisation may register it. Nothing frees one by itself.';

revoke all on all functions in schema app from public, anon, authenticated;
