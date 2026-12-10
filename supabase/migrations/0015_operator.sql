-- Orbit platform, migration 0015: what only the operator can do.
--
-- These functions are in app and no browser role may execute them: the owner
-- runs them in the SQL editor. Each writes an audit row of the platform.
-- There is no operator screen in the first release.

create function app.suspend_workspace(ws uuid, reason text) returns void
language plpgsql
set search_path = ''
as $$
begin
  if reason is null or btrim(reason) = '' or char_length(reason) > 300 then
    raise exception 'Give a reason of 1 to 300 characters.';
  end if;
  update app.workspaces w
  set suspended_at = now(), suspended_reason = btrim(reason)
  where w.id = ws and w.suspended_at is null;
  if not found then
    raise exception 'No such workspace, or it is suspended already.';
  end if;
  -- The workspace's own trail says so too; its people will read it when it
  -- is resumed.
  perform app.audit(
    ws, null, 'WORKSPACE_SUSPENDED', 'WORKSPACE', ws, null,
    jsonb_build_object('suspended', true), 'always'
  );
  perform app.platform_audit(
    'WORKSPACE_SUSPENDED', 'WORKSPACE', ws, null, jsonb_build_object('reason', btrim(reason))
  );
end
$$;

comment on function app.suspend_workspace(uuid, text) is
  'Operator: shuts a workspace. Its people are refused with WORKSPACE_SUSPENDED and its invitations are offered to nobody.';

create function app.resume_workspace(ws uuid) returns void
language plpgsql
set search_path = ''
as $$
begin
  update app.workspaces w
  set suspended_at = null, suspended_reason = null
  where w.id = ws and w.suspended_at is not null;
  if not found then
    raise exception 'No such workspace, or it is not suspended.';
  end if;
  perform app.audit(
    ws, null, 'WORKSPACE_SUSPENDED', 'WORKSPACE', ws, null,
    jsonb_build_object('suspended', false), 'always'
  );
  perform app.platform_audit('WORKSPACE_RESUMED', 'WORKSPACE', ws);
end
$$;

comment on function app.resume_workspace(uuid) is
  'Operator: opens a suspended workspace again.';

create function app.set_read_only(read_only boolean) returns void
language plpgsql
set search_path = ''
as $$
begin
  update app.platform_settings s
  set read_only = coalesce(set_read_only.read_only, false), updated_at = now()
  where s.id;
  perform app.platform_audit(
    'PLATFORM_READ_ONLY_SET', 'PLATFORM', null, null,
    jsonb_build_object('readOnly', coalesce(set_read_only.read_only, false))
  );
end
$$;

comment on function app.set_read_only(boolean) is
  'Operator: while on, every function that writes is refused with SERVICE_UNAVAILABLE.';

create function app.set_preview(preview boolean) returns void
language plpgsql
set search_path = ''
as $$
begin
  update app.platform_settings s
  set preview = coalesce(set_preview.preview, true), updated_at = now()
  where s.id;
  perform app.platform_audit(
    'PLATFORM_PREVIEW_SET', 'PLATFORM', null, null,
    jsonb_build_object('preview', coalesce(set_preview.preview, true))
  );
end
$$;

comment on function app.set_preview(boolean) is
  'Operator: while on, only listed addresses may create a workspace. Turn off once Orbit has an origin of its own.';

create function app.allow_preview_address(email text) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(email, '')));
begin
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or char_length(v_email) > 254 then
    raise exception 'Give an e-mail address.';
  end if;
  insert into app.preview_addresses (email) values (v_email) on conflict do nothing;
  -- The platform's record keeps a digest, not the address.
  perform app.platform_audit(
    'PLATFORM_PREVIEW_ADDRESS_ALLOWED', 'PLATFORM', null, null,
    jsonb_build_object('addressHash', encode(sha256(convert_to(v_email, 'UTF8')), 'hex'))
  );
end
$$;

comment on function app.allow_preview_address(text) is
  'Operator: lets the holder of a verified address create a workspace while the instance is a preview.';

create function app.set_workspace_creation(open boolean) returns void
language plpgsql
set search_path = ''
as $$
begin
  update app.platform_settings s
  set workspace_creation_open = coalesce(open, true), updated_at = now()
  where s.id;
  perform app.platform_audit(
    'PLATFORM_CREATION_SET', 'PLATFORM', null, null,
    jsonb_build_object('open', coalesce(open, true))
  );
end
$$;

comment on function app.set_workspace_creation(boolean) is
  'Operator: opens or closes the creation of workspaces for everyone.';

create function app.set_notice(notice text) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_notice text := nullif(btrim(coalesce(notice, '')), '');
begin
  if char_length(v_notice) > 300 then
    raise exception 'A notice is at most 300 characters.';
  end if;
  update app.platform_settings s
  set notice = v_notice, updated_at = now()
  where s.id;
  perform app.platform_audit(
    'PLATFORM_NOTICE_SET', 'PLATFORM', null, null,
    jsonb_build_object('set', v_notice is not null)
  );
end
$$;

comment on function app.set_notice(text) is
  'Operator: the line shown on every page, or none.';

create function app.set_plan(ws uuid, code text) returns void
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from app.plans p where p.code = set_plan.code) then
    raise exception 'No such plan.';
  end if;
  update app.workspaces w set plan_code = set_plan.code where w.id = ws;
  if not found then
    raise exception 'No such workspace.';
  end if;
  perform app.platform_audit(
    'WORKSPACE_PLAN_SET', 'WORKSPACE', ws, null, jsonb_build_object('plan', set_plan.code)
  );
end
$$;

comment on function app.set_plan(uuid, text) is
  'Operator: moves a workspace to another row of app.plans.';

create function app.block_subject(subject text, reason text) returns void
language plpgsql
set search_path = ''
as $$
begin
  if subject is null or btrim(subject) = '' then
    raise exception 'Give a Google subject.';
  end if;
  insert into app.blocked_subjects as b (google_sub, reason)
  values (subject, left(coalesce(block_subject.reason, ''), 300))
  on conflict (google_sub) do update set reason = excluded.reason, at = now();
  perform app.platform_audit(
    'PLATFORM_SUBJECT_BLOCKED', 'PLATFORM', null, null,
    jsonb_build_object('subHash', app.sub_hash(subject))
  );
end
$$;

comment on function app.block_subject(text, text) is
  'Operator: shuts a Google account out for good, whatever account it signs up with.';

create function app.unblock_subject(subject text) returns void
language plpgsql
set search_path = ''
as $$
begin
  delete from app.blocked_subjects b where b.google_sub = subject;
  if not found then
    raise exception 'That subject is not blocked.';
  end if;
  perform app.platform_audit(
    'PLATFORM_SUBJECT_UNBLOCKED', 'PLATFORM', null, null,
    jsonb_build_object('subHash', app.sub_hash(subject))
  );
end
$$;

comment on function app.unblock_subject(text) is
  'Operator: lets a blocked Google account in again.';

create function app.usage() returns table (
  workspace_id uuid,
  name text,
  plan_code text,
  used_bytes bigint,
  reserved_bytes bigint,
  budget_bytes bigint,
  suspended boolean,
  db_bytes bigint,
  db_bytes_at timestamptz,
  committed_mb numeric
)
language plpgsql
set search_path = ''
as $$
begin
  perform app.measure();
  return query
    select w.id, w.name, w.plan_code, u.used_bytes, u.reserved_bytes, p.budget_bytes,
           w.suspended_at is not null, s.db_bytes, s.db_bytes_at, round(app.committed_mb(), 1)
    from app.workspaces w
    join app.workspace_usage u on u.workspace_id = w.id
    join app.plans p on p.code = w.plan_code
    cross join app.platform_settings s
    order by u.used_bytes + u.reserved_bytes desc, w.id;
end
$$;

comment on function app.usage() is
  'Operator: the measured size of the database, and the bytes used and reserved by each workspace, largest first.';

create function app.recount(ws uuid) returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_before bigint;
  v_counted bigint;
begin
  v_before := (app.lock_usage(ws)).used_bytes;
  v_counted := app.counted_bytes(ws);
  update app.workspace_usage u set used_bytes = v_counted where u.workspace_id = ws;
  perform app.platform_audit(
    'WORKSPACE_RECOUNTED', 'WORKSPACE', ws, null,
    jsonb_build_object('before', v_before, 'after', v_counted)
  );
  return v_counted;
end
$$;

comment on function app.recount(uuid) is
  'Operator: recomputes a workspace''s used bytes from its tables and returns the figure.';

revoke all on all functions in schema app from public, anon, authenticated;
revoke all on all functions in schema gate from public;
