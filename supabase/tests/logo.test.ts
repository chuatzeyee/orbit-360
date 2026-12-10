// The logo of a workspace: a small PNG, checked from its bytes.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, withPlan, withSettings } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused } from './helpers/expect.ts';
import { png, suite, world, workspace, type World } from './helpers/world.ts';

suite();

let w: World;
before(async () => {
  w = await world();
});

const used = async (ws: string) =>
  (await one('select used_bytes from app.workspace_usage where workspace_id = $1', [ws])).used_bytes;

describe('save_workspace_logo and workspace_logo', () => {
  test('stores the picture, numbers it, charges its bytes and gives it to every person', async () => {
    const A = await workspace('logo');
    await refused(A.owner, 'workspace_logo', { ws: A.id }, 'NOT_FOUND');
    const before_ = await used(A.id);
    const picture = png(128, 64, 1000);
    assert.deepEqual(await ok(A.owner, 'save_workspace_logo', { ws: A.id, png_base64: picture }), { logoVersion: 1 });
    const audit = await lastAudit(A.id);
    assert.equal(audit.action, 'SITE_SETTINGS_CHANGED');
    assert.deepEqual(audit.facts, { changed: 'logo', bytes: 1000 });
    assert.equal(await used(A.id) - before_, 1000 + 350 + '{"bytes": 1000, "changed": "logo"}'.length);

    const logo = await ok(A.owner, 'workspace_logo', { ws: A.id });
    assert.deepEqual(logo, { mediaType: 'image/png', base64: picture, version: 1 });
    // The version asked for is only what the tab believes; the answer is the stored one.
    assert.equal((await ok(A.owner, 'workspace_logo', { ws: A.id, version: 7 })).version, 1);
    const site = await ok(A.owner, 'site_settings', { ws: A.id });
    assert.equal(site.logo, null);
    assert.equal(site.logoVersion, 1);
    assert.equal(site.editCounter, 0, 'the logo does not make an open settings form stale');
    await assertCounted(A.id);
  });

  test('a replacement is charged the difference and takes the next number, also after a removal', async () => {
    const A = await workspace('replace');
    await ok(A.owner, 'save_workspace_logo', { ws: A.id, png_base64: png(64, 64, 5000) });
    const large = await used(A.id);
    assert.deepEqual(await ok(A.owner, 'save_workspace_logo', { ws: A.id, png_base64: png(64, 64, 600) }), { logoVersion: 2 });
    const audit = await lastAudit(A.id);
    assert.equal(await used(A.id) - large, 600 - 5000 + 350 + JSON.stringify(audit.facts).length + 3);
    await assertCounted(A.id);

    const before_ = await used(A.id);
    assert.deepEqual(await ok(A.owner, 'remove_workspace_logo', { ws: A.id }), { logoVersion: 0 });
    assert.deepEqual((await lastAudit(A.id)).facts, { changed: 'logo', removed: true });
    assert.equal(await used(A.id) - before_, -600 + 350 + '{"changed": "logo", "removed": true}'.length);
    await refused(A.owner, 'workspace_logo', { ws: A.id }, 'NOT_FOUND');
    assert.equal((await ok(A.owner, 'site_settings', { ws: A.id })).logoVersion, 0);
    // Removing nothing is no error and writes nothing.
    const quiet = await used(A.id);
    await ok(A.owner, 'remove_workspace_logo', { ws: A.id });
    assert.equal(await used(A.id), quiet);
    assert.deepEqual(await ok(A.owner, 'save_workspace_logo', { ws: A.id, png_base64: png() }), { logoVersion: 3 });
    await assertCounted(A.id);
  });

  test('the limits: 30,000 bytes, 512 pixels a side, a PNG and nothing else', async () => {
    const A = await workspace('limits');
    const base64 = (hex: string, pad = 40) => Buffer.concat([Buffer.from(hex, 'hex'), Buffer.alloc(pad)]).toString('base64');
    const bad: [unknown, string][] = [
      [png(64, 64, 30001), 'TOO_LARGE'],
      ['A'.repeat(40004), 'TOO_LARGE'],
      [png(513, 64), 'TOO_LARGE'],
      [png(64, 513), 'TOO_LARGE'],
      [png(4000000000, 1), 'TOO_LARGE'],
      [png(0, 64), 'UNREADABLE'],
      [png(64, 0), 'UNREADABLE'],
      ['', 'UNREADABLE'],
      ['not base64!', 'UNREADABLE'],
      ['AAA', 'UNREADABLE'],
      [`${png()}\n`, 'UNREADABLE'],
      [`data:image/png;base64,${png()}`, 'UNREADABLE'],
      [base64('ffd8ffe000104a464946'), 'KIND'], // a JPEG
      [base64('474946383961'), 'KIND'], // a GIF
      [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64'), 'KIND'],
      [base64('89504e47', 0), 'KIND'],
      [base64('89504e470d0a1a0a', 0), 'UNREADABLE'], // the signature and nothing after
      [base64('89504e470d0a1a0a0000000d49444154'), 'UNREADABLE'], // no header chunk first
    ];
    for (const [picture, reason] of bad) {
      const details = await refused(A.owner, 'save_workspace_logo', { ws: A.id, png_base64: picture }, 'SITE_LOGO_NOT_ACCEPTED');
      assert.deepEqual(details, { reason }, String(picture).slice(0, 40));
    }
    const none = await refused(A.owner, 'save_workspace_logo', { ws: A.id, png_base64: null }, 'SITE_LOGO_NOT_ACCEPTED');
    assert.deepEqual(none, { reason: 'TOO_LARGE' });
    await refused(A.owner, 'workspace_logo', { ws: A.id }, 'NOT_FOUND');
    // The bounds themselves are accepted.
    await ok(A.owner, 'save_workspace_logo', { ws: A.id, png_base64: png(512, 512, 30000) });
    assert.equal((await ok(A.owner, 'workspace_logo', { ws: A.id })).base64.length, 40000);
    await assertCounted(A.id);
  });

  test('saving and removing are for super administrators; fetching for every person; neither for another workspace', async () => {
    await ok(w.superA, 'save_workspace_logo', { ws: w.A.id, png_base64: png() });
    for (const who of [w.hrA, w.managerA, w.staffA]) {
      await refused(who, 'save_workspace_logo', { ws: w.A.id, png_base64: png() }, 'FORBIDDEN');
      await refused(who, 'remove_workspace_logo', { ws: w.A.id }, 'FORBIDDEN');
      assert.equal((await ok(who, 'workspace_logo', { ws: w.A.id })).version, 1);
    }
    for (const who of [w.superB, w.stranger, w.invited]) {
      await refused(who, 'save_workspace_logo', { ws: w.A.id, png_base64: png() }, 'NOT_FOUND');
      await refused(who, 'remove_workspace_logo', { ws: w.A.id }, 'NOT_FOUND');
      await refused(who, 'workspace_logo', { ws: w.A.id }, 'NOT_FOUND');
    }
    assert.equal((await ok(w.superA, 'workspace_logo', { ws: w.A.id })).version, 1);
  });

  test('stops at the budget and in read-only mode, where removing is refused too', async () => {
    const A = await workspace('budget');
    await withPlan({ budget_bytes: 5000 }, async () => {
      const details = await refused(A.owner, 'save_workspace_logo', { ws: A.id, png_base64: png(64, 64, 20000) }, 'QUOTA_EXCEEDED');
      assert.equal(details.limit, 'workspaceBytes');
    });
    await ok(A.owner, 'save_workspace_logo', { ws: A.id, png_base64: png() });
    await withSettings({ read_only: true }, async () => {
      await refused(A.owner, 'save_workspace_logo', { ws: A.id, png_base64: png() }, 'SERVICE_UNAVAILABLE');
      await refused(A.owner, 'remove_workspace_logo', { ws: A.id }, 'SERVICE_UNAVAILABLE');
      await ok(A.owner, 'workspace_logo', { ws: A.id });
    });
    await assertCounted(A.id);
  });
});
