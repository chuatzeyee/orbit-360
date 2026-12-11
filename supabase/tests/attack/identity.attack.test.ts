// Attack: be someone else. What a token says is believed for two things only,
// the account and the session; everything else is read from the rows.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, sql } from '../helpers/db.ts';
import { ok, refused } from '../helpers/expect.ts';
import { account, signInAgain, signOut, type Persona } from '../helpers/personas.ts';
import { call } from '../helpers/rest.ts';
import { mint, newId, sign } from '../helpers/tokens.ts';
import {
  argsFor, functions, invite, member, snapshot, suite, world, workspace, type World, slug,
} from '../helpers/world.ts';

suite();

let w: World;
before(async () => {
  w = await world();
});

/** Every function that needs a caller answers this persona with this code, and workspace A stays as it was. */
async function shutOut(who: { token: string }, code: string, ws = w.A): Promise<void> {
  const digest = await snapshot(ws.id);
  const target = {
    ws: ws.id, person_id: ws.owner.personId, unit_id: newId(), confirm_name: ws.name, invitation_id: w.invited.personId,
  };
  for (const rpc of functions().filter((each) => !each.anon)) {
    const answer = await call(who, rpc.name, argsFor(rpc, target));
    assert.equal(answer.body?.code, code, `${rpc.name}: HTTP ${answer.status} ${JSON.stringify(answer.body)}`);
  }
  assert.equal(await snapshot(ws.id), digest);
}

describe('a session that is over', () => {
  test('a token after sign-out is refused by every function, though it still verifies for an hour', async () => {
    const A = await workspace('signed-out');
    const admin = await member(A, 'SUPER_ADMIN');
    const elsewhere = await signInAgain(admin);
    await signOut(admin);
    await shutOut(admin, 'UNAUTHENTICATED', A);
    // Signing out one tab leaves the other session alone.
    await ok(elsewhere, 'me', { ws: A.id });
  });

  test('a session of 13 hours is refused by every function, whatever the expiry of its token', async () => {
    const A = await workspace('old-session');
    const admin = await member(A, 'SUPER_ADMIN');
    await sql(`update auth.sessions set created_at = now() - interval '13 hours' where id = $1`, [admin.sessionId]);
    const longLived = { token: mint(admin, { exp: Math.floor(Date.now() / 1000) + 86400 * 365 }) };
    await shutOut(longLived, 'UNAUTHENTICATED', A);
    // Refreshing does not help: the session row is the same and its age is what counts.
    await sql(`update auth.sessions set updated_at = now() where id = $1`, [admin.sessionId]);
    await refused(admin, 'me', { ws: A.id }, 'UNAUTHENTICATED');
    await ok(await signInAgain(admin), 'me', { ws: A.id });
  });

  test('a session of another account, of no account, or none', async () => {
    for (const session_id of [w.superB.sessionId, newId(), null, '', 'x', `${w.superA.sessionId}'--`]) {
      await refused({ token: mint(w.staffA, { session_id }) }, 'me', { ws: w.A.id }, 'UNAUTHENTICATED');
    }
    // A staff member's own live session, with the super administrator's account named: the pair must match.
    await refused({ token: mint({ ...w.superA, sessionId: w.staffA.sessionId }) }, 'me', { ws: w.A.id }, 'UNAUTHENTICATED');
  });
});

describe('claims a user can write', () => {
  test('forged user_metadata, app_metadata and e-mail claims change nothing', async () => {
    const forged = (who: Persona, extra: Record<string, unknown> = {}) => ({
      token: mint(who, {
        email: w.superA.email,
        user_metadata: {
          email: w.superA.email, email_verified: true, sub: w.superA.sub, role: 'SUPER_ADMIN',
          workspace_id: w.A.id, person_id: w.superA.personId, name: 'Super Administrator',
        },
        app_metadata: { provider: 'google', providers: ['google'], role: 'SUPER_ADMIN', workspace: w.A.id, claims_admin: true },
        workspace_id: w.A.id, person_id: w.superA.personId, google_sub: w.superA.sub, is_super_admin: true,
        ...extra,
      }),
    });
    // The stranger stays a stranger,
    const stranger = forged(w.stranger);
    await refused(stranger, 'me', { ws: w.A.id }, 'NOT_FOUND');
    await refused(stranger, 'people', { ws: w.A.id }, 'NOT_FOUND');
    const session = await ok(stranger, 'session');
    assert.equal(session.email, w.stranger.email);
    assert.deepEqual(session.memberships, []);
    // staff stay staff,
    const staff = forged(w.staffA);
    await refused(staff, 'people', { ws: w.A.id }, 'FORBIDDEN');
    assert.equal((await ok(staff, 'me', { ws: w.A.id })).role, 'STAFF');
    // and nobody is invited by saying they hold the invited address.
    const claimsInvited = { token: mint(w.stranger, { email: w.invited.email, user_metadata: { email: w.invited.email, email_verified: true } }) };
    assert.deepEqual((await ok(claimsInvited, 'invitations')).items, []);
    await refused(claimsInvited, 'accept_invitation', { invitation_id: w.invited.personId }, 'NOT_FOUND');
  });

  test('the metadata a user can edit on their own account (raw_user_meta_data) is not read either', async () => {
    const liar = await account({ label: 'liar', verified: false });
    await sql(
      `update auth.users set raw_user_meta_data = $2, email = $3, email_confirmed_at = now() where id = $1`,
      [liar.userId, JSON.stringify({ email: w.invited.email, email_verified: true, sub: w.superA.sub }), w.invited.email],
    );
    assert.deepEqual((await ok(liar, 'invitations')).items, []);
    await refused(liar, 'accept_invitation', { invitation_id: w.invited.personId }, 'NOT_FOUND');
    await refused(liar, 'create_workspace', { name: 'Unverified', slug: slug() }, 'EMAIL_NOT_VERIFIED');
    await refused(liar, 'me', { ws: w.A.id }, 'NOT_FOUND');
  });

  test('a token that names a role of the database, or no role', async () => {
    const digest = await snapshot(w.A.id);
    for (const role of ['service_role', 'postgres', 'authenticator', 'anon', 'supabase_admin', '', null, 'authenticated; reset role']) {
      for (const rpc of functions().filter((each) => !each.anon)) {
        const answer = await call(
          { token: mint(w.superA, { role }) }, rpc.name,
          argsFor(rpc, { ws: w.A.id, person_id: w.staffA.personId, unit_id: newId(), confirm_name: w.A.name, invitation_id: newId() }),
        );
        assert.ok(answer.status >= 400, `${rpc.name} as role ${role}: HTTP ${answer.status}`);
      }
    }
    assert.equal(await snapshot(w.A.id), digest);
  });

  test('a token nobody signed: no algorithm, another key, a changed body', async () => {
    const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const claims = { sub: w.superA.userId, role: 'authenticated', session_id: w.superA.sessionId, exp: 4102444800 };
    const [head, , signature] = w.staffA.token.split('.');
    const forgeries = [
      `${b64({ alg: 'none', typ: 'JWT' })}.${b64(claims)}.`,
      `${b64({ alg: 'none', typ: 'JWT' })}.${b64(claims)}.${signature}`,
      `${head}.${b64(claims)}.${signature}`,
      sign(claims, ''),
      sign(claims, 'secret'),
      sign(claims, 'super-secret-jwt-token-with-at-least-32-characters-long'),
    ];
    for (const token of forgeries) {
      const answer = await call({ token }, 'me', { ws: w.A.id });
      assert.equal(answer.status, 401, `HTTP ${answer.status} ${JSON.stringify(answer.body)}`);
    }
  });
});

describe('the identity behind the account', () => {
  test('an identity Google has not verified: no invitation, no workspace, though the address matches', async () => {
    const pending = await invite(w.A, 'HR_ADMIN');
    for (const verified of [false, 'absent', 'true ', 1, 'yes', null] as any[]) {
      const persona = await account({ label: 'unverified', verified: verified === 'absent' ? 'absent' : true });
      if (verified !== 'absent') {
        await sql(
          `update auth.identities set identity_data = jsonb_set(identity_data, '{email_verified}', $2::jsonb) where user_id = $1`,
          [persona.userId, JSON.stringify(verified)],
        );
      }
      await sql(`update auth.identities set identity_data = jsonb_set(identity_data, '{email}', to_jsonb($2::text)) where user_id = $1`, [persona.userId, pending.email]);
      await sql(`update auth.users set email = $2 where id = $1`, [persona.userId, pending.email]);
      assert.deepEqual((await ok(persona, 'invitations')).items, [], `email_verified ${JSON.stringify(verified)}`);
      await refused(persona, 'accept_invitation', { invitation_id: pending.id }, 'NOT_FOUND');
      await refused(persona, 'create_workspace', { name: 'Unverified', slug: slug() }, 'EMAIL_NOT_VERIFIED');
      assert.equal((await ok(persona, 'session')).emailVerified, false);
    }
    const stored = await one('select user_id from app.people where id = $1', [pending.id]);
    assert.equal(stored.user_id, null);
  });

  test('a user with two identities is refused by every function', async () => {
    const A = await workspace('two-identities');
    const admin = await member(A, 'SUPER_ADMIN');
    await sql(
      `insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`,
      [`linked-${newId()}`, admin.userId, JSON.stringify({ sub: 'x', email: A.owner.email, email_verified: true })],
    );
    await shutOut(admin, 'UNAUTHENTICATED', A);
  });

  test('a user whose identity is not Google\'s is refused by every function', async () => {
    const A = await workspace('other-provider');
    const admin = await member(A, 'SUPER_ADMIN');
    for (const provider of ['email', 'github', 'Google', 'google ', 'sso:google']) {
      await sql(`update auth.identities set provider = $2 where user_id = $1`, [admin.userId, provider]);
      await refused(admin, 'me', { ws: A.id }, 'UNAUTHENTICATED');
    }
    await shutOut(admin, 'UNAUTHENTICATED', A);
  });

  test('a subject that differs from the stored one, on an otherwise matching user, holds nothing', async () => {
    // The account row is the member's own, but the Google account behind it
    // is now another: the person was bound to the subject, not to the row.
    const A = await workspace('other-subject');
    const admin = await member(A, 'SUPER_ADMIN');
    const digest = await snapshot(A.id);
    await sql(`update auth.identities set provider_id = $2 where user_id = $1`, [admin.userId, `9${admin.sub.slice(1)}`]);
    for (const rpc of functions().filter((each) => each.args.some((arg) => arg.name === 'ws'))) {
      const answer = await call(admin, rpc.name, argsFor(rpc, { ws: A.id, person_id: A.owner.personId, unit_id: newId(), confirm_name: A.name }));
      assert.equal(answer.body?.code, 'NOT_FOUND', `${rpc.name}: ${JSON.stringify(answer.body)}`);
    }
    assert.deepEqual((await ok(admin, 'session')).memberships, []);
    assert.equal(await snapshot(A.id), digest);
    // And the other way round: the right subject on another account row.
    const B = await workspace('moved-subject');
    const second = await member(B, 'SUPER_ADMIN');
    const impostor = await account({ label: 'impostor' });
    await sql(`update auth.identities set provider_id = $2 where user_id = $1`, [second.userId, `moved-${newId()}`]);
    await sql(`update auth.identities set provider_id = $2 where user_id = $1`, [impostor.userId, second.sub]);
    await refused(impostor, 'me', { ws: B.id }, 'NOT_FOUND');
    assert.deepEqual((await ok(impostor, 'session')).memberships, []);
  });

  test('a banned user is refused by every function from the next call', async () => {
    const A = await workspace('banned');
    const admin = await member(A, 'SUPER_ADMIN');
    await ok(admin, 'me', { ws: A.id });
    await sql(`update auth.users set banned_until = now() + interval '100 years' where id = $1`, [admin.userId]);
    await shutOut(admin, 'ACCOUNT_BLOCKED', A);
    await shutOut(await signInAgain(admin), 'ACCOUNT_BLOCKED', A);
  });

  test('a blocked subject that deletes its account and returns is still blocked, and its invitation waits for nobody', async () => {
    const A = await workspace('returns');
    const abuser = await member(A, 'HR_ADMIN');
    await sql(`select app.block_subject($1, 'abuse')`, [abuser.sub]);
    await shutOut(abuser, 'ACCOUNT_BLOCKED', A);
    // It cannot delete itself through Orbit; say the account is removed some other way.
    await sql('delete from auth.users where id = $1', [abuser.userId]);
    const back = await account({ label: 'back', sub: abuser.sub, email: abuser.email });
    await shutOut(back, 'ACCOUNT_BLOCKED', A);
    const person = await ok(A.owner, 'person', { ws: A.id, person_id: abuser.personId });
    assert.equal(person.isPending, true, 'the person is pending again, and waits');
    // The same human with another Google account and the same address is a new subject: invited, not blocked.
    await sql('delete from auth.users where id = $1', [back.userId]);
    const other = await account({ label: 'other-google', email: abuser.email });
    assert.equal((await ok(other, 'invitations')).items.length, 1);
    await sql(`select app.unblock_subject($1)`, [abuser.sub]);
  });

  test('the second Google account of an HR administrator is nobody in the workspace', async () => {
    await refused(w.hrSecond, 'me', { ws: w.A.id }, 'NOT_FOUND');
    assert.deepEqual((await ok(w.hrSecond, 'session')).memberships, []);
    // Saying it is the first one does not make it so.
    const pretending = { token: mint(w.hrSecond, { email: w.hrA.email, user_metadata: { sub: w.hrA.sub, email: w.hrA.email, email_verified: true } }) };
    await refused(pretending, 'people', { ws: w.A.id }, 'NOT_FOUND');
    // Its session with the first account's identifier is not a session of that account.
    await refused({ token: mint({ ...w.hrA, sessionId: w.hrSecond.sessionId }) }, 'people', { ws: w.A.id }, 'UNAUTHENTICATED');
  });
});
