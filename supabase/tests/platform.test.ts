// platform_status and session: what anyone, and any signed-in account, is told.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { sql, withPlan, withSettings } from './helpers/db.ts';
import { ok } from './helpers/expect.ts';
import { account } from './helpers/personas.ts';
import { call } from './helpers/rest.ts';
import { invite, member, suite, workspace } from './helpers/world.ts';

suite();

const status = async () => (await call(null, 'platform_status', {}, { method: 'GET' })).body;

describe('platform_status', () => {
  test('says what the switches say', async () => {
    // What Singapore adds: the same whatever the switches say.
    const singapore = {
      singaporeOnly: true, operatorContact: { name: 'Orbit operator', email: 'operator@orbit.test' },
      agreements: { terms: 'sg-3', dpa: 'sg-3' }, retentionChoices: [6, 12, 24, 36], retentionDefault: 24,
    };
    const limits = { people: 50, orgUnits: 60, surveys: 6, cycles: 8, openCycles: 2, ratees: 40, assignments: 400, megabytes: 8, organisationsPerAccount: 2, registrationsPer30Days: 3, organisationsInAll: 1000000, registrationsPerDay: 1000000, serviceMegabytes: 350 };
    // The two ceilings of the whole service stay loosened here: a database that has run other files holds more than 80.
    await withPlan({ max_workspaces_owned: 2, max_workspaces_created_30d: 3 }, () => withSettings({ max_workspaces: 1000000 }, async () => {
      assert.deepEqual(await status(), {
        open: true, readOnly: false, preview: false, listedOnly: false, full: false, notice: null, limits, ...singapore,
      });
      await withSettings(
        { preview: true, listed_only: true, read_only: true, workspace_creation_open: false, notice: 'Back at nine.' },
        async () => {
          assert.deepEqual(await status(), {
            open: false, readOnly: true, preview: true, listedOnly: true, full: false, notice: 'Back at nine.', limits, ...singapore,
          });
        },
      );
    }));
  });

  test('is full when the count of workspaces is reached', async () => {
    await workspace('full');
    await withSettings({ max_workspaces: 1 }, async () => {
      assert.equal((await status()).full, true);
    });
  });

  test('is full when the measured size passes the soft limit', async () => {
    await withSettings({ db_bytes: 351 * 1048576 }, async () => {
      assert.equal((await status()).full, true);
    });
    await withSettings({ db_bytes: 349 * 1048576 }, async () => {
      assert.equal((await status()).full, false);
    });
  });

  test('is full when what the workspaces have used and reserved, times the disk factor, plus the base, passes the soft limit', async () => {
    const A = await workspace('committed');
    const others = (await sql(
      `select coalesce(sum(used_bytes + reserved_bytes), 0) as n from app.workspace_usage where workspace_id <> $1`,
      [A.id],
    ))[0].n;
    // (350 - 30) MB of disk at 1.3 is 246.15 MB counted.
    const edge = Math.floor(((350 - 30) * 1048576) / 1.3) - others;
    await sql('update app.workspace_usage set reserved_bytes = $2 where workspace_id = $1', [A.id, edge - 100000]);
    assert.equal((await status()).full, false);
    await sql('update app.workspace_usage set reserved_bytes = $2 where workspace_id = $1', [A.id, edge + 100000]);
    assert.equal((await status()).full, true);
    await sql('update app.workspace_usage set reserved_bytes = 0 where workspace_id = $1', [A.id]);
  });

  test('says nothing of any workspace', async () => {
    const A = await workspace('quiet');
    const text = JSON.stringify(await status());
    assert.ok(!text.includes(A.id) && !text.includes(A.name));
  });
});

describe('session', () => {
  test('lists the workspaces the account is a member of, by name, with its role in each', async () => {
    const A = await workspace('zebra');
    const person = await member(A, 'MANAGER');
    const B = await workspace('aardvark');
    const row = await invite(B, 'HR_ADMIN', { email: person.email });
    await ok(person, 'accept_invitation', { invitation_id: row.id });
    const session = await ok(person, 'session');
    assert.deepEqual(session.memberships, [
      { id: B.id, name: B.name, slug: B.slug, role: 'HR_ADMIN', suspended: false, needsAgreement: false, notice: null },
      { id: A.id, name: A.name, slug: A.slug, role: 'MANAGER', suspended: false, needsAgreement: false, notice: null },
    ]);
    assert.deepEqual(Object.keys(session).sort(), [
      'canCreateWorkspace', 'cannotCreateReason', 'declinedCount', 'displayName',
      'email', 'emailVerified', 'invitations', 'memberships',
    ]);
  });

  test('carries no logo, no policy and nothing of a workspace but its name and its address', async () => {
    const A = await workspace('plain');
    const person = await member(A);
    const text = JSON.stringify(await ok(person, 'session'));
    assert.ok(!/logo|base64|policy|png/i.test(text), text);
  });

  test('a deactivated person is not offered the workspace; a suspended workspace is marked', async () => {
    const A = await workspace('offered');
    const person = await member(A);
    await ok(A.owner, 'deactivate_person', { ws: A.id, person_id: person.personId });
    assert.deepEqual((await ok(person, 'session')).memberships, []);
    await ok(A.owner, 'reactivate_person', { ws: A.id, person_id: person.personId });
    await sql(`select app.suspend_workspace($1, 'test')`, [A.id]);
    assert.equal((await ok(person, 'session')).memberships[0].suspended, true);
    await sql(`select app.resume_workspace($1)`, [A.id]);
  });

  test('says whether a workspace may be created, and why not', async () => {
    const persona = await account();
    const reason = async () => {
      const session = await ok(persona, 'session');
      assert.equal(session.canCreateWorkspace, session.cannotCreateReason === null);
      return session.cannotCreateReason;
    };
    assert.equal(await reason(), null);
    await withSettings({ preview: true }, async () => assert.equal(await reason(), null));
    await withSettings({ listed_only: true }, async () => {
      assert.equal(await reason(), 'LISTED_ONLY');
      await sql(`select app.allow_preview_address($1)`, [persona.email.toUpperCase()]);
      assert.equal(await reason(), null);
    });
    await withSettings({ read_only: true }, async () => assert.equal(await reason(), 'SERVICE_UNAVAILABLE'));
    await withSettings({ workspace_creation_open: false }, async () => assert.equal(await reason(), 'SERVICE_UNAVAILABLE'));
    await withSettings({ max_workspaces: 0 }, async () => assert.equal(await reason(), 'PLATFORM_FULL'));
    await withPlan({ max_workspaces_owned: 0 }, async () => assert.equal(await reason(), 'QUOTA_EXCEEDED'));
    await withPlan({ max_memberships: 0 }, async () => assert.equal(await reason(), 'QUOTA_EXCEEDED'));
  });
});
