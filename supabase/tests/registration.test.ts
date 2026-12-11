// Registration: anyone whose address Google has verified registers an
// organisation, names it and chooses its address, within the ceilings the
// platform states.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { loosen, one, pool, pristine, sql, withPlan, withSettings } from './helpers/db.ts';
import { assertCounted, ok, refused } from './helpers/expect.ts';
import { account } from './helpers/personas.ts';
import { call } from './helpers/rest.ts';
import { declaration, invite, openCall, slug, suite, untilBlocked, workspace } from './helpers/world.ts';
import { tenantRules } from './helpers/contract.ts';

suite();

const workspaces = async () => (await one('select count(*) as n from app.workspaces')).n;

describe('a stranger registers an organisation', () => {
  test('with the preview banner on and no list: a verified address is all it takes', async () => {
    await withSettings({ preview: true, listed_only: false }, async () => {
      const founder = await account({ label: 'founder' });
      assert.deepEqual((await ok(founder, 'session')).memberships, []);
      assert.equal((await ok(founder, 'session')).canCreateWorkspace, true);
      const address = slug('first-registered');
      const made = await ok(founder, 'create_workspace', { name: 'First Registered', slug: address });
      assert.deepEqual(made, { id: made.id, name: 'First Registered', slug: address, role: 'SUPER_ADMIN' });

      const row = await one('select name, slug, created_by_sub, plan_code from app.workspaces where id = $1', [made.id]);
      assert.deepEqual(row, { name: 'First Registered', slug: address, created_by_sub: founder.sub, plan_code: 'free' });
      const me = await ok(founder, 'me', { ws: made.id });
      assert.equal(me.role, 'SUPER_ADMIN');
      assert.equal((await ok(founder, 'site_settings', { ws: made.id })).companyName, 'First Registered');
      await assertCounted(made.id);
    });
  });

  test('the platform\'s own record of it keeps neither the name nor the address', async () => {
    const founder = await account();
    const address = slug('unrecorded');
    const made = await ok(founder, 'create_workspace', { name: 'Unrecorded Name', slug: address });
    const row = await one(
      `select * from app.audit_logs where workspace_id is null and action = 'WORKSPACE_CREATED' and entity_id = $1`, [made.id],
    );
    const text = JSON.stringify(row);
    assert.ok(!text.includes(address) && !text.includes('Unrecorded Name') && !text.includes(founder.sub));
  });

  test('two accounts register two organisations and neither sees the other', async () => {
    const A = await workspace('one-of-two');
    const B = await workspace('two-of-two');
    assert.deepEqual((await ok(A.owner, 'session')).memberships.map((each: any) => each.slug), [A.slug]);
    assert.deepEqual((await ok(B.owner, 'session')).memberships.map((each: any) => each.slug), [B.slug]);
    await refused(A.owner, 'me', { ws: B.id }, 'NOT_FOUND');
    await refused(B.owner, 'site_settings', { ws: A.id }, 'NOT_FOUND');
  });
});

describe('the refusals of registration, in their order', () => {
  test('each stands in front of the next', async () => {
    const who = await account({ label: 'peeled' });
    const taken = await workspace('peel-taken');
    const want = slug('peeled');
    const before_ = await workspaces();
    const attempt = (name: unknown, address: unknown, code: string) =>
      refused(who, 'create_workspace', { name, slug: address }, code);
    const reason = async () => (await ok(who, 'session')).cannotCreateReason;
    try {
      // Everything is wrong at once.
      await sql(`update app.platform_settings set read_only = true, workspace_creation_open = false,
                 listed_only = true, max_workspaces = 0`);
      await sql(`update app.plans set max_workspaces_owned = 0, max_workspaces_created_30d = 0,
                 max_memberships = 0 where code = 'free'`);

      assert.equal((await attempt('', 'Bad Shape', 'VALIDATION_FAILED')).fields[0].path, 'name');
      assert.deepEqual(await attempt('Peeled', 'Bad Shape', 'SLUG_NOT_ALLOWED'), { reason: 'SHAPE' });
      const unverified = await account({ verified: false });
      await refused(unverified, 'create_workspace', { name: 'Peeled', slug: 'www' }, 'EMAIL_NOT_VERIFIED');

      assert.deepEqual(await attempt('Peeled', 'www', 'SERVICE_UNAVAILABLE'), { reason: 'READ_ONLY' });
      assert.equal(await reason(), 'SERVICE_UNAVAILABLE');
      await sql('update app.platform_settings set read_only = false');

      assert.deepEqual(await attempt('Peeled', 'www', 'SERVICE_UNAVAILABLE'), { reason: 'CREATION_CLOSED' });
      await sql('update app.platform_settings set workspace_creation_open = true');

      assert.equal(await attempt('Peeled', 'www', 'LISTED_ONLY'), null);
      assert.equal(await reason(), 'LISTED_ONLY');
      await sql('select app.allow_preview_address($1)', [who.email]);

      assert.deepEqual(await attempt('Peeled', 'www', 'QUOTA_EXCEEDED'), { limit: 'workspacesOwned', held: 0, most: 0 });
      assert.equal(await reason(), 'QUOTA_EXCEEDED');
      await sql(`update app.plans set max_workspaces_owned = 2 where code = 'free'`);

      assert.deepEqual(await attempt('Peeled', 'www', 'QUOTA_EXCEEDED'), { limit: 'workspacesCreated30Days', held: 0, most: 0 });
      await sql(`update app.plans set max_workspaces_created_30d = 3 where code = 'free'`);

      assert.deepEqual(await attempt('Peeled', 'www', 'QUOTA_EXCEEDED'), { limit: 'memberships', held: 0, most: 0 });
      await sql(`update app.plans set max_memberships = 10 where code = 'free'`);

      assert.equal(await attempt('Peeled', 'www', 'PLATFORM_FULL'), null);
      assert.equal(await reason(), 'PLATFORM_FULL');
      await sql('update app.platform_settings set max_workspaces = 1000000');

      // Last of all, whether the address itself can be had.
      assert.equal(await reason(), null);
      assert.deepEqual(await attempt('Peeled', 'www', 'SLUG_NOT_ALLOWED'), { reason: 'RESERVED' });
      assert.equal(await attempt('Peeled', taken.slug, 'SLUG_TAKEN'), null);
      assert.equal(await workspaces(), before_, 'eleven refusals created nothing');

      assert.equal((await ok(who, 'create_workspace', { name: 'Peeled', slug: want })).slug, want);
    } finally {
      await sql(`update app.plans set max_memberships = 10 where code = 'free'`);
      await loosen();
    }
  });

  test('the listed-addresses rule is its own switch: LISTED_ONLY, never PREVIEW_ONLY', async () => {
    const listed = await account();
    const other = await account();
    const host = await workspace('listed-host');
    await withSettings({ listed_only: true, preview: false }, async () => {
      await refused(other, 'create_workspace', { name: 'Not Listed', slug: slug() }, 'LISTED_ONLY');
      assert.equal((await ok(other, 'session')).cannotCreateReason, 'LISTED_ONLY');
      await sql('select app.allow_preview_address($1)', [listed.email]);
      await ok(listed, 'create_workspace', { name: 'Listed', slug: slug() });
      // Whoever is added to an organisation joins as normal.
      const guest = await invite(host);
      await ok(await account({ email: guest.email }), 'accept_invitation', { invitation_id: guest.id });
    });
    assert.equal((await one(`select status from app.error_status where code = 'LISTED_ONLY'`)).status, 403);
    assert.equal((await one('select listed_only from harness.pristine_settings')).listed_only, true, 'on as the migrations leave it: opening is the operator\'s act');
  });

  test('an account holds 2 organisations as the plan stands, and the third is refused', async () => {
    const { plan } = await pristine();
    assert.equal(plan.max_workspaces_owned, 2);
    const who = await account();
    await withPlan({ max_workspaces_owned: plan.max_workspaces_owned }, async () => {
      await ok(who, 'create_workspace', { name: 'First', slug: slug() });
      await ok(who, 'create_workspace', { name: 'Second', slug: slug() });
      const details = await refused(who, 'create_workspace', { name: 'Third', slug: slug() }, 'QUOTA_EXCEEDED');
      assert.deepEqual(details, { limit: 'workspacesOwned', held: 2, most: 2 });
    });
  });
});

describe('the address travels with the membership', () => {
  test('session carries the slug of every organisation, and an invitation carries the slug of its own', async () => {
    const A = await workspace('carried');
    const B = await workspace('carried-too');
    const pending = await invite(B, 'MANAGER', { email: A.owner.email });
    const session = await ok(A.owner, 'session');
    assert.deepEqual(session.memberships, [
      { id: A.id, name: A.name, slug: A.slug, role: 'SUPER_ADMIN', suspended: false, needsAgreement: false, notice: null },
    ]);
    assert.deepEqual(Object.keys(session.invitations[0]).sort(), [
      'addedAt', 'declined', 'id', 'invitedByEmail', 'role', 'workspaceName', 'workspaceSlug',
    ]);
    assert.equal(session.invitations[0].workspaceSlug, B.slug);
    assert.equal((await ok(A.owner, 'invitations', { include_declined: true })).items[0].workspaceSlug, B.slug);

    const joined = await ok(A.owner, 'accept_invitation', { invitation_id: pending.id });
    assert.deepEqual(joined, { id: B.id, name: B.name, slug: B.slug, role: 'MANAGER' });
    const slugs = (await ok(A.owner, 'session')).memberships.map((each: any) => each.slug).sort();
    assert.deepEqual(slugs, [A.slug, B.slug].sort());
  });

  test('an invitation shows its address to the invited address and to no other', async () => {
    const A = await workspace('invites');
    const pending = await invite(A);
    const other = await account();
    assert.deepEqual((await ok(other, 'session')).invitations, []);
    assert.ok(!JSON.stringify(await ok(other, 'session')).includes(A.slug));
    const invited = await account({ email: pending.email });
    assert.equal((await ok(invited, 'session')).invitations[0].workspaceSlug, A.slug);
  });
});

describe('platform_status states the ceilings', () => {
  test('limits is the free plan as the migrations wrote it', async () => {
    const { plan } = await pristine();
    const { settings } = await pristine();
    const { FREE_SERVICE_LIMITS } = await tenantRules();
    await withPlan({
      max_workspaces_owned: plan.max_workspaces_owned, max_workspaces_created_30d: plan.max_workspaces_created_30d,
    }, () => withSettings({
      max_workspaces: settings.max_workspaces, max_workspaces_per_day: settings.max_workspaces_per_day,
    }, async () => {
      const status = (await call(null, 'platform_status', {}, { method: 'GET' })).body;
      assert.deepEqual(status.limits, {
        people: plan.max_people,
        orgUnits: plan.max_org_units,
        surveys: plan.max_surveys,
        cycles: plan.max_cycles,
        openCycles: plan.max_open_cycles,
        ratees: plan.max_ratees,
        assignments: plan.max_assignments,
        megabytes: plan.budget_bytes / 1000000,
        organisationsPerAccount: plan.max_workspaces_owned,
        registrationsPer30Days: plan.max_workspaces_created_30d,
        organisationsInAll: settings.max_workspaces,
        registrationsPerDay: settings.max_workspaces_per_day,
        serviceMegabytes: settings.db_soft_limit_mb,
      });
      assert.deepEqual(status.limits, {
        people: 50, orgUnits: 60, surveys: 6, cycles: 8, openCycles: 2, ratees: 40,
        assignments: 400, megabytes: 8, organisationsPerAccount: 2,
        registrationsPer30Days: 3, organisationsInAll: 80, registrationsPerDay: 10, serviceMegabytes: 350,
      });
      // What the front door says before the platform may be asked is the same, figure for figure.
      assert.deepEqual(status.limits, FREE_SERVICE_LIMITS);
      assert.equal(status.listedOnly, false);
    }));
  });

  test('it follows the plan, and still says nothing of any organisation', async () => {
    const A = await workspace('unspoken');
    await withPlan({ max_people: 75 }, async () => {
      const status = (await call(null, 'platform_status', {}, { method: 'GET' })).body;
      assert.equal(status.limits.people, 75);
      const text = JSON.stringify(status);
      assert.ok(!text.includes(A.slug) && !text.includes(A.id) && !text.includes(A.name));
    });
  });
});

describe('two registrations of one address at the same moment', () => {
  test('one succeeds and the other is told SLUG_TAKEN', async () => {
    const first = await account({ label: 'racer-one' });
    const second = await account({ label: 'racer-two' });
    const want = slug('contested');
    const winning = await openCall(first, 'create_workspace', ['Racer One', want, declaration()]);
    const won = await winning.answer;
    assert.equal(won.slug, want);
    // The second waits for the first to end, then reads what it left.
    const losing = await openCall(second, 'create_workspace', ['Racer Two', want, declaration()]);
    await untilBlocked('create_workspace');
    await winning.commit();
    const lost = await losing.answer;
    await losing.commit();
    assert.equal(lost.code, 'SLUG_TAKEN');
    const rows = await sql('select name from app.workspaces where slug = $1', [want]);
    assert.deepEqual(rows, [{ name: 'Racer One' }]);
    assert.deepEqual((await ok(second, 'session')).memberships, []);
  });

  test('and if the first is undone, the second has it', async () => {
    const first = await account();
    const second = await account();
    const want = slug('abandoned');
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query('select 1 from app.platform_settings where id for update');
      const waiting = await openCall(second, 'create_workspace', ['Second In Line', want, declaration()]);
      await untilBlocked('create_workspace');
      await client.query('rollback');
      assert.equal((await waiting.answer).slug, want);
      await waiting.commit();
    } finally {
      client.release();
    }
    await refused(first, 'create_workspace', { name: 'Too Late', slug: want }, 'SLUG_TAKEN');
  });
});
