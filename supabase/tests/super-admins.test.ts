// Several super administrators of one organisation: each does everything the
// first can, and the organisation is never left without one.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one } from './helpers/db.ts';
import { assertCounted, ok, refused } from './helpers/expect.ts';
import { account, address } from './helpers/personas.ts';
import { invite, member, suite, workspace } from './helpers/world.ts';

suite();

const EMPTY = { type: 'doc', content: [] };
const supers = async (ws: string) =>
  (await one(`select count(*) as n from app.people where workspace_id = $1 and role = 'SUPER_ADMIN' and is_active`, [ws])).n;

describe('a second super administrator', () => {
  test('is added by the first, accepts with the invited address, and is its equal', async () => {
    const A = await workspace('two-supers');
    const staff = await member(A, 'STAFF');
    const overview = await ok(A.owner, 'people_overview', { ws: A.id });
    assert.deepEqual(overview.creatableRoles, ['SUPER_ADMIN', 'HR_ADMIN', 'MANAGER', 'STAFF']);

    const pending = await invite(A, 'SUPER_ADMIN');
    assert.equal(pending.role, 'SUPER_ADMIN');
    assert.equal(pending.isPending, true);
    // Until they accept they are nobody: the address alone opens nothing.
    const second = await account({ label: 'second-super', email: pending.email });
    await refused(second, 'me', { ws: A.id }, 'NOT_FOUND');
    assert.equal((await ok(second, 'session')).invitations[0].role, 'SUPER_ADMIN');
    const joined = await ok(second, 'accept_invitation', { invitation_id: pending.id });
    assert.deepEqual(joined, { id: A.id, name: A.name, slug: A.slug, role: 'SUPER_ADMIN' });

    // They change roles, the first's among them.
    const promoted = await ok(second, 'set_role', { ws: A.id, person_id: staff.personId, role: 'HR_ADMIN' });
    assert.equal(promoted.role, 'HR_ADMIN');
    // They add people of every role, singly and as a list.
    const third = await ok(second, 'create_person', {
      ws: A.id,
      body: JSON.stringify({ username: 'third.super', displayName: 'Third Super', email: address('third'), role: 'SUPER_ADMIN' }),
    });
    assert.equal(third.person.role, 'SUPER_ADMIN');
    const { added } = await ok(second, 'add_people', {
      ws: A.id,
      body: JSON.stringify({ people: [
        { displayName: 'Listed Manager', email: address('listed'), role: 'MANAGER' },
        { displayName: 'Listed Staff', email: address('listed'), role: 'STAFF' },
      ] }),
    });
    assert.equal(added.length, 2);
    // They rename the organisation and it is renamed for the first.
    await ok(second, 'save_site_settings', {
      ws: A.id, edit_counter: 0,
      body: JSON.stringify({ companyName: 'Renamed By The Second', logo: null, copyrightLine: '', privacyPolicy: EMPTY, termsOfUse: EMPTY }),
    });
    assert.equal((await ok(A.owner, 'session')).memberships[0].name, 'Renamed By The Second');
    assert.equal((await ok(A.owner, 'site_settings', { ws: A.id })).companyName, 'Renamed By The Second');

    const demoted = await ok(second, 'set_role', { ws: A.id, person_id: A.owner.personId, role: 'STAFF' });
    assert.equal(demoted.role, 'STAFF');
    await refused(A.owner, 'people', { ws: A.id }, 'FORBIDDEN');
    await ok(second, 'set_role', { ws: A.id, person_id: A.owner.personId, role: 'SUPER_ADMIN' });
    await ok(A.owner, 'people', { ws: A.id });
    await assertCounted(A.id);
  });

  test('the first leaves once the second has accepted; the last cannot leave, be demoted or be deactivated', async () => {
    const A = await workspace('hand-over');
    const staff = await member(A, 'STAFF');
    const pending = await invite(A, 'SUPER_ADMIN');
    // A super administrator who has not accepted yet is not one to hand over to.
    await refused(A.owner, 'leave_workspace', { ws: A.id }, 'LAST_SUPER_ADMIN');
    const second = await account({ email: pending.email });
    await ok(second, 'accept_invitation', { invitation_id: pending.id });
    second.personId = pending.id;

    assert.deepEqual(await ok(A.owner, 'leave_workspace', { ws: A.id }), { left: true });
    await refused(A.owner, 'me', { ws: A.id }, 'NOT_FOUND');
    assert.deepEqual((await ok(A.owner, 'session')).memberships, []);

    // The second is now the only one who has accepted.
    await refused(second, 'leave_workspace', { ws: A.id }, 'LAST_SUPER_ADMIN');
    await refused(second, 'set_role', { ws: A.id, person_id: second.personId, role: 'STAFF' }, 'OWN_ACCOUNT');
    await refused(second, 'deactivate_person', { ws: A.id, person_id: second.personId }, 'OWN_ACCOUNT');
    await refused(second, 'delete_my_account', {}, 'LAST_SUPER_ADMIN');
    assert.equal((await ok(second, 'me', { ws: A.id })).role, 'SUPER_ADMIN');
    // Leaving deactivated the first's person: no invitation back is left,
    // with the super administrator's role or any other, and what they held
    // before is refused them.
    const left = await one('select is_active, user_id, role from app.people where id = $1', [A.owner.personId]);
    assert.deepEqual(left, { is_active: false, user_id: null, role: 'SUPER_ADMIN' });
    const after = await ok(A.owner, 'session');
    assert.deepEqual(after.invitations, []);
    assert.equal(after.declinedCount, 0);
    await refused(A.owner, 'accept_invitation', { invitation_id: A.owner.personId }, 'NOT_FOUND');
    await refused(A.owner, 'site_settings', { ws: A.id }, 'NOT_FOUND');
    assert.equal(await supers(A.id), 1);
    // The remaining administrator sees them among the deactivated, and may ask them back.
    const gone = await ok(second, 'person', { ws: A.id, person_id: A.owner.personId });
    assert.equal(gone.isActive, false);
    await ok(second, 'set_role', { ws: A.id, person_id: A.owner.personId, role: 'STAFF' });
    await ok(second, 'reactivate_person', { ws: A.id, person_id: A.owner.personId });
    const back = (await ok(A.owner, 'session')).invitations;
    assert.deepEqual(back.map((each: any) => [each.workspaceSlug, each.role]), [[A.slug, 'STAFF']]);
    await ok(second, 'deactivate_person', { ws: A.id, person_id: A.owner.personId });
    const hr = await ok(second, 'set_role', { ws: A.id, person_id: staff.personId, role: 'HR_ADMIN' });
    assert.equal(hr.role, 'HR_ADMIN');
    // Nobody below can remove the last one.
    await refused(staff, 'set_role', { ws: A.id, person_id: second.personId, role: 'STAFF' }, 'ACCOUNT_NOT_MANAGEABLE');
    await refused(staff, 'deactivate_person', { ws: A.id, person_id: second.personId }, 'ACCOUNT_NOT_MANAGEABLE');
    await refused(staff, 'unlink_person', { ws: A.id, person_id: second.personId }, 'ACCOUNT_NOT_MANAGEABLE');
    assert.equal(await supers(A.id), 1);
    await assertCounted(A.id);
  });

  test('three at once: any one removes another, and the organisation deleted by one is gone for all', async () => {
    const A = await workspace('three-supers');
    const second = await member(A, 'SUPER_ADMIN');
    const third = await member(A, 'SUPER_ADMIN');
    assert.equal(await supers(A.id), 3);
    await ok(third, 'deactivate_person', { ws: A.id, person_id: second.personId });
    await refused(second, 'me', { ws: A.id }, 'NOT_FOUND');
    assert.equal(await supers(A.id), 2);
    await ok(A.owner, 'reactivate_person', { ws: A.id, person_id: second.personId });
    await ok(second, 'unlink_person', { ws: A.id, person_id: third.personId });
    await refused(third, 'me', { ws: A.id }, 'NOT_FOUND');

    assert.deepEqual(await ok(second, 'delete_workspace', { ws: A.id, confirm_name: A.name }), { deleted: true });
    await refused(A.owner, 'me', { ws: A.id }, 'NOT_FOUND');
    assert.deepEqual((await ok(A.owner, 'session')).memberships, []);
  });

  test('a super administrator of one organisation is nobody in another', async () => {
    const A = await workspace('own-supers');
    const B = await workspace('their-supers');
    const second = await member(A, 'SUPER_ADMIN');
    await refused(second, 'set_role', { ws: B.id, person_id: B.owner.personId, role: 'STAFF' }, 'NOT_FOUND');
    await refused(second, 'set_role', { ws: A.id, person_id: B.owner.personId, role: 'STAFF' }, 'NOT_FOUND');
    await refused(second, 'add_people', {
      ws: B.id, body: JSON.stringify({ people: [{ displayName: 'Planted', email: address('planted'), role: 'SUPER_ADMIN' }] }),
    }, 'NOT_FOUND');
    assert.equal(await supers(B.id), 1);
  });
});
