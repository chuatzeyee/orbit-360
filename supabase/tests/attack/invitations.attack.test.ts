// Attack: learn from, or take, an invitation. An invitation is a pending
// person whose address is the caller's verified one; before it is accepted the
// workspace learns nothing of the account, and nobody else can use it.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, sql } from '../helpers/db.ts';
import { ok, refused } from '../helpers/expect.ts';
import { account } from '../helpers/personas.ts';
import { call } from '../helpers/rest.ts';
import { mint, newId } from '../helpers/tokens.ts';
import {
  argsFor, functions, invite, member, snapshot, suite, world, workspace, type World,
} from '../helpers/world.ts';

suite();

let w: World;
before(async () => {
  w = await world();
});

describe('an invitation is for the holder of the address, verified, and for nobody else', () => {
  test('it is invisible to a different address, and unusable by anyone who guesses its identifier', async () => {
    const digest = await snapshot(w.A.id);
    const id = w.invited.personId!;
    const none = await call(w.stranger, 'accept_invitation', { invitation_id: newId() });
    for (const who of [w.stranger, w.hrSecond, w.superB, w.staffA, w.hrA, w.superA]) {
      const session = await ok(who, 'session');
      assert.ok(!JSON.stringify(session.invitations).includes(id), who.label);
      assert.ok(!JSON.stringify(await ok(who, 'invitations', { include_declined: true })).includes(id));
      for (const name of ['accept_invitation', 'decline_invitation']) {
        const answer = await call(who, name, { invitation_id: id });
        assert.equal(answer.status, 404, `${name} as ${who.label}`);
        assert.deepEqual(answer.body, none.body, 'the refusal is the one for an identifier that is nobody\'s');
      }
    }
    assert.equal(await snapshot(w.A.id), digest);
    assert.equal((await ok(w.invited, 'invitations')).items.length, 1, 'and it is still there for its holder');
  });

  test('it is invisible to the same address while Google has not verified it', async () => {
    const A = await workspace('unverified-twin');
    const pending = await invite(A, 'SUPER_ADMIN');
    const twin = await account({ label: 'twin', email: pending.email, verified: false });
    assert.deepEqual((await ok(twin, 'invitations', { include_declined: true })).items, []);
    await refused(twin, 'accept_invitation', { invitation_id: pending.id }, 'NOT_FOUND');
    await refused(twin, 'decline_invitation', { invitation_id: pending.id }, 'NOT_FOUND');
    // Not even with a token that says the address is verified.
    const claiming = { token: mint(twin, { user_metadata: { email: pending.email, email_verified: true } }) };
    await refused(claiming, 'accept_invitation', { invitation_id: pending.id }, 'NOT_FOUND');
    assert.equal((await one('select user_id from app.people where id = $1', [pending.id])).user_id, null);
  });

  test('an address that only looks the same is another address', async () => {
    const A = await workspace('lookalike');
    const tag = newId().slice(0, 8);
    const pending = await invite(A, 'STAFF', { email: `pat.lee${tag}@orbit.test` });
    for (const email of [
      `patlee${tag}@orbit.test`, `pat.lee${tag}+x@orbit.test`, `pat.lee${tag}@orbit.test.evil.example`,
      `pat.lee${tag}@orbit.te\u0455t`, '%@orbit.test', `pat_lee${tag}@orbit.test`, `pat.lee${tag}@orbit.test,x@orbit.test`,
      `pat.lee${tag}@orbit.tes_`, `%${tag}@orbit.test`,
    ]) {
      const persona = await account({ label: 'lookalike', email });
      assert.deepEqual((await ok(persona, 'invitations')).items, [], JSON.stringify(email));
      await refused(persona, 'accept_invitation', { invitation_id: pending.id }, 'NOT_FOUND');
    }
    // Case, and blank space around the address, are no difference.
    const real = await account({ label: 'real', email: `Pat.Lee${tag.toUpperCase()}@Orbit.Test` });
    assert.equal((await ok(real, 'invitations')).items.length, 1);
  });

  test('a member cannot accept an invitation meant for someone else to gain a second or a higher person', async () => {
    const A = await workspace('climbing');
    const hr = await member(A, 'HR_ADMIN');
    // The HR administrator adds a manager-to-be with an address they do not hold,
    const other = await invite(A, 'MANAGER', {}, hr);
    await refused(hr, 'accept_invitation', { invitation_id: other.id }, 'NOT_FOUND');
    // and cannot point an existing pending super administrator at themselves.
    const pendingSuper = await invite(A, 'SUPER_ADMIN');
    await refused(
      hr, 'update_person',
      { ws: A.id, person_id: pendingSuper.id, body: JSON.stringify({ expectedUpdatedAt: pendingSuper.updatedAt, email: hr.email }) },
      'ACCOUNT_NOT_MANAGEABLE',
    );
    await refused(hr, 'accept_invitation', { invitation_id: pendingSuper.id }, 'NOT_FOUND');
    assert.equal((await ok(hr, 'me', { ws: A.id })).role, 'HR_ADMIN');
  });
});

describe('before acceptance the workspace learns nothing', () => {
  test('every read of the workspace shows the person as pending, whatever the invited account has done', async () => {
    const A = await workspace('learns-nothing');
    const pending = await invite(A, 'STAFF', { displayName: 'Maybe Later' });
    const reads = async () => ({
      detail: await ok(A.owner, 'person', { ws: A.id, person_id: pending.id }),
      list: (await ok(A.owner, 'people', { ws: A.id, filter: '{}' })).items.find((each: any) => each.id === pending.id),
      overview: await ok(A.owner, 'people_overview', { ws: A.id }),
      // The account's own note of a decline is kept apart from the workspace and is no part of it.
      digest: (await snapshot(A.id)).replace(/declined:\d+/, ''),
    });
    const before_ = await reads();
    assert.equal(before_.detail.isPending, true);
    assert.equal(before_.detail.acceptedAt, null);

    const invited = await account({ email: pending.email });
    assert.deepEqual(await reads(), before_, 'after the account exists');
    await ok(invited, 'session');
    await ok(invited, 'invitations', { include_declined: true });
    assert.deepEqual(await reads(), before_, 'after signing in and listing');
    await ok(invited, 'decline_invitation', { invitation_id: pending.id });
    assert.deepEqual(await reads(), before_, 'after declining');
    await ok(invited, 'delete_my_account');
    assert.deepEqual(await reads(), before_, 'after the account is gone');
    // No function of the workspace answers differently for an address that has an Orbit account.
    const noAccount = await invite(A, 'STAFF', { displayName: 'No Account' });
    const withAccount = await invite(A, 'STAFF', { displayName: 'Has Account', email: w.stranger.email });
    const shape = (person: any) => ({ ...person, id: 0, email: 0, username: 0, displayName: 0, updatedAt: 0, createdAt: 0 });
    assert.deepEqual(
      shape(await ok(A.owner, 'person', { ws: A.id, person_id: withAccount.id })),
      shape(await ok(A.owner, 'person', { ws: A.id, person_id: noAccount.id })),
    );
  });

  test('the invited account can do nothing in the workspace until it accepts', async () => {
    const digest = await snapshot(w.A.id);
    const target = { ws: w.A.id, person_id: w.invited.personId, unit_id: newId(), confirm_name: w.A.name };
    for (const rpc of functions().filter((each) => each.args.some((arg) => arg.name === 'ws'))) {
      const answer = await call(w.invited, rpc.name, argsFor(rpc, target));
      assert.equal(answer.body?.code, 'NOT_FOUND', rpc.name);
    }
    assert.deepEqual((await ok(w.invited, 'session')).memberships, []);
    assert.equal(await snapshot(w.A.id), digest);
  });

  test('the invitation says nothing of the workspace but its name, the role and who added the person', async () => {
    const [invitation] = (await ok(w.invited, 'invitations')).items;
    const text = JSON.stringify(invitation);
    for (const hidden of [w.A.id, w.superA.userId, w.superA.sub, w.superA.personId!, w.hrA.email, w.staffA.email]) {
      assert.ok(!text.includes(hidden), hidden);
    }
    assert.equal(invitation.workspaceName, w.A.name);
  });
});

describe('an invitation that is no longer one', () => {
  test('acceptance by an account whose address has since been edited away is refused', async () => {
    const A = await workspace('edited-away');
    const pending = await invite(A, 'HR_ADMIN');
    const first = await account({ label: 'first', email: pending.email });
    assert.equal((await ok(first, 'invitations')).items.length, 1);
    const second = await account({ label: 'second' });
    await ok(A.owner, 'update_person', {
      ws: A.id, person_id: pending.id,
      body: JSON.stringify({ expectedUpdatedAt: pending.updatedAt, email: second.email }),
    });
    assert.deepEqual((await ok(first, 'invitations', { include_declined: true })).items, []);
    await refused(first, 'accept_invitation', { invitation_id: pending.id }, 'NOT_FOUND');
    await refused(first, 'decline_invitation', { invitation_id: pending.id }, 'NOT_FOUND');
    await ok(second, 'accept_invitation', { invitation_id: pending.id });
    assert.equal((await one('select user_id from app.people where id = $1', [pending.id])).user_id, second.userId);
  });

  test('accepting twice: the second call, and a second account, find nothing', async () => {
    const A = await workspace('twice');
    const pending = await invite(A);
    const invited = await account({ email: pending.email });
    await ok(invited, 'accept_invitation', { invitation_id: pending.id });
    const rows = (await one('select audit_seq from app.workspace_usage where workspace_id = $1', [A.id])).audit_seq;
    await refused(invited, 'accept_invitation', { invitation_id: pending.id }, 'NOT_FOUND');
    await refused(invited, 'decline_invitation', { invitation_id: pending.id }, 'NOT_FOUND');
    assert.equal((await one('select audit_seq from app.workspace_usage where workspace_id = $1', [A.id])).audit_seq, rows);
    assert.equal((await ok(invited, 'session')).memberships.length, 1);
  });

  test('two accounts racing for one invitation: one is bound, the other finds nothing', async () => {
    const A = await workspace('race');
    const pending = await invite(A);
    const first = await account({ email: pending.email });
    // A second account row with the same verified address cannot exist at Google; say it did.
    const second = await account({ label: 'second', email: pending.email });
    const answers = await Promise.all([
      call(first, 'accept_invitation', { invitation_id: pending.id }),
      call(second, 'accept_invitation', { invitation_id: pending.id }),
    ]);
    assert.deepEqual(answers.map((answer) => answer.status).sort(), [200, 404]);
    const row = await one('select user_id, google_sub from app.people where id = $1', [pending.id]);
    const winner = answers[0].status === 200 ? first : second;
    assert.deepEqual([row.user_id, row.google_sub], [winner.userId, winner.sub]);
  });

  test('a deactivated pending person, and a suspended workspace, offer nothing', async () => {
    const A = await workspace('nothing-offered');
    const pending = await invite(A);
    const invited = await account({ email: pending.email });
    await ok(A.owner, 'deactivate_person', { ws: A.id, person_id: pending.id });
    assert.deepEqual((await ok(invited, 'invitations', { include_declined: true })).items, []);
    await refused(invited, 'accept_invitation', { invitation_id: pending.id }, 'NOT_FOUND');
    await ok(A.owner, 'reactivate_person', { ws: A.id, person_id: pending.id });
    assert.equal((await ok(invited, 'invitations')).items.length, 1);

    await sql(`select app.suspend_workspace($1, 'under review')`, [A.id]);
    const session = await ok(invited, 'session');
    assert.deepEqual(session.invitations, []);
    assert.ok(!JSON.stringify(session).includes(A.name), 'not even its name');
    assert.deepEqual((await ok(invited, 'invitations', { include_declined: true })).items, []);
    await refused(invited, 'accept_invitation', { invitation_id: pending.id }, 'NOT_FOUND');
    await refused(invited, 'decline_invitation', { invitation_id: pending.id }, 'NOT_FOUND');
    assert.equal((await one('select user_id from app.people where id = $1', [pending.id])).user_id, null);
    await sql(`select app.resume_workspace($1)`, [A.id]);
    await ok(invited, 'accept_invitation', { invitation_id: pending.id });
  });

  test('a person who was unlinked is invited again by address, and the account that held it holds nothing meanwhile', async () => {
    const A = await workspace('unlinked');
    const staff = await member(A);
    await ok(A.owner, 'unlink_person', { ws: A.id, person_id: staff.personId });
    await refused(staff, 'me', { ws: A.id }, 'NOT_FOUND');
    assert.equal((await ok(staff, 'invitations')).items.length, 1);
    // The administrator re-addresses the person: the first account is no longer invited.
    const person = await ok(A.owner, 'person', { ws: A.id, person_id: staff.personId });
    const taker = await account({ label: 'taker' });
    await ok(A.owner, 'update_person', {
      ws: A.id, person_id: staff.personId,
      body: JSON.stringify({ expectedUpdatedAt: person.updatedAt, email: taker.email }),
    });
    assert.deepEqual((await ok(staff, 'invitations', { include_declined: true })).items, []);
    await refused(staff, 'accept_invitation', { invitation_id: staff.personId }, 'NOT_FOUND');
  });
});
