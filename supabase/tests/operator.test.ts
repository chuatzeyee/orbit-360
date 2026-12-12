// What only the operator can do, from the SQL editor.
import { beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { failure, loosen, one, pool, sql } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused, stopped } from './helpers/expect.ts';
import { account } from './helpers/personas.ts';
import { call } from './helpers/rest.ts';
import { invite, member, placed, suite, workspace, slug, type Workspace } from './helpers/world.ts';

suite();
// Each test here moves a switch of the platform; every test starts from the
// loosened settings, as every other file does.
beforeEach(async () => {
  await loosen();
});

const platformRow = (action: string) =>
  one(
    `select entity_type, entity_id, facts, workspace_id from app.audit_logs
     where workspace_id is null and action = $1 order by at desc limit 1`,
    [action],
  );
const status = async () => (await call(null, 'platform_status', {}, { method: 'GET' })).body;

describe('suspending a workspace', () => {
  test('shuts it for its people, hides its invitations, and is undone by resuming', async () => {
    const A = await workspace('suspended');
    const B = await workspace('untouched');
    const staff = await member(A);
    const pending = await invite(A);
    const invited = await account({ email: pending.email });
    assert.equal((await ok(invited, 'invitations')).items.length, 1);

    await sql(`select app.suspend_workspace($1, $2)`, [A.id, '  Reported for abuse ']);
    for (const who of [A.owner, staff]) {
      await refused(who, 'me', { ws: A.id }, 'WORKSPACE_SUSPENDED');
      await refused(who, 'site_settings', { ws: A.id }, 'WORKSPACE_SUSPENDED');
    }
    await refused(A.owner, 'create_person', { ws: A.id, body: '{}' }, 'WORKSPACE_SUSPENDED');
    await refused(A.owner, 'delete_workspace', { ws: A.id, confirm_name: A.name }, 'WORKSPACE_SUSPENDED');
    assert.deepEqual((await ok(invited, 'invitations')).items, []);
    await refused(invited, 'accept_invitation', { invitation_id: pending.id }, 'NOT_FOUND');
    await refused(B.owner, 'me', { ws: A.id }, 'NOT_FOUND');
    await ok(B.owner, 'me', { ws: B.id });

    const stored = await one('select suspended_reason from app.workspaces where id = $1', [A.id]);
    assert.equal(stored.suspended_reason, 'Reported for abuse');
    const row = await platformRow('WORKSPACE_SUSPENDED');
    assert.equal(row.entity_id, A.id);
    assert.deepEqual(row.facts, { reason: 'Reported for abuse' });
    assert.deepEqual((await lastAudit(A.id)).facts, { suspended: true });
    assert.ok(!JSON.stringify(await lastAudit(A.id)).includes('abuse'), 'the reason is the operator\'s, not the workspace\'s');

    await sql(`select app.resume_workspace($1)`, [A.id]);
    await ok(staff, 'me', { ws: A.id });
    assert.equal((await ok(invited, 'invitations')).items.length, 1);
    assert.deepEqual((await lastAudit(A.id)).facts, { suspended: false });
    assert.equal((await platformRow('WORKSPACE_RESUMED')).entity_id, A.id);
    await assertCounted(A.id);
  });

  test('needs a reason and a workspace in the right state', async () => {
    const A = await workspace('reasons');
    for (const reason of [null, '', '   ', 'x'.repeat(301)]) {
      assert.match((await failure(`select app.suspend_workspace($1, $2)`, [A.id, reason]))!.message, /reason/);
    }
    assert.match((await failure(`select app.resume_workspace($1)`, [A.id]))!.message, /not suspended/);
    assert.match(
      (await failure(`select app.suspend_workspace(gen_random_uuid(), 'gone')`))!.message, /No such workspace/,
    );
    await sql(`select app.suspend_workspace($1, 'once')`, [A.id]);
    assert.match((await failure(`select app.suspend_workspace($1, 'twice')`, [A.id]))!.message, /suspended already/);
    await ok(A.owner, 'session');
  });
});

describe('the switches of the platform', () => {
  test('read-only: every write is refused, reads go on', async () => {
    const A = await workspace('switches');
    await sql('select app.set_read_only(true)');
    assert.equal((await status()).readOnly, true);
    await refused(A.owner, 'create_person', { ws: A.id, body: '{}' }, 'SERVICE_UNAVAILABLE');
    await ok(A.owner, 'people', { ws: A.id, filter: '{}' });
    assert.deepEqual((await platformRow('PLATFORM_READ_ONLY_SET')).facts, { readOnly: true });
    await sql('select app.set_read_only(false)');
    assert.equal((await status()).readOnly, false);
    await invite(A);
  });

  test('preview is the banner alone; listed only, and the list of addresses that may register', async () => {
    const listed = await account({ label: 'listed' });
    const other = await account({ label: 'other' });
    const early = await account({ label: 'early' });
    await sql('select app.set_preview(true)');
    assert.equal((await status()).preview, true);
    assert.equal((await status()).listedOnly, false);
    assert.deepEqual((await platformRow('PLATFORM_PREVIEW_SET')).facts, { preview: true });
    await ok(early, 'create_workspace', { name: 'In Preview', slug: slug() });
    await sql('select app.set_listed_only(true)');
    assert.equal((await status()).listedOnly, true);
    assert.deepEqual((await platformRow('PLATFORM_LISTED_ONLY_SET')).facts, { listedOnly: true });
    await refused(listed, 'create_workspace', { name: 'Too Early', slug: slug() }, 'LISTED_ONLY');
    await sql('select app.allow_preview_address($1)', [`  ${listed.email.toUpperCase()} `]);
    await sql('select app.allow_preview_address($1)', [listed.email]);
    await ok(listed, 'create_workspace', { name: 'In Time', slug: slug() });
    await refused(other, 'create_workspace', { name: 'Not Listed', slug: slug() }, 'LISTED_ONLY');
    const row = await platformRow('PLATFORM_PREVIEW_ADDRESS_ALLOWED');
    assert.match(row.facts.addressHash, /^[0-9a-f]{64}$/);
    assert.ok(!JSON.stringify(row.facts).includes(listed.email));
    for (const bad of [null, '', 'no at sign', 'two@@signs', `${'x'.repeat(250)}@orbit.test`]) {
      assert.match((await failure('select app.allow_preview_address($1)', [bad]))!.message, /e-mail address/);
    }
    await sql('select app.set_preview(false)');
    await refused(other, 'create_workspace', { name: 'Still Not Listed', slug: slug() }, 'LISTED_ONLY');
    await sql('select app.set_listed_only(null)');
    assert.deepEqual((await platformRow('PLATFORM_LISTED_ONLY_SET')).facts, { listedOnly: false });
    await ok(other, 'create_workspace', { name: 'Open Now', slug: slug() });
  });

  test('creation closed for everyone, and a notice on every page', async () => {
    const someone = await account();
    await sql('select app.set_workspace_creation(false)');
    assert.equal((await status()).open, false);
    await refused(someone, 'create_workspace', { name: 'Closed', slug: slug() }, 'SERVICE_UNAVAILABLE');
    assert.deepEqual((await platformRow('PLATFORM_CREATION_SET')).facts, { open: false });
    await sql('select app.set_workspace_creation(true)');
    await ok(someone, 'create_workspace', { name: 'Open', slug: slug() });

    await sql('select app.set_notice($1)', ['  Back at nine.  ']);
    assert.equal((await status()).notice, 'Back at nine.');
    assert.deepEqual((await platformRow('PLATFORM_NOTICE_SET')).facts, { set: true });
    assert.match((await failure('select app.set_notice($1)', ['x'.repeat(301)]))!.message, /300/);
    await sql('select app.set_notice($1)', ['   ']);
    assert.equal((await status()).notice, null);
    assert.deepEqual((await platformRow('PLATFORM_NOTICE_SET')).facts, { set: false });
  });
});

describe('blocking a Google account', () => {
  test('shuts every account of that subject out, also one made later, until unblocked', async () => {
    const A = await workspace('blocked');
    const staff = await member(A);
    await sql('select app.block_subject($1, $2)', [staff.sub, 'spam']);
    await refused(staff, 'session', {}, 'ACCOUNT_BLOCKED');
    await refused(staff, 'me', { ws: A.id }, 'ACCOUNT_BLOCKED');
    // The account is removed (the dashboard, or Google's own controls) and the
    // same Google account signs up afresh: the block is on the subject.
    await sql('delete from auth.users where id = $1', [staff.userId]);
    const again = await account({ sub: staff.sub, label: 'again' });
    await refused(again, 'session', {}, 'ACCOUNT_BLOCKED');
    await refused(again, 'create_workspace', { name: 'Back Again', slug: slug() }, 'ACCOUNT_BLOCKED');
    await ok(A.owner, 'session');
    const row = await platformRow('PLATFORM_SUBJECT_BLOCKED');
    assert.match(row.facts.subHash, /^[0-9a-f]{64}$/);
    assert.ok(!JSON.stringify(row.facts).includes(staff.sub));
    // Blocking twice replaces the reason and is no error.
    await sql('select app.block_subject($1, $2)', [staff.sub, 'still spam']);
    assert.equal((await one('select reason from app.blocked_subjects where google_sub = $1', [staff.sub])).reason, 'still spam');

    await sql('select app.unblock_subject($1)', [staff.sub]);
    await ok(again, 'session');
    assert.match((await failure('select app.unblock_subject($1)', [staff.sub]))!.message, /not blocked/);
    assert.match((await failure('select app.block_subject($1, $2)', ['  ', 'x']))!.message, /subject/);
  });
});

describe('plans, usage and recounting', () => {
  test('a workspace moved to another plan has that plan\'s limits', async () => {
    const A = await workspace('planned');
    const B = await workspace('still-free');
    await sql(`insert into app.plans select (jsonb_populate_record(p, '{"code": "tiny", "max_org_units": 1}')).* from app.plans p where p.code = 'free'`);
    try {
      await sql(`select app.set_plan($1, 'tiny')`, [A.id]);
      assert.deepEqual((await platformRow('WORKSPACE_PLAN_SET')).facts, { plan: 'tiny' });
      const unit = async (ws: Workspace, name: string) =>
        JSON.stringify(await placed(ws, { level: 'DIVISION', parentId: null, name, code: name }));
      await ok(A.owner, 'save_org_unit', { ws: A.id, body: await unit(A, 'One') });
      await refused(A.owner, 'save_org_unit', { ws: A.id, body: await unit(A, 'Two') }, 'QUOTA_EXCEEDED');
      await ok(B.owner, 'save_org_unit', { ws: B.id, body: await unit(B, 'One') });
      await ok(B.owner, 'save_org_unit', { ws: B.id, body: await unit(B, 'Two') });
      assert.match((await failure(`select app.set_plan($1, 'gold')`, [A.id]))!.message, /No such plan/);
      assert.match((await failure(`select app.set_plan(gen_random_uuid(), 'tiny')`))!.message, /No such workspace/);
    } finally {
      await sql(`update app.workspaces set plan_code = 'free' where plan_code = 'tiny'`);
      await sql(`delete from app.plans where code = 'tiny'`);
    }
  });

  test('usage lists every workspace with its bytes, largest first, and measures the database', async () => {
    const A = await workspace('usage');
    await sql('update app.workspace_usage set reserved_bytes = 7000000 where workspace_id = $1', [A.id]);
    await sql(`update app.platform_settings set db_bytes = 0, db_bytes_at = null`);
    const rows = await sql('select * from app.usage()');
    assert.equal(rows[0].workspace_id, A.id);
    assert.equal(rows[0].name, A.name);
    assert.equal(rows[0].reserved_bytes, 7000000);
    assert.equal(rows[0].budget_bytes, 8000000);
    assert.equal(rows[0].suspended, false);
    assert.ok(rows[0].db_bytes > 1000000, 'the size was measured');
    assert.ok(Number(rows[0].committed_mb) > 30);
    assert.equal(rows.length, (await one('select count(*) as n from app.workspaces')).n);
    await sql('update app.workspace_usage set reserved_bytes = 0 where workspace_id = $1', [A.id]);
  });

  test('recount puts a counter that drifted back to what the tables hold', async () => {
    const A = await workspace('drift');
    const right = (await one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id])).used_bytes;
    await sql('update app.workspace_usage set used_bytes = 5 where workspace_id = $1', [A.id]);
    const counted = (await one('select app.recount($1) as n', [A.id])).n;
    assert.equal(counted, right);
    assert.deepEqual((await platformRow('WORKSPACE_RECOUNTED')).facts, { before: 5, after: right });
    await assertCounted(A.id);
    assert.equal((await failure('select app.recount(gen_random_uuid())'))?.code, 'ORBIT');
  });
});

describe('none of it is for a browser', () => {
  const OPERATOR = [
    `app.suspend_workspace(gen_random_uuid(), 'x')`, `app.resume_workspace(gen_random_uuid())`,
    `app.set_read_only(true)`, `app.set_preview(false)`, `app.allow_preview_address('a@orbit.test')`,
    `app.set_listed_only(true)`, `app.reserve_slug('mine', 'x')`, `app.set_slug(gen_random_uuid(), 'mine')`,
    `app.backfill_slugs()`, `app.slug_refusal('mine')`, `app.release_slug('mine')`, `app.slug_reserved('mine')`,
    `app.slug_skeleton('mine')`, `app.plain_name('mine')`, `app.registration_watch()`, `app.idle_workspaces()`,
    `app.drop_idle_workspaces()`,
    `app.set_workspace_creation(false)`, `app.set_notice('x')`, `app.set_plan(gen_random_uuid(), 'free')`,
    `app.block_subject('1', 'x')`, `app.unblock_subject('1')`, `app.usage()`, `app.recount(gen_random_uuid())`,
  ];

  test('no browser role can run an operator function in the database', async () => {
    for (const role of ['anon', 'authenticated']) {
      for (const statement of OPERATOR) {
        const client = await pool.connect();
        try {
          await client.query('begin');
          await client.query(`set local role ${role}`);
          await assert.rejects(client.query(`select ${statement}`), { code: '42501' }, `${role}: ${statement}`);
        } finally {
          await client.query('rollback');
          client.release();
        }
      }
    }
  });

  test('and the Data API offers none of them, to a super administrator or to anyone', async () => {
    const A = await workspace('door');
    for (const name of [
      'suspend_workspace', 'resume_workspace', 'set_read_only', 'set_preview', 'allow_preview_address',
      'set_workspace_creation', 'set_notice', 'set_plan', 'block_subject', 'unblock_subject', 'usage', 'recount',
      'set_listed_only', 'reserve_slug', 'set_slug', 'backfill_slugs', 'slug_refusal', 'release_slug',
      'slug_reserved', 'slug_skeleton', 'plain_name', 'registration_watch', 'idle_workspaces', 'drop_idle_workspaces',
      'set_operator_contact', 'set_geo', 'set_abroad_use', 'geo_watch', 'request_country', 'note_country',
      'retire_due', 'retention_watch', 'sweep_if_due', 'breach_contacts', 'notify_workspace', 'needs_agreement',
    ]) {
      await stopped(A.owner, name, {}, 404);
      const answer = await call(A.owner, name, {}, { headers: { 'content-profile': 'app' } });
      assert.ok([404, 406].includes(answer.status), `${name} through the app schema: ${answer.status}`);
    }
    const { limits, singaporeOnly, operatorContact, agreements, retentionChoices, retentionDefault, ...switches } = await status();
    assert.deepEqual(switches, { open: true, readOnly: false, preview: false, listedOnly: false, full: false, notice: null });
    assert.equal(singaporeOnly, true);
    assert.equal(limits.people, 50);
  });
});
