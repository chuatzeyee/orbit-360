// Invitations: listed by verified address, accepted or declined by the
// invited account's own act, and never claimed at sign-in.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, sql, withPlan, withSettings } from './helpers/db.ts';
import { assertCounted, ok, refused, trail } from './helpers/expect.ts';
import { account, address } from './helpers/personas.ts';
import { newId } from './helpers/tokens.ts';
import { invite, member, suite, workspace } from './helpers/world.ts';

suite();

describe('the list', () => {
  test('an invitation shows the workspace\'s name and address, the role offered and who added the person, and nothing else', async () => {
    const A = await workspace('inviting');
    const person = await invite(A, 'MANAGER');
    const invited = await account({ email: person.email });
    const session = await ok(invited, 'session');
    assert.equal(session.invitations.length, 1);
    const [invitation] = session.invitations;
    assert.deepEqual(Object.keys(invitation).sort(), [
      'addedAt', 'declined', 'id', 'invitedByEmail', 'role', 'workspaceName', 'workspaceSlug',
    ]);
    assert.deepEqual(
      { ...invitation, addedAt: null },
      {
        id: person.id, workspaceName: A.name, workspaceSlug: A.slug, role: 'MANAGER',
        invitedByEmail: A.owner.email, addedAt: null, declined: false,
      },
    );
    assert.match(invitation.addedAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
    assert.deepEqual((await ok(invited, 'invitations')).items, session.invitations);
    // Signing in bound nothing.
    assert.deepEqual(session.memberships, []);
    assert.equal((await one('select user_id from app.people where id = $1', [person.id])).user_id, null);
  });

  test('addresses match without regard to case, and nothing more', async () => {
    const A = await workspace('case');
    const email = address('Mixed.Case');
    const person = await invite(A, 'STAFF', { email: email.toUpperCase() });
    assert.equal(person.email, email.toLowerCase());
    const invited = await account({ email: email.replace('mixed', 'MIXED') });
    assert.equal((await ok(invited, 'session')).invitations.length, 1);
    // A plus-suffix or a dot is another address.
    const [local, domain] = email.toLowerCase().split('@');
    for (const near of [`${local}+orbit@${domain}`, `${local.replace('.', '')}@${domain}`]) {
      assert.deepEqual((await ok(await account({ email: near }), 'session')).invitations, []);
    }
  });

  test('oldest first, at most 20', async () => {
    const email = address('popular');
    const invited = await account({ email });
    const names: string[] = [];
    for (let n = 0; n < 22; n += 1) {
      const ws = await workspace(`many${n}`);
      await invite(ws, 'STAFF', { email });
      names.push(ws.name);
    }
    const { invitations } = await ok(invited, 'session');
    assert.equal(invitations.length, 20);
    assert.deepEqual(invitations.map((each: any) => each.workspaceName), names.slice(0, 20));
  });

  test('a deactivated pending person, and a person of a suspended workspace, are offered to nobody', async () => {
    const A = await workspace('withdrawn');
    const person = await invite(A);
    const invited = await account({ email: person.email });
    await ok(A.owner, 'deactivate_person', { ws: A.id, person_id: person.id });
    assert.deepEqual((await ok(invited, 'session')).invitations, []);
    await refused(invited, 'accept_invitation', { invitation_id: person.id }, 'NOT_FOUND');
    await ok(A.owner, 'reactivate_person', { ws: A.id, person_id: person.id });
    assert.equal((await ok(invited, 'session')).invitations.length, 1);

    await sql(`select app.suspend_workspace($1, 'test')`, [A.id]);
    assert.deepEqual((await ok(invited, 'session')).invitations, []);
    await refused(invited, 'accept_invitation', { invitation_id: person.id }, 'NOT_FOUND');
    await refused(invited, 'decline_invitation', { invitation_id: person.id }, 'NOT_FOUND');
    await sql(`select app.resume_workspace($1)`, [A.id]);
    assert.equal((await ok(invited, 'session')).invitations.length, 1);
  });

  test('the inviter\'s address is shown only while the inviter still holds their person', async () => {
    const A = await workspace('inviter');
    const hr = await member(A, 'HR_ADMIN');
    const person = await invite(A, 'STAFF', {}, hr);
    const invited = await account({ email: person.email });
    assert.equal((await ok(invited, 'session')).invitations[0].invitedByEmail, hr.email);
    await ok(A.owner, 'unlink_person', { ws: A.id, person_id: hr.personId });
    assert.equal((await ok(invited, 'session')).invitations[0].invitedByEmail, null);
  });
});

describe('accept_invitation', () => {
  test('binds the account by its Google subject, and the workspace learns it then', async () => {
    const A = await workspace('accepting');
    const person = await invite(A, 'HR_ADMIN');
    const invited = await account({ email: person.email });
    const before_ = (await trail(A.id)).length;

    const answer = await ok(invited, 'accept_invitation', { invitation_id: person.id });
    assert.deepEqual(answer, { id: A.id, name: A.name, slug: A.slug, role: 'HR_ADMIN' });
    const row = await one('select * from app.people where id = $1', [person.id]);
    assert.equal(row.user_id, invited.userId);
    assert.equal(row.google_sub, invited.sub);
    assert.ok(row.accepted_at);

    const rows = await trail(A.id);
    assert.equal(rows.length, before_ + 1);
    const last = rows.at(-1)!;
    assert.equal(last.action, 'MEMBERSHIP_ACCEPTED');
    assert.equal(last.entity_id, person.id);
    assert.equal(last.actor_person_id, person.id);
    assert.equal(last.actor_user_id, invited.userId);

    const detail = await ok(A.owner, 'person', { ws: A.id, person_id: person.id });
    assert.equal(detail.isPending, false);
    assert.ok(detail.acceptedAt);
    assert.equal((await ok(invited, 'me', { ws: A.id })).role, 'HR_ADMIN');
    const session = await ok(invited, 'session');
    assert.deepEqual(session.invitations, []);
    assert.equal(session.memberships.length, 1);
    await assertCounted(A.id);
  });

  test('accepting twice, or what is not an invitation, is NOT_FOUND', async () => {
    const A = await workspace('twice');
    const person = await invite(A);
    const invited = await account({ email: person.email });
    await ok(invited, 'accept_invitation', { invitation_id: person.id });
    await refused(invited, 'accept_invitation', { invitation_id: person.id }, 'NOT_FOUND');
    await refused(invited, 'accept_invitation', { invitation_id: newId() }, 'NOT_FOUND');
    await refused(invited, 'accept_invitation', { invitation_id: A.owner.personId }, 'NOT_FOUND');
    await refused(invited, 'accept_invitation', { invitation_id: null }, 'NOT_FOUND');
    assert.equal((await trail(A.id)).filter((row) => row.action === 'MEMBERSHIP_ACCEPTED').length, 1);
  });

  test('an account that is already a member of the workspace cannot hold a second person in it', async () => {
    const A = await workspace('second');
    const person = await member(A);
    // The person's Google address changes; the administrator adds the new one.
    const next = address('renamed');
    await sql(
      `update auth.identities set identity_data = identity_data || jsonb_build_object('email', $2::text) where user_id = $1`,
      [person.userId, next],
    );
    const added = await invite(A, 'STAFF', { email: next });
    assert.equal((await ok(person, 'session')).invitations[0].id, added.id);
    await refused(person, 'accept_invitation', { invitation_id: added.id }, 'CONFLICT');
    assert.equal((await one('select user_id from app.people where id = $1', [added.id])).user_id, null);
  });

  test('is refused above 10 memberships, and in read-only mode', async () => {
    const A = await workspace('limits');
    const B = await workspace('limits-two');
    const email = address('joiner');
    const inA = await invite(A, 'STAFF', { email });
    const inB = await invite(B, 'STAFF', { email });
    const joiner = await account({ email });
    await withSettings({ read_only: true }, async () => {
      await refused(joiner, 'accept_invitation', { invitation_id: inA.id }, 'SERVICE_UNAVAILABLE');
      await refused(joiner, 'decline_invitation', { invitation_id: inA.id }, 'SERVICE_UNAVAILABLE');
    });
    await withPlan({ max_memberships: 1 }, async () => {
      await ok(joiner, 'accept_invitation', { invitation_id: inA.id });
      const details = await refused(joiner, 'accept_invitation', { invitation_id: inB.id }, 'QUOTA_EXCEEDED');
      assert.deepEqual(details, { limit: 'memberships', held: 1, most: 1 });
    });
    await ok(joiner, 'accept_invitation', { invitation_id: inB.id });
  });

  test('an account whose address Google has not verified is offered nothing and can accept nothing', async () => {
    const A = await workspace('unverified');
    const person = await invite(A);
    const unverified = await account({ email: person.email, verified: false });
    const session = await ok(unverified, 'session');
    assert.deepEqual(session.invitations, []);
    assert.equal(session.declinedCount, 0);
    await refused(unverified, 'accept_invitation', { invitation_id: person.id }, 'NOT_FOUND');
    await refused(unverified, 'decline_invitation', { invitation_id: person.id }, 'NOT_FOUND');
  });
});

describe('decline_invitation', () => {
  test('hides the invitation for that account, and can be undone by accepting after all', async () => {
    const A = await workspace('declining');
    const person = await invite(A);
    const invited = await account({ email: person.email });
    assert.deepEqual(await ok(invited, 'decline_invitation', { invitation_id: person.id }), { declined: true });
    // Declining again changes nothing.
    await ok(invited, 'decline_invitation', { invitation_id: person.id });

    const session = await ok(invited, 'session');
    assert.deepEqual(session.invitations, []);
    assert.equal(session.declinedCount, 1);
    assert.deepEqual((await ok(invited, 'invitations', { include_declined: false })).items, []);
    const all = (await ok(invited, 'invitations', { include_declined: true })).items;
    assert.equal(all.length, 1);
    assert.equal(all[0].declined, true);

    await ok(invited, 'accept_invitation', { invitation_id: person.id });
    assert.equal((await one('select count(*) as n from app.declined_invitations where person_id = $1', [person.id])).n, 0);
    assert.equal((await ok(invited, 'session')).declinedCount, 0);
  });

  test('changes nothing in the workspace: no audit row, no byte, no sign on the person', async () => {
    const A = await workspace('unseen');
    const person = await invite(A);
    const snapshot = async () => ({
      detail: await ok(A.owner, 'person', { ws: A.id, person_id: person.id }),
      trail: await trail(A.id),
      usage: await one('select * from app.workspace_usage where workspace_id = $1', [A.id]),
      row: await one('select * from app.people where id = $1', [person.id]),
    });
    const before_ = await snapshot();
    const invited = await account({ email: person.email });
    await ok(invited, 'session');
    await ok(invited, 'invitations', { include_declined: true });
    await ok(invited, 'decline_invitation', { invitation_id: person.id });
    assert.deepEqual(await snapshot(), before_);
  });

  test('a decline is the account\'s own: another account with the address later is still invited', async () => {
    const A = await workspace('own');
    const person = await invite(A);
    const first = await account({ email: person.email });
    await ok(first, 'decline_invitation', { invitation_id: person.id });
    await ok(first, 'delete_my_account');
    const later = await account({ email: person.email });
    assert.equal((await ok(later, 'session')).invitations.length, 1);
  });
});
