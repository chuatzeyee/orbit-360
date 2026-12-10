-- Orbit platform, migration 0001: the three schemas and who may reach them.
--
--   app   every table and every helper function. Not exposed. No browser role
--         has USAGE on it.
--   api   the only schema the Data API exposes. Functions only: no table, no
--         view. Each is security definer with an empty search_path.
--   gate  one function, the pre-request hook. It has a schema of its own
--         because the request's role must be able to execute it, and it must
--         not be callable as an RPC, which it would be in api.
--
-- Rules every later migration follows, and the schema tests check from the
-- catalogue: every function pins search_path to empty; EXECUTE is revoked from
-- PUBLIC, and from anon unless the function is api.platform_status or the
-- hook; no browser role holds any privilege on any table or sequence; every
-- table has row level security on and no policy.

create schema app;
create schema api;
create schema gate;

revoke all on schema app from public, anon, authenticated;
revoke all on schema api from public;
revoke all on schema gate from public;

grant usage on schema api to anon, authenticated;
grant usage on schema gate to anon, authenticated;

-- Nothing of Orbit lives in public, and public leaves the exposed list. On a
-- hosted project a table created there by the owner would still be handed to
-- the browser roles by default, so that default is taken away too.
alter default privileges in schema public
  revoke all on tables from anon, authenticated;
alter default privileges in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges in schema public
  revoke all on functions from anon, authenticated;

-- Small helpers used everywhere. They read nothing and touch no table.

create function app.uuid_or_null(value text) returns uuid
language plpgsql immutable
set search_path = ''
as $$
begin
  if value is null
    or value !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  then
    return null;
  end if;
  return value::uuid;
end
$$;

comment on function app.uuid_or_null(text) is
  'A text as an identifier, or null where it is not one. Never raises.';

create function app.iso(at timestamptz) returns text
language sql immutable
set search_path = ''
as $$
  select to_char(at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
$$;

comment on function app.iso(timestamptz) is
  'A moment as the contract writes it: UTC, to the millisecond.';

create function app.now_ms() returns timestamptz
language sql volatile
set search_path = ''
as $$
  select date_trunc('milliseconds', clock_timestamp())
$$;

comment on function app.now_ms() is
  'The clock to the millisecond, so that a stored moment and the text sent to the browser are the same value.';

create function app.one_line(value text) returns boolean
language sql immutable
set search_path = ''
as $$
  select value !~ '[\u0001-\u001f\u007f\u0085  ]'
$$;

comment on function app.one_line(text) is
  'Whether a text holds no line break or other control character.';

revoke all on all functions in schema app from public, anon, authenticated;
