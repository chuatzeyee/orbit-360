-- Orbit platform, migration 0014: site settings and the logo.
--
-- The settings travel without the logo: site_settings returns logo null and a
-- logoVersion number (0 when there is none). The picture is fetched through
-- workspace_logo, once per tab and version, and that function has a rate kind
-- of its own in the gate.

create function app.site_json(s app.workspace_settings) returns jsonb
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
    'updatedAt', app.iso(s.updated_at)
  )
$$;

comment on function app.site_json(app.workspace_settings) is
  'The settings of a workspace as the contract''s SiteSettings, with no logo in them and the number of the logo beside.';

-- ─── site_settings ──────────────────────────────────────────────────────────

create function api.site_settings(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_settings app.workspace_settings;
begin
  v_actor := app.actor(ws, 'STAFF');
  select s.* into v_settings from app.workspace_settings s where s.workspace_id = ws;
  return app.ok(app.site_json(v_settings));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'site_settings');
end
$$;

comment on function api.site_settings(uuid) is
  'The company name, copyright line and policies of the workspace, for any of its people. No logo: only its version.';

-- ─── save_site_settings ─────────────────────────────────────────────────────

create function api.save_site_settings(ws uuid, body text, edit_counter int) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_plan app.plans;
  v_body jsonb;
  v_stored app.workspace_settings;
  v_name text;
  v_line text;
  v_site jsonb;
  v_changed text[] := '{}';
  v_policy text;
  v_now timestamptz;
  v_delta bigint;
begin
  v_actor := app.actor(ws, 'SUPER_ADMIN', true);
  v_plan := app.plan_of(ws);
  v_body := app.json_object(body, v_plan.settings_bytes, array[
    'companyName', 'logo', 'copyrightLine', 'privacyPolicy', 'termsOfUse'
  ]);
  if save_site_settings.edit_counter is null or save_site_settings.edit_counter < 0 then
    perform app.invalid('editCounter', 'Must be a whole number, 0 or more.');
  end if;
  v_name := app.text_of(v_body, 'companyName', 80, true);
  if jsonb_typeof(v_body -> 'copyrightLine') is distinct from 'string' then
    perform app.invalid('copyrightLine', 'Must be text.');
  end if;
  v_line := coalesce(app.text_of(v_body, 'copyrightLine', 200, false), '');
  -- The logo has functions of its own; here it must be absent or null.
  if v_body ? 'logo' and v_body -> 'logo' <> 'null'::jsonb then
    perform app.invalid('logo', 'Must be null. Save the logo with save_workspace_logo.');
  end if;
  foreach v_policy in array array['privacyPolicy', 'termsOfUse'] loop
    if not v_body ? v_policy then
      perform app.invalid(v_policy, 'Must be a document.');
    end if;
    perform app.check_rich_text(v_policy, v_body -> v_policy);
  end loop;

  perform app.lock_usage(ws);
  select s.* into v_stored
  from app.workspace_settings s where s.workspace_id = ws
  for update;
  if v_stored.edit_counter <> save_site_settings.edit_counter then
    perform app.refuse(
      'SITE_SETTINGS_STALE', 'The site settings were changed since you opened them.',
      jsonb_build_object('editCounter', v_stored.edit_counter)
    );
  end if;

  v_now := greatest(app.now_ms(), v_stored.updated_at + interval '1 millisecond');
  v_site := v_stored.site;
  if v_site ->> 'companyName' <> v_name then
    v_changed := array_append(v_changed, 'companyName');
    v_site := jsonb_set(v_site, '{companyName}', to_jsonb(v_name));
  end if;
  if v_site ->> 'copyrightLine' <> v_line then
    v_changed := array_append(v_changed, 'copyrightLine');
    v_site := jsonb_set(v_site, '{copyrightLine}', to_jsonb(v_line));
  end if;
  foreach v_policy in array array['privacyPolicy', 'termsOfUse'] loop
    if v_site -> v_policy -> 'content' <> v_body -> v_policy then
      v_changed := array_append(v_changed, v_policy);
      v_site := jsonb_set(v_site, array[v_policy], jsonb_build_object(
        'content', v_body -> v_policy, 'updatedAt', app.iso(v_now)
      ));
    end if;
  end loop;
  -- A save that changes nothing writes nothing.
  if cardinality(v_changed) = 0 then
    return app.ok(app.site_json(v_stored));
  end if;
  if octet_length(v_site::text) > v_plan.settings_bytes then
    perform app.refuse(
      'PAYLOAD_TOO_LARGE', 'The settings are larger than a workspace may keep.',
      jsonb_build_object('maxBytes', v_plan.settings_bytes)
    );
  end if;

  v_delta := octet_length(v_site::text) - octet_length(v_stored.site::text);
  if v_delta > 0 then
    perform app.charge(ws, v_delta, 'grow');
  elsif v_delta < 0 then
    perform app.credit(ws, -v_delta);
  end if;
  update app.workspace_settings s
  set site = v_site, edit_counter = s.edit_counter + 1,
      updated_at = v_now, updated_by = v_actor.id
  where s.workspace_id = ws
  returning s.* into v_stored;
  perform app.audit(
    ws, v_actor.id, 'SITE_SETTINGS_CHANGED', 'SITE_SETTINGS', null, v_name,
    jsonb_build_object('changed', array_to_string(v_changed, ', ')),
    case when v_delta > 0 then 'grow' else 'light' end
  );
  return app.ok(app.site_json(v_stored));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'save_site_settings');
end
$$;

comment on function api.save_site_settings(uuid, text, int) is
  'Saves the company name, copyright line and policies, if the copy the save was made from is still the stored one. Bounds are checked again here.';

-- ─── workspace_logo ─────────────────────────────────────────────────────────

create function api.workspace_logo(ws uuid, version int default null) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_logo app.workspace_logos;
begin
  v_actor := app.actor(ws, 'STAFF');
  select l.* into v_logo from app.workspace_logos l where l.workspace_id = ws;
  if v_logo.workspace_id is null then
    perform app.refuse('NOT_FOUND', 'This workspace has no logo.');
  end if;
  -- The version asked for only says what the tab believes is current; the
  -- answer is always the stored picture, with its own number.
  return app.ok(jsonb_build_object(
    'mediaType', 'image/png',
    'base64', replace(encode(v_logo.png, 'base64'), E'\n', ''),
    'version', v_logo.version
  ));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'workspace_logo');
end
$$;

comment on function api.workspace_logo(uuid, int) is
  'The logo of the workspace as base64 of a PNG. Fetched once per tab and version; limited by the gate to 20 fetches an hour for an account.';

-- ─── save_workspace_logo, remove_workspace_logo ─────────────────────────────

create function api.save_workspace_logo(ws uuid, png_base64 text) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_png bytea;
  v_old int;
  v_delta bigint;
  v_version int;
begin
  v_actor := app.actor(ws, 'SUPER_ADMIN', true);
  v_png := app.png_of(png_base64);

  perform app.lock_usage(ws);
  select octet_length(l.png) into v_old
  from app.workspace_logos l where l.workspace_id = ws
  for update;
  v_delta := octet_length(v_png) - coalesce(v_old, 0);
  if v_delta > 0 then
    perform app.charge(ws, v_delta, 'grow');
  elsif v_delta < 0 then
    perform app.credit(ws, -v_delta);
  end if;

  update app.workspace_settings s
  set logo_counter = s.logo_counter + 1
  where s.workspace_id = ws
  returning s.logo_counter into v_version;
  insert into app.workspace_logos as l (workspace_id, png, version, updated_by)
  values (ws, v_png, v_version, v_actor.id)
  on conflict (workspace_id) do update
  set png = excluded.png, version = excluded.version,
      updated_at = now(), updated_by = excluded.updated_by;
  perform app.audit(
    ws, v_actor.id, 'SITE_SETTINGS_CHANGED', 'SITE_SETTINGS', null, null,
    jsonb_build_object('changed', 'logo', 'bytes', octet_length(v_png)),
    case when v_delta > 0 then 'grow' else 'light' end
  );
  return app.ok(jsonb_build_object('logoVersion', v_version));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'save_workspace_logo');
end
$$;

comment on function api.save_workspace_logo(uuid, text) is
  'Stores the logo: base64 of a PNG of at most 30,000 bytes and 512 pixels a side, checked from the bytes.';

create function api.remove_workspace_logo(ws uuid) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor app.people;
  v_old int;
begin
  v_actor := app.actor(ws, 'SUPER_ADMIN', true);
  perform app.lock_usage(ws);
  delete from app.workspace_logos l
  where l.workspace_id = ws
  returning octet_length(l.png) into v_old;
  if v_old is not null then
    perform app.credit(ws, v_old);
    perform app.audit(
      ws, v_actor.id, 'SITE_SETTINGS_CHANGED', 'SITE_SETTINGS', null, null,
      jsonb_build_object('changed', 'logo', 'removed', true), 'always'
    );
  end if;
  return app.ok(jsonb_build_object('logoVersion', 0));
exception when others then
  return app.refusal(sqlstate, sqlerrm, 'remove_workspace_logo');
end
$$;

comment on function api.remove_workspace_logo(uuid) is
  'Removes the logo of the workspace and gives its bytes back.';

-- ─── Kinds and grants ───────────────────────────────────────────────────────

insert into app.function_kinds (name, kind, max_body_bytes) values
  ('site_settings', 'read', 8000),
  ('save_site_settings', 'write', 150000),
  ('workspace_logo', 'logo', 8000),
  ('save_workspace_logo', 'write', 60000),
  ('remove_workspace_logo', 'write', 8000);

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function
  api.site_settings(uuid),
  api.save_site_settings(uuid, text, int),
  api.workspace_logo(uuid, int),
  api.save_workspace_logo(uuid, text),
  api.remove_workspace_logo(uuid)
from public, anon, authenticated;

grant execute on function
  api.site_settings(uuid),
  api.save_site_settings(uuid, text, int),
  api.workspace_logo(uuid, int),
  api.save_workspace_logo(uuid, text),
  api.remove_workspace_logo(uuid)
to authenticated;
