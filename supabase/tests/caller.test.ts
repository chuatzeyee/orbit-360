// app.caller(): who is calling, from the token, the session row and the
// Google identity row, and from nothing a user can write.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { localEnv } from '../../tools/db/local.mjs';
import { one, sql } from './helpers/db.ts';
import { ok, refused, stopped } from './helpers/expect.ts';
import { account, signInAgain, signOut } from './helpers/personas.ts';
import { call } from './helpers/rest.ts';
import { mint, newId, sign } from './helpers/tokens.ts';
import { suite } from './helpers/world.ts';

suite();

describe('a signed-in caller', () => {
  test('a Google account with a live session is let in, and session() says who it is', async () => {
    const persona = await account({ label: 'ada', name: 'Ada Example' });
    const session = await ok(persona, 'session');
    assert.equal(session.email, persona.email);
    assert.equal(session.emailVerified, true);
    assert.equal(session.displayName, 'Ada Example');
    assert.deepEqual(session.memberships, []);
    assert.deepEqual(session.invitations, []);
    assert.equal(session.declinedCount, 0);
  });

  test('the address is taken from the identity row, in lower case, and only when Google says it is verified', async () => {
    const mixed = await account({ email: `Mixed.Case.${randomBytes(3).toString('hex')}@Orbit.Test` });
    assert.equal((await ok(mixed, 'session')).email, mixed.email.toLowerCase());

    for (const verified of [false, 'absent'] as const) {
      const persona = await account({ verified });
      const session = await ok(persona, 'session');
      assert.equal(session.emailVerified, false);
      assert.equal(session.email, null, 'an unverified address is not an address');
      assert.equal(session.canCreateWorkspace, false);
      assert.equal(session.cannotCreateReason, 'EMAIL_NOT_VERIFIED');
    }
  });

  test('the token\'s own claims about the address are ignored', async () => {
    const persona = await account({ verified: false });
    const forged = mint(persona, {
      email: 'victim@orbit.test',
      user_metadata: { email: 'victim@orbit.test', email_verified: true },
      app_metadata: { provider: 'google', providers: ['google'], email_verified: true },
    });
    const session = await ok({ token: forged }, 'session');
    assert.equal(session.emailVerified, false);
    assert.equal(session.email, null);
  });
});

describe('refusals of the caller', () => {
  test('no token: the Data API refuses before any function', async () => {
    await stopped(null, 'session', {}, 401);
    await stopped(null, 'me', { ws: newId() }, 401);
  });

  test('a token that does not verify, or has expired', async () => {
    const persona = await account();
    const wrongKey = sign(
      { sub: persona.userId, role: 'authenticated', session_id: persona.sessionId, exp: 4102444800 },
      'another-key-another-key-another-key-another-key',
    );
    await stopped({ token: wrongKey }, 'session', {}, 401);
    await stopped({ token: mint(persona, { exp: Math.floor(Date.now() / 1000) - 60 }) }, 'session', {}, 401);
    await stopped({ token: `${persona.token}x` }, 'session', {}, 401);
  });

  test('a token after sign-out still verifies, and is refused by the session row', async () => {
    const persona = await account();
    await ok(persona, 'session');
    await signOut(persona);
    await refused(persona, 'session', {}, 'UNAUTHENTICATED');
    // A new sign-in of the same account works again.
    await ok(await signInAgain(persona), 'session');
  });

  test('a session is honoured for 12 hours and not a minute more', async () => {
    await ok(await account({ sessionAgeHours: 11.9 }), 'session');
    await refused(await account({ sessionAgeHours: 12.1 }), 'session', {}, 'UNAUTHENTICATED');
    await refused(await account({ sessionAgeHours: 13 }), 'session', {}, 'UNAUTHENTICATED');
  });

  test('the session must be the caller\'s own, and named by the token', async () => {
    const one_ = await account();
    const two = await account();
    const borrowed = mint({ ...one_, sessionId: two.sessionId });
    await refused({ token: borrowed }, 'session', {}, 'UNAUTHENTICATED');
    await refused({ token: mint(one_, { session_id: undefined }) }, 'session', {}, 'UNAUTHENTICATED');
    await refused({ token: mint(one_, { session_id: 'not-an-identifier' }) }, 'session', {}, 'UNAUTHENTICATED');
    await refused({ token: mint(one_, { sub: 'not-an-identifier' }) }, 'session', {}, 'UNAUTHENTICATED');
  });

  test('a token for an account that no longer exists', async () => {
    const persona = await account();
    await sql('delete from auth.users where id = $1', [persona.userId]);
    await refused(persona, 'session', {}, 'UNAUTHENTICATED');
  });

  test('a banned account is refused on the very next call, and let in when the ban has passed', async () => {
    const persona = await account();
    await ok(persona, 'session');
    await sql(`update auth.users set banned_until = now() + interval '1 hour' where id = $1`, [persona.userId]);
    await refused(persona, 'session', {}, 'ACCOUNT_BLOCKED');
    await sql(`update auth.users set banned_until = now() - interval '1 minute' where id = $1`, [persona.userId]);
    await ok(persona, 'session');
  });

  test('exactly one identity, and it is Google\'s', async () => {
    const details = await refused(await account({ noIdentity: true }), 'session', {}, 'UNAUTHENTICATED');
    assert.deepEqual(details, { reason: 'IDENTITY' });
    await refused(await account({ provider: 'github' }), 'session', {}, 'UNAUTHENTICATED');
    await refused(await account({ provider: 'email' }), 'session', {}, 'UNAUTHENTICATED');

    const two = await account();
    await ok(two, 'session');
    await sql(
      `insert into auth.identities (provider_id, user_id, identity_data, provider)
       values ($1, $2, '{"email_verified": true}', 'google')`,
      [`second-${newId()}`, two.userId],
    );
    await refused(two, 'session', {}, 'UNAUTHENTICATED');
  });

  test('a blocked Google subject is refused, whatever account it comes with', async () => {
    const persona = await account();
    await sql(`select app.block_subject($1, 'abuse')`, [persona.sub]);
    await refused(persona, 'session', {}, 'ACCOUNT_BLOCKED');
    await sql(`select app.unblock_subject($1)`, [persona.sub]);
    await ok(persona, 'session');
  });

  test('a token that names another role gets nothing', async () => {
    const persona = await account();
    for (const role of ['anon', 'service_role', 'postgres', 'authenticator']) {
      const answer = await call({ token: mint(persona, { role }) }, 'session');
      assert.ok(answer.status >= 400, `${role}: HTTP ${answer.status}`);
    }
  });
});

describe('the auth stub of the harness', () => {
  // The stub stands in for the Auth server in the web's journeys. Its answers
  // have the shape observed on the hosted project, and what it writes is
  // accepted by app.caller().
  const port = localEnv().stubPort;
  const base = `http://127.0.0.1:${port}`;
  let stub: ChildProcess;

  before(async () => {
    stub = spawn('node', ['tools/db/auth-stub.mjs'], { stdio: 'ignore' });
    for (let attempt = 0; attempt < 50; attempt += 1) {
      try {
        await fetch(`${base}/auth/v1/health`);
        return;
      } catch {
        await new Promise((done) => setTimeout(done, 100));
      }
    }
    throw new Error('the auth stub did not start');
  });
  after(() => {
    stub?.kill();
  });

  test('authorise, exchange with PKCE, call, refresh, sign out', async () => {
    const verifier = randomBytes(48).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const persona = `stub-${randomBytes(4).toString('hex')}`;
    const authorise = await fetch(
      `${base}/auth/v1/authorize?provider=google&test_persona=${persona}` +
        `&redirect_to=${encodeURIComponent('http://localhost:4200/auth/callback/')}` +
        `&code_challenge=${challenge}&code_challenge_method=s256`,
      { redirect: 'manual' },
    );
    assert.equal(authorise.status, 302);
    const back = new URL(authorise.headers.get('location')!);
    assert.equal(`${back.origin}${back.pathname}`, 'http://localhost:4200/auth/callback/');
    const code = back.searchParams.get('code')!;

    const wrong = await fetch(`${base}/auth/v1/token?grant_type=pkce`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ auth_code: code, code_verifier: 'not-the-verifier' }),
    });
    assert.equal(wrong.status, 400);

    const exchange = await fetch(`${base}/auth/v1/token?grant_type=pkce`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
    });
    assert.equal(exchange.status, 200);
    const tokens = await exchange.json();
    assert.deepEqual(
      Object.keys(tokens).sort(),
      ['access_token', 'expires_at', 'expires_in', 'refresh_token', 'token_type', 'user'],
    );
    assert.equal(tokens.token_type, 'bearer');
    assert.equal(tokens.expires_in, 3600);
    const claims = JSON.parse(Buffer.from(tokens.access_token.split('.')[1], 'base64url').toString());
    // The claims observed on the hosted project.
    for (const name of [
      'iss', 'sub', 'aud', 'exp', 'iat', 'email', 'phone', 'app_metadata',
      'user_metadata', 'role', 'aal', 'amr', 'session_id', 'is_anonymous',
    ]) {
      assert.ok(name in claims, `the token carries ${name}`);
    }
    assert.equal(claims.role, 'authenticated');

    const session = await ok({ token: tokens.access_token }, 'session');
    assert.equal(session.email, `${persona}@personas.orbit.test`);
    assert.equal(session.emailVerified, true);

    const refresh = await fetch(`${base}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refresh_token: tokens.refresh_token }),
    });
    assert.equal(refresh.status, 200);
    const fresh = await refresh.json();
    assert.notEqual(fresh.refresh_token, tokens.refresh_token, 'the refresh token rotates');
    await ok({ token: fresh.access_token }, 'session');

    const out = await fetch(`${base}/auth/v1/logout?scope=local`, {
      method: 'POST',
      headers: { authorization: `Bearer ${fresh.access_token}` },
    });
    assert.equal(out.status, 204);
    // The token still verifies; the session row is gone.
    await refused({ token: fresh.access_token }, 'session', {}, 'UNAUTHENTICATED');
    const again = await fetch(`${base}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refresh_token: fresh.refresh_token }),
    });
    assert.equal(again.status, 400);
    assert.equal((await again.json()).error_code, 'refresh_token_not_found');

    // Signing in again as the same persona is the same Google account.
    const users = await one(
      `select count(*) as n from auth.identities where identity_data ->> 'email' = $1`,
      [`${persona}@personas.orbit.test`],
    );
    assert.equal(users.n, 1);
  });
});
