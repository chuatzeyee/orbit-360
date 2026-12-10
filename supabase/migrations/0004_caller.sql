-- Orbit platform, migration 0004: who is calling.
--
-- app.caller() is the first thing every function does, directly or through
-- app.actor. It trusts three things only: that the Data API verified the
-- token's signature, the row of auth.sessions the token names, and the Google
-- identity row, which only the Auth server writes. It never reads
-- user_metadata, the token's e-mail claim or auth.users.email: a signed-in
-- user can write the first and the others are not Google's word.

create type app.caller_t as (
  user_id uuid,
  google_sub text,
  email text,
  email_verified boolean,
  display_name text
);

create function app.caller() returns app.caller_t
language plpgsql stable
set search_path = ''
as $$
declare
  v_claims jsonb := coalesce(
    nullif(current_setting('request.jwt.claims', true), ''), '{}'
  )::jsonb;
  v_user uuid := app.uuid_or_null(v_claims ->> 'sub');
  v_session uuid := app.uuid_or_null(v_claims ->> 'session_id');
  v_banned timestamptz;
  v_found boolean;
  v_count int;
  v_provider text;
  v_identity jsonb;
  v_result app.caller_t;
begin
  -- 1. A signed-in caller.
  if v_user is null or (v_claims ->> 'role') is distinct from 'authenticated' then
    perform app.refuse('UNAUTHENTICATED', 'Sign in to continue.');
  end if;

  -- 2. The session the token names still exists, is this user's and is under
  --    12 hours old. A token of a session that was signed out still verifies
  --    until it expires, so the row is what counts.
  select true into v_found
  from auth.sessions s
  where s.id = v_session
    and s.user_id = v_user
    and s.created_at > now() - interval '12 hours'
    and (s.not_after is null or s.not_after > now());
  if v_found is not true then
    perform app.refuse('UNAUTHENTICATED', 'Your session has ended. Sign in again.');
  end if;

  -- 3. The account exists and is not banned. A ban bites on the next call,
  --    not at the next refresh.
  select true, u.banned_until into v_found, v_banned
  from auth.users u
  where u.id = v_user;
  if v_found is not true then
    perform app.refuse('UNAUTHENTICATED', 'Your session has ended. Sign in again.');
  end if;
  if v_banned is not null and v_banned > now() then
    perform app.refuse('ACCOUNT_BLOCKED', 'This account has been blocked by the operator.');
  end if;

  -- 4. Exactly one identity, and it is Google's. An account that gained a
  --    second identity loses access until the operator sorts it out; it never
  --    gains anything.
  select count(*), min(i.provider), min(i.provider_id),
         (array_agg(i.identity_data))[1]
  into v_count, v_provider, v_result.google_sub, v_identity
  from auth.identities i
  where i.user_id = v_user;
  if v_count <> 1 or v_provider <> 'google'
    or v_result.google_sub is null or v_result.google_sub = ''
  then
    perform app.refuse(
      'UNAUTHENTICATED',
      'This account cannot be used with Orbit. Contact the operator.',
      jsonb_build_object('reason', 'IDENTITY')
    );
  end if;

  -- 5. The Google account has not been shut out.
  if exists (
    select 1 from app.blocked_subjects b where b.google_sub = v_result.google_sub
  ) then
    perform app.refuse('ACCOUNT_BLOCKED', 'This account has been blocked by the operator.');
  end if;

  v_result.user_id := v_user;
  -- The address counts only when Google says it is verified, and then without
  -- regard to case and nothing more.
  v_result.email_verified :=
    coalesce(v_identity ->> 'email_verified', '') = 'true'
    and coalesce(btrim(v_identity ->> 'email'), '') <> '';
  v_result.email := case
    when v_result.email_verified then lower(btrim(v_identity ->> 'email'))
  end;
  v_result.display_name := nullif(left(btrim(coalesce(v_identity ->> 'name', '')), 100), '');
  return v_result;
end
$$;

comment on function app.caller() is
  'The caller, or a refusal: a live session under 12 hours old, an account that is not banned, exactly one identity and that one Google''s, a subject that is not blocked.';

revoke all on all functions in schema app from public, anon, authenticated;
