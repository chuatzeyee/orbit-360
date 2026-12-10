-- Orbit platform, migration 0010: what a workspace says about whose it is.
--
-- The settings are the contract's SiteSettings, one row per workspace, with
-- the logo always null inside them. The logo lives apart, because a picture
-- returned on every page load is a way to spend the instance's bandwidth: it
-- is a small PNG, checked here from its bytes, and fetched through a function
-- of its own once per tab and version.

create table app.workspace_settings (
  workspace_id uuid primary key references app.workspaces (id) on delete cascade,
  site jsonb not null check (
    octet_length(site::text) <= 120000
    and jsonb_typeof(site) = 'object'
    and site -> 'logo' = 'null'::jsonb
  ),
  support_contact text null check (support_contact is null or char_length(support_contact) <= 200),
  edit_counter int not null default 0 check (edit_counter >= 0),
  logo_counter int not null default 0 check (logo_counter >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid null
);
alter table app.workspace_settings enable row level security;

comment on table app.workspace_settings is
  'The company name, the copyright line and the two policies of a workspace, as the contract''s SiteSettings with the logo left out.';
comment on column app.workspace_settings.logo_counter is
  'The number of the last logo saved. It never goes back, so a tab that kept an earlier picture can tell.';

create table app.workspace_logos (
  workspace_id uuid primary key references app.workspaces (id) on delete cascade,
  png bytea not null check (
    octet_length(png) <= 30000
    and substring(png from 1 for 8) = '\x89504e470d0a1a0a'::bytea
  ),
  version int not null check (version > 0),
  updated_at timestamptz not null default now(),
  updated_by uuid null
);
alter table app.workspace_logos enable row level security;

comment on table app.workspace_logos is
  'The logo of a workspace: a PNG of at most 30,000 bytes and 512 pixels a side.';

create function app.refuse_logo(reason text) returns void
language plpgsql
set search_path = ''
as $$
begin
  perform app.refuse(
    'SITE_LOGO_NOT_ACCEPTED',
    'The logo cannot be used. It must be a PNG picture of at most 30,000 bytes and 512 pixels a side.',
    jsonb_build_object('reason', reason)
  );
end
$$;

create function app.png_of(png_base64 text) returns bytea
language plpgsql immutable
set search_path = ''
as $$
declare
  v_png bytea;
  v_width bigint;
  v_height bigint;
begin
  -- In this order, so that nothing large is ever decoded: the length of the
  -- text, the alphabet, the decoded length, the signature, the first chunk
  -- and the two dimensions it declares.
  if png_base64 is null or octet_length(png_base64) > 40000 then
    perform app.refuse_logo('TOO_LARGE');
  end if;
  if png_base64 = ''
    or char_length(png_base64) % 4 <> 0
    or png_base64 !~ '^[A-Za-z0-9+/]+={0,2}$'
  then
    perform app.refuse_logo('UNREADABLE');
  end if;
  v_png := decode(png_base64, 'base64');
  if octet_length(v_png) > 30000 then
    perform app.refuse_logo('TOO_LARGE');
  end if;
  if octet_length(v_png) < 8
    or substring(v_png from 1 for 8) <> '\x89504e470d0a1a0a'::bytea
  then
    perform app.refuse_logo('KIND');
  end if;
  -- After the signature: four bytes of length, the name IHDR, then the width
  -- and the height, each four bytes, most significant first.
  if octet_length(v_png) < 33
    or substring(v_png from 9 for 8) <> '\x0000000d49484452'::bytea
  then
    perform app.refuse_logo('UNREADABLE');
  end if;
  v_width := (get_byte(v_png, 16)::bigint << 24) | (get_byte(v_png, 17) << 16)
           | (get_byte(v_png, 18) << 8) | get_byte(v_png, 19);
  v_height := (get_byte(v_png, 20)::bigint << 24) | (get_byte(v_png, 21) << 16)
            | (get_byte(v_png, 22) << 8) | get_byte(v_png, 23);
  if v_width < 1 or v_height < 1 then
    perform app.refuse_logo('UNREADABLE');
  end if;
  if v_width > 512 or v_height > 512 then
    perform app.refuse_logo('TOO_LARGE');
  end if;
  return v_png;
end
$$;

comment on function app.png_of(text) is
  'The bytes of a logo sent as base64, or a refusal with the contract''s reason. Checks the picture from its bytes, since the function can be called directly.';

create function app.refuse_policy(policy text, reason text, path text) returns void
language plpgsql
set search_path = ''
as $$
begin
  perform app.refuse(
    'SITE_POLICY_NOT_ACCEPTED',
    'A policy holds formatting or a link that is not allowed, or is too long.',
    jsonb_build_object('policy', policy, 'reason', reason, 'path', path)
  );
end
$$;

create function app.check_runs(policy text, runs jsonb, path text, tally int[])
returns int[]
language plpgsql immutable
set search_path = ''
as $$
declare
  v_run jsonb;
  v_mark jsonb;
  v_index int := 0;
  v_mark_index int;
  v_here text;
  v_kinds text[];
  v_href text;
begin
  -- tally: blocks, characters, runs.
  if runs is null then
    return tally;
  end if;
  if jsonb_typeof(runs) <> 'array' then
    perform app.refuse_policy(policy, 'SHAPE', path);
  end if;
  for v_run in select * from jsonb_array_elements(runs) loop
    v_here := path || '.' || v_index;
    if jsonb_typeof(v_run) <> 'object'
      or (v_run - 'type' - 'text' - 'marks') <> '{}'::jsonb
      or v_run ->> 'type' is distinct from 'text'
      or jsonb_typeof(v_run -> 'text') is distinct from 'string'
      or v_run ->> 'text' = ''
    then
      perform app.refuse_policy(policy, 'SHAPE', v_here);
    end if;
    tally[2] := tally[2] + char_length(v_run ->> 'text');
    tally[3] := tally[3] + 1;
    if v_run ? 'marks' then
      if jsonb_typeof(v_run -> 'marks') <> 'array' or jsonb_array_length(v_run -> 'marks') > 3 then
        perform app.refuse_policy(policy, 'SHAPE', v_here || '.marks');
      end if;
      v_kinds := '{}';
      v_mark_index := 0;
      for v_mark in select * from jsonb_array_elements(v_run -> 'marks') loop
        if jsonb_typeof(v_mark) <> 'object' then
          perform app.refuse_policy(policy, 'SHAPE', v_here || '.marks.' || v_mark_index);
        end if;
        if v_mark ->> 'type' in ('bold', 'italic') and (v_mark - 'type') = '{}'::jsonb then
          null;
        elsif v_mark ->> 'type' = 'link'
          and (v_mark - 'type' - 'attrs') = '{}'::jsonb
          and jsonb_typeof(v_mark -> 'attrs') = 'object'
          and ((v_mark -> 'attrs') - 'href') = '{}'::jsonb
        then
          v_href := v_mark -> 'attrs' ->> 'href';
          -- http, https or mailto, and nothing that could end an attribute.
          -- Visible ASCII only: no space of any kind, no control, and none
          -- of the characters that are not drawn or that turn the direction
          -- of the text around, with which a link shows as another address.
          -- A name in another script is written in its ASCII form, and
          -- other characters of a path with their percent codes.
          if jsonb_typeof(v_mark -> 'attrs' -> 'href') is distinct from 'string'
            or char_length(v_href) > 2000
            or v_href !~ '^[\u0021-\u007e]+$'
            or v_href ~ '["''<>`\\]'
            or v_href !~* '^(https?://|mailto:).'
          then
            perform app.refuse_policy(policy, 'LINK', v_here || '.marks.' || v_mark_index || '.attrs.href');
          end if;
          tally[2] := tally[2] + char_length(v_href);
        else
          perform app.refuse_policy(policy, 'SHAPE', v_here || '.marks.' || v_mark_index);
        end if;
        if (v_mark ->> 'type') = any (v_kinds) then
          perform app.refuse_policy(policy, 'SHAPE', v_here || '.marks');
        end if;
        v_kinds := v_kinds || (v_mark ->> 'type');
        v_mark_index := v_mark_index + 1;
      end loop;
    end if;
    if tally[2] > 40000 or tally[3] > 4000 then
      perform app.refuse_policy(policy, 'TOO_LONG', v_here);
    end if;
    v_index := v_index + 1;
  end loop;
  return tally;
end
$$;

create function app.check_rich_text(policy text, doc jsonb) returns void
language plpgsql immutable
set search_path = ''
as $$
declare
  v_tally int[] := array[0, 0, 0];
  v_block jsonb;
  v_item jsonb;
  v_paragraph jsonb;
  v_index int := 0;
  v_item_index int;
  v_paragraph_index int;
  v_here text;
  v_item_here text;
begin
  -- The bounds of a policy, again in SQL because the function can be called
  -- directly: its shape, at most 400 blocks, 4,000 runs and 40,000 characters
  -- with its link addresses, and links of three schemes only.
  if jsonb_typeof(doc) is distinct from 'object'
    or (doc - 'type' - 'content') <> '{}'::jsonb
    or doc ->> 'type' is distinct from 'doc'
    or jsonb_typeof(doc -> 'content') is distinct from 'array'
  then
    perform app.refuse_policy(policy, 'SHAPE', '');
  end if;
  for v_block in select * from jsonb_array_elements(doc -> 'content') loop
    v_here := 'content.' || v_index;
    v_tally[1] := v_tally[1] + 1;
    if v_tally[1] > 400 then
      perform app.refuse_policy(policy, 'TOO_LONG', v_here);
    end if;
    if jsonb_typeof(v_block) <> 'object' then
      perform app.refuse_policy(policy, 'SHAPE', v_here);
    end if;
    case v_block ->> 'type'
      when 'paragraph' then
        if (v_block - 'type' - 'content') <> '{}'::jsonb then
          perform app.refuse_policy(policy, 'SHAPE', v_here);
        end if;
        v_tally := app.check_runs(policy, v_block -> 'content', v_here || '.content', v_tally);
      when 'heading' then
        if (v_block - 'type' - 'attrs' - 'content') <> '{}'::jsonb
          or jsonb_typeof(v_block -> 'attrs') is distinct from 'object'
          or ((v_block -> 'attrs') - 'level') <> '{}'::jsonb
          or coalesce((v_block -> 'attrs' -> 'level') in ('2'::jsonb, '3'::jsonb), false) = false
        then
          perform app.refuse_policy(policy, 'SHAPE', v_here || '.attrs.level');
        end if;
        v_tally := app.check_runs(policy, v_block -> 'content', v_here || '.content', v_tally);
      when 'bulletList', 'orderedList' then
        if (v_block - 'type' - 'content') <> '{}'::jsonb
          or jsonb_typeof(v_block -> 'content') is distinct from 'array'
          or jsonb_array_length(v_block -> 'content') = 0
        then
          perform app.refuse_policy(policy, 'SHAPE', v_here || '.content');
        end if;
        v_item_index := 0;
        for v_item in select * from jsonb_array_elements(v_block -> 'content') loop
          v_item_here := v_here || '.content.' || v_item_index;
          if jsonb_typeof(v_item) <> 'object'
            or (v_item - 'type' - 'content') <> '{}'::jsonb
            or v_item ->> 'type' is distinct from 'listItem'
            or jsonb_typeof(v_item -> 'content') is distinct from 'array'
            or jsonb_array_length(v_item -> 'content') = 0
          then
            perform app.refuse_policy(policy, 'SHAPE', v_item_here);
          end if;
          v_tally[1] := v_tally[1] + 1;
          v_paragraph_index := 0;
          for v_paragraph in select * from jsonb_array_elements(v_item -> 'content') loop
            if v_paragraph_index > 0 then
              v_tally[1] := v_tally[1] + 1;
            end if;
            if v_tally[1] > 400 then
              perform app.refuse_policy(policy, 'TOO_LONG', v_item_here);
            end if;
            if jsonb_typeof(v_paragraph) <> 'object'
              or (v_paragraph - 'type' - 'content') <> '{}'::jsonb
              or v_paragraph ->> 'type' is distinct from 'paragraph'
            then
              perform app.refuse_policy(policy, 'SHAPE', v_item_here || '.content.' || v_paragraph_index);
            end if;
            v_tally := app.check_runs(
              policy, v_paragraph -> 'content',
              v_item_here || '.content.' || v_paragraph_index || '.content', v_tally
            );
            v_paragraph_index := v_paragraph_index + 1;
          end loop;
          v_item_index := v_item_index + 1;
        end loop;
      else
        perform app.refuse_policy(policy, 'SHAPE', v_here);
    end case;
    v_index := v_index + 1;
  end loop;
end
$$;

comment on function app.check_rich_text(text, jsonb) is
  'Refuses a policy document whose shape, size or links break the contract''s bounds.';

create function app.default_site(company_name text) returns jsonb
language sql immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'companyName', company_name,
    'logo', null,
    'copyrightLine', '',
    'privacyPolicy', jsonb_build_object(
      'content', jsonb_build_object('type', 'doc', 'content', '[]'::jsonb),
      'updatedAt', null
    ),
    'termsOfUse', jsonb_build_object(
      'content', jsonb_build_object('type', 'doc', 'content', '[]'::jsonb),
      'updatedAt', null
    )
  )
$$;

comment on function app.default_site(text) is
  'The settings a new workspace starts with: its name and two empty policies.';

revoke all on all functions in schema app from public, anon, authenticated;
