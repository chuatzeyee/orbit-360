// Creating, leaving and deleting a workspace, and deleting an account.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, sql, withPlan, withSettings } from './helpers/db.ts';
import { assertCounted, ok, refused, trail } from './helpers/expect.ts';
import { account, signInAgain } from './helpers/personas.ts';
import { invite, member, placed, suite, workspace, slug, type Workspace } from './helpers/world.ts';

suite();

/** How many rows of every table of app still carry the workspace. */
async function rowsOf(ws: string): Promise<Record<string, number>> {
  const tables = await sql(
    `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     join pg_attribute a on a.attrelid = c.oid and a.attname = 'workspace_id'
     where n.nspname = 'app' and c.relkind = 'r' order by 1`,
  );
  const counts: Record<string, number> = {};
  for (const { relname } of tables) {
    counts[relname] = (await one(`select count(*) as n from app.${relname} where workspace_id = $1`, [ws])).n;
  }
  counts.workspaces = (await one('select count(*) as n from app.workspaces where id = $1', [ws])).n;
  return counts;
}

describe('create_workspace', () => {
  test('creates the workspace, its usage and settings, and the caller as its first super administrator', async () => {
    const owner = await account({ label: 'founder', name: 'Fay Founder' });
    const made = await ok(owner, 'create_workspace', { name: '  Northwind Trading  ', slug: slug() });
    assert.deepEqual(Object.keys(made).sort(), ['id', 'name', 'role', 'slug']);
    assert.equal(made.name, 'Northwind Trading');
    assert.equal(made.role, 'SUPER_ADMIN');

    const row = await one('select * from app.workspaces where id = $1', [made.id]);
    assert.equal(row.created_by, owner.userId);
    assert.equal(row.created_by_sub, owner.sub);
    assert.equal(row.plan_code, 'free');

    const person = await one('select * from app.people where workspace_id = $1', [made.id]);
    assert.equal(person.role, 'SUPER_ADMIN');
    assert.equal(person.user_id, owner.userId);
    assert.equal(person.google_sub, owner.sub);
    assert.ok(person.accepted_at);
    assert.equal(person.email, owner.email);
    assert.equal(person.display_name, 'Fay Founder');
    assert.equal(person.username, owner.email.split('@')[0]);

    const settings = await ok(owner, 'site_settings', { ws: made.id });
    assert.equal(settings.companyName, 'Northwind Trading');
    assert.equal(settings.logo, null);
    assert.equal(settings.logoVersion, 0);

    const rows = await trail(made.id);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].action, 'WORKSPACE_CREATED');
    assert.equal(rows[0].seq, 1);
    assert.equal(rows[0].actor_person_id, person.id);
    await assertCounted(made.id);

    const platform = await one(
      `select * from app.audit_logs where workspace_id is null and entity_id = $1`, [made.id],
    );
    assert.equal(platform.action, 'WORKSPACE_CREATED');
    assert.ok(!JSON.stringify(platform).includes(owner.sub), 'the subject is kept as a digest only');
    assert.equal((await ok(owner, 'session')).memberships[0].id, made.id);
  });

  test('refuses a name that is empty, too long or not one line', async () => {
    const owner = await account();
    for (const name of ['', '   ', 'x'.repeat(81), 'two\nlines', null]) {
      const details = await refused(owner, 'create_workspace', { name, slug: slug() }, 'VALIDATION_FAILED');
      assert.equal(details.fields[0].path, 'name');
    }
    await ok(owner, 'create_workspace', { name: 'x'.repeat(80), slug: slug() });
  });

  test('needs an address Google has verified', async () => {
    await refused(await account({ verified: false }), 'create_workspace', { name: 'Unverified', slug: slug() }, 'EMAIL_NOT_VERIFIED');
  });

  test('while listed only is on, only listed addresses may create', async () => {
    const listed = await account();
    const other = await account();
    await withSettings({ listed_only: true }, async () => {
      await refused(other, 'create_workspace', { name: 'Not yet', slug: slug() }, 'LISTED_ONLY');
      await sql(`select app.allow_preview_address($1)`, [listed.email]);
      await ok(listed, 'create_workspace', { name: 'Listed', slug: slug() });
    });
    // People invited into an existing workspace accept as normal.
    const host = await workspace('preview-host');
    await withSettings({ listed_only: true }, async () => {
      const guest = await member(host);
      await ok(guest, 'me', { ws: host.id });
    });
  });

  test('an account may have 2 workspaces it created and not deleted', async () => {
    const owner = await account();
    await withPlan({ max_workspaces_owned: 2 }, async () => {
      const first = await ok(owner, 'create_workspace', { name: 'One', slug: slug() });
      await ok(owner, 'create_workspace', { name: 'Two', slug: slug() });
      const details = await refused(owner, 'create_workspace', { name: 'Three', slug: slug() }, 'QUOTA_EXCEEDED');
      assert.deepEqual(details, { limit: 'workspacesOwned', held: 2, most: 2 });
      await ok(owner, 'delete_workspace', { ws: first.id, confirm_name: 'One' });
      await ok(owner, 'create_workspace', { name: 'Three', slug: slug() });
    });
  });

  test('and may create 3 in 30 days, deleted or not, even as a new account of the same Google subject', async () => {
    const owner = await account();
    await withPlan({ max_workspaces_created_30d: 3 }, async () => {
      for (const name of ['One', 'Two', 'Three']) {
        const made = await ok(owner, 'create_workspace', { name, slug: slug() });
        await ok(owner, 'delete_workspace', { ws: made.id, confirm_name: name });
      }
      const details = await refused(owner, 'create_workspace', { name: 'Four', slug: slug() }, 'QUOTA_EXCEEDED');
      assert.deepEqual(details, { limit: 'workspacesCreated30Days', held: 3, most: 3 });
      await ok(owner, 'delete_my_account');
      const again = await account({ email: owner.email, sub: owner.sub });
      await refused(again, 'create_workspace', { name: 'Four', slug: slug() }, 'QUOTA_EXCEEDED');
      // The count is of 30 days.
      await sql(
        `alter table app.audit_logs disable trigger audit_logs_no_update_or_delete;
         update app.audit_logs set at = now() - interval '31 days'
         where workspace_id is null and action = 'WORKSPACE_CREATED' and facts ->> 'subHash' = app.sub_hash('${owner.sub}');
         alter table app.audit_logs enable trigger audit_logs_no_update_or_delete;`,
      );
      await ok(again, 'create_workspace', { name: 'Four', slug: slug() });
    });
  });

  test('the platform takes so many a day, so many in all, and none above the soft limit', async () => {
    const owner = await account();
    const today = (await one(
      `select count(*) as n from app.workspaces where created_at > now() - interval '1 day'`,
    )).n;
    await withSettings({ max_workspaces_per_day: today }, async () => {
      await refused(owner, 'create_workspace', { name: 'Late', slug: slug() }, 'PLATFORM_FULL');
    });
    const all = (await one('select count(*) as n from app.workspaces')).n;
    await withSettings({ max_workspaces: all }, async () => {
      await refused(owner, 'create_workspace', { name: 'Late', slug: slug() }, 'PLATFORM_FULL');
    });
    await withSettings({ db_bytes: 351 * 1048576 }, async () => {
      await refused(owner, 'create_workspace', { name: 'Late', slug: slug() }, 'PLATFORM_FULL');
    });
    await ok(owner, 'create_workspace', { name: 'In time', slug: slug() });
  });

  test('is refused in read-only mode, when creation is closed, and above 10 memberships', async () => {
    const owner = await account();
    await withSettings({ read_only: true }, async () => {
      const details = await refused(owner, 'create_workspace', { name: 'No', slug: slug() }, 'SERVICE_UNAVAILABLE');
      assert.deepEqual(details, { reason: 'READ_ONLY' });
    });
    await withSettings({ workspace_creation_open: false }, async () => {
      const details = await refused(owner, 'create_workspace', { name: 'No', slug: slug() }, 'SERVICE_UNAVAILABLE');
      assert.deepEqual(details, { reason: 'CREATION_CLOSED' });
    });
    await ok(owner, 'create_workspace', { name: 'First', slug: slug() });
    await withPlan({ max_memberships: 1 }, async () => {
      const details = await refused(owner, 'create_workspace', { name: 'Second', slug: slug() }, 'QUOTA_EXCEEDED');
      assert.deepEqual(details, { limit: 'memberships', held: 1, most: 1 });
    });
    assert.equal((await one('select count(*) as n from app.workspaces where created_by = $1', [owner.userId])).n, 1);
  });
});

describe('leave_workspace', () => {
  test('parts the account from the person and deactivates them: no invitation back is left', async () => {
    const A = await workspace('leave');
    const person = await member(A, 'MANAGER');
    assert.deepEqual(await ok(person, 'leave_workspace', { ws: A.id }), { left: true });
    const row = await one('select * from app.people where id = $1', [person.personId]);
    assert.equal(row.user_id, null);
    assert.equal(row.google_sub, null);
    assert.equal(row.accepted_at, null);
    assert.equal(row.is_active, false);
    assert.equal(row.role, 'MANAGER', 'the role and the reporting line stay with the person');
    const last = (await trail(A.id)).at(-1)!;
    assert.equal(last.action, 'MEMBERSHIP_LEFT');
    assert.equal(last.entity_id, person.personId);
    await refused(person, 'me', { ws: A.id }, 'NOT_FOUND');
    const session = await ok(person, 'session');
    assert.deepEqual(session.memberships, []);
    assert.deepEqual(session.invitations, []);
    await refused(person, 'accept_invitation', { invitation_id: person.personId }, 'NOT_FOUND');
    // An administrator who wants them back reactivates the person, and the address is invited again.
    await ok(A.owner, 'reactivate_person', { ws: A.id, person_id: person.personId });
    assert.equal((await ok(person, 'session')).invitations[0].id, person.personId);
    await ok(person, 'accept_invitation', { invitation_id: person.personId });
    await ok(person, 'me', { ws: A.id });
    await assertCounted(A.id);
  });

  test('is refused for the only super administrator who has accepted', async () => {
    const A = await workspace('last');
    await refused(A.owner, 'leave_workspace', { ws: A.id }, 'LAST_SUPER_ADMIN');
    // Another super administrator who is only pending does not count.
    const second = await invite(A, 'SUPER_ADMIN');
    await refused(A.owner, 'leave_workspace', { ws: A.id }, 'LAST_SUPER_ADMIN');
    const taker = await account({ email: second.email });
    await ok(taker, 'accept_invitation', { invitation_id: second.id });
    await ok(A.owner, 'leave_workspace', { ws: A.id });
    await refused(taker, 'leave_workspace', { ws: A.id }, 'LAST_SUPER_ADMIN');
  });

  test('is refused in read-only mode and for a stranger', async () => {
    const A = await workspace('stay');
    const person = await member(A);
    await withSettings({ read_only: true }, async () => {
      await refused(person, 'leave_workspace', { ws: A.id }, 'SERVICE_UNAVAILABLE');
    });
    await refused(await account(), 'leave_workspace', { ws: A.id }, 'NOT_FOUND');
  });
});

describe('delete_workspace', () => {
  test('needs the name typed, and a super administrator', async () => {
    const A = await workspace('doomed');
    const hr = await member(A, 'HR_ADMIN');
    await refused(hr, 'delete_workspace', { ws: A.id, confirm_name: A.name }, 'FORBIDDEN');
    for (const confirm_name of ['', 'something else', A.name.toUpperCase(), null]) {
      const details = await refused(A.owner, 'delete_workspace', { ws: A.id, confirm_name }, 'VALIDATION_FAILED');
      assert.equal(details.fields[0].path, 'confirmName');
    }
    assert.equal((await rowsOf(A.id)).workspaces, 1);
  });

  test('deletes everything of the workspace and nothing of another', async () => {
    const A = await workspace('gone');
    const B = await workspace('kept');
    const staff = await member(A);
    const division = await ok(A.owner, 'save_org_unit', {
      ws: A.id, body: JSON.stringify(await placed(A, { level: 'DIVISION', parentId: null, name: 'Sales', code: 'SAL' })),
    });
    await invite(A, 'STAFF', { unitId: division.id, managerId: staff.personId });
    const pending = await invite(A, 'STAFF');
    await ok(await account({ email: pending.email }), 'decline_invitation', { invitation_id: pending.id });
    const before_ = await rowsOf(A.id);
    assert.ok(before_.people === 4 && before_.org_units === 1 && before_.audit_logs > 5);
    const keptBefore = await rowsOf(B.id);

    assert.deepEqual(await ok(A.owner, 'delete_workspace', { ws: A.id, confirm_name: A.name }), { deleted: true });
    const after_ = await rowsOf(A.id);
    assert.ok(Object.values(after_).every((count) => count === 0), JSON.stringify(after_));
    assert.deepEqual(await rowsOf(B.id), keptBefore);
    assert.equal((await one('select count(*) as n from app.declined_invitations where person_id = $1', [pending.id])).n, 0);

    const platform = await one(
      `select * from app.audit_logs where workspace_id is null and action = 'WORKSPACE_DELETED' and entity_id = $1`, [A.id],
    );
    assert.equal(platform.facts.people, 4);
    assert.equal(platform.facts.reason, 'DELETED_BY_OWNER');
    assert.ok(!JSON.stringify(platform).includes(A.name), 'no name is kept of a workspace that is gone');

    await refused(A.owner, 'me', { ws: A.id }, 'NOT_FOUND');
    await refused(staff, 'me', { ws: A.id }, 'NOT_FOUND');
    assert.deepEqual((await ok(staff, 'session')).memberships, []);
  });
});

describe('delete_my_account', () => {
  test('parts the account from every person it holds, and removes the account', async () => {
    const A = await workspace('acct-a');
    const B = await workspace('acct-b');
    const person = await member(A, 'HR_ADMIN');
    const inB = await invite(B, 'STAFF', { email: person.email });
    await ok(person, 'accept_invitation', { invitation_id: inB.id });

    await ok(person, 'delete_my_account');
    for (const table of ['users', 'identities', 'sessions']) {
      const column = table === 'users' ? 'id' : 'user_id';
      assert.equal((await one(`select count(*) as n from auth.${table} where ${column} = $1`, [person.userId])).n, 0);
    }
    const rows = await sql('select user_id, google_sub, accepted_at, is_active from app.people where id = any($1)', [[person.personId, inB.id]]);
    assert.deepEqual(rows, [
      { user_id: null, google_sub: null, accepted_at: null, is_active: true },
      { user_id: null, google_sub: null, accepted_at: null, is_active: true },
    ]);
    for (const ws of [A, B]) {
      const last = (await trail(ws.id)).at(-1)!;
      assert.equal(last.action, 'MEMBERSHIP_LEFT');
      assert.deepEqual(last.facts, { reason: 'ACCOUNT_DELETED' });
      await assertCounted(ws.id);
    }
    assert.equal((await one('select count(*) as n from app.rate_minutes where user_id = $1', [person.userId])).n, 0);
    await refused(person, 'session', {}, 'UNAUTHENTICATED');

    // The same Google account signs up again: a new user, the same subject.
    const again = await account({ email: person.email, sub: person.sub });
    const session = await ok(again, 'session');
    assert.deepEqual(session.memberships, []);
    assert.equal(session.invitations.length, 2, 'both people are pending and theirs to accept');
  });

  test('a workspace the account is alone in goes with it', async () => {
    const A = await workspace('alone');
    await ok(A.owner, 'delete_my_account');
    assert.equal((await rowsOf(A.id)).workspaces, 0);
    const platform = await one(
      `select facts from app.audit_logs where workspace_id is null and action = 'WORKSPACE_DELETED' and entity_id = $1`, [A.id],
    );
    assert.equal(platform.facts.reason, 'ACCOUNT_DELETED');
  });

  test('is refused while the account is the only super administrator of a workspace that has other people', async () => {
    const A = await workspace('held');
    const staff = await member(A);
    const details = await refused(A.owner, 'delete_my_account', {}, 'LAST_SUPER_ADMIN');
    assert.deepEqual(details, { workspaceId: A.id });
    assert.equal((await one('select count(*) as n from auth.users where id = $1', [A.owner.userId])).n, 1);
    await ok(A.owner, 'me', { ws: A.id });
    // Once another super administrator has accepted, it goes through.
    await ok(A.owner, 'set_role', { ws: A.id, person_id: staff.personId, role: 'SUPER_ADMIN' });
    await ok(A.owner, 'delete_my_account');
    await ok(staff, 'me', { ws: A.id });
  });

  test('nothing is half done when it is refused', async () => {
    const solo = await workspace('first-of-two');
    const owner = solo.owner;
    const second = await ok(owner, 'create_workspace', { name: 'Second of two', slug: slug() });
    await ok(owner, 'create_person', {
      ws: second.id,
      body: JSON.stringify({ username: 'colleague', displayName: 'Colleague', email: 'colleague@orbit.test', role: 'STAFF' }),
    });
    await refused(owner, 'delete_my_account', {}, 'LAST_SUPER_ADMIN');
    assert.equal((await rowsOf(solo.id)).workspaces, 1, 'the workspace it was alone in is still there');
    await ok(owner, 'me', { ws: solo.id });
  });

  test('an account deleted elsewhere (the dashboard) leaves its people pending, not half linked', async () => {
    const A = await workspace('dashboard');
    const person = await member(A);
    await sql('delete from auth.users where id = $1', [person.userId]);
    const row = await one('select user_id, google_sub, accepted_at from app.people where id = $1', [person.personId]);
    assert.deepEqual(row, { user_id: null, google_sub: null, accepted_at: null });
  });

  test('is refused in read-only mode', async () => {
    const persona = await account();
    await withSettings({ read_only: true }, async () => {
      await refused(persona, 'delete_my_account', {}, 'SERVICE_UNAVAILABLE');
    });
    await ok(await signInAgain(persona), 'delete_my_account');
  });
});
