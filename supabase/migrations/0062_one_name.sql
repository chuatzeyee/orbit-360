-- Orbit platform, migration 0062: one name.
--
-- An organisation had two names that could drift apart: workspaces.name, set
-- at registration and shown by the session, the invitations and the deletion
-- dialogue, and the companyName of its site settings, shown on every page to
-- its people. They are one name now. The super administrator changes it in
-- the site settings and it changes everywhere, in the same transaction. The
-- address of the organisation does not follow the name: a slug is fixed.

-- Where the two already differ, the name the people of the organisation see
-- wins. A name the workspace's own check would refuse is left alone.
update app.workspaces w
set name = s.site ->> 'companyName'
from app.workspace_settings s
where s.workspace_id = w.id
  and jsonb_typeof(s.site -> 'companyName') = 'string'
  and s.site ->> 'companyName' <> w.name
  and char_length(s.site ->> 'companyName') between 1 and 80
  and s.site ->> 'companyName' = btrim(s.site ->> 'companyName')
  and app.one_line(s.site ->> 'companyName');

create or replace function api.save_site_settings(ws uuid, body text, edit_counter int) returns jsonb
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
  -- The name is read by people outside the organisation, on an invitation.
  if not app.plain_name(v_name) then
    perform app.invalid('companyName', 'Must hold visible characters only, on one line.');
  end if;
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
  -- One name: what the settings call the organisation is what the session,
  -- the invitations and the deletion's confirmation call it. The address
  -- (the slug) never changes with the name.
  if 'companyName' = any (v_changed) then
    update app.workspaces w set name = v_name where w.id = ws and w.name <> v_name;
  end if;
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
  'Saves the company name, copyright line and policies, if the copy the save was made from is still the stored one. A changed company name becomes the name of the workspace too. Bounds are checked again here.';

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on function api.save_site_settings(uuid, text, int) from public, anon, authenticated;
grant execute on function api.save_site_settings(uuid, text, int) to authenticated;
