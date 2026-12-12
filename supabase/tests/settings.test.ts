// The site settings of a workspace: company name, copyright line, policies.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { withPlan, withSettings } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused, trail } from './helpers/expect.ts';
import { suite, world, workspace, type World, type Workspace } from './helpers/world.ts';

suite();

let w: World;
before(async () => {
  w = await world();
});

const EMPTY = { type: 'doc', content: [] };
const paragraph = (text: string, marks?: unknown[]) => ({
  type: 'paragraph',
  content: [marks ? { type: 'text', text, marks } : { type: 'text', text }],
});
const doc = (...content: unknown[]) => ({ type: 'doc', content });

const body = (ws: Workspace, change: Record<string, unknown> = {}) => ({
  companyName: ws.name,
  logo: null,
  copyrightLine: '',
  privacyPolicy: EMPTY,
  termsOfUse: EMPTY,
  ...change,
});
const save = (ws: Workspace, counter: number, change: Record<string, unknown> = {}) => ({
  ws: ws.id,
  body: JSON.stringify(body(ws, change)),
  edit_counter: counter,
});

describe('site_settings', () => {
  test('a new workspace starts with its name, two empty policies and no logo', async () => {
    const A = await workspace('fresh');
    const site = await ok(A.owner, 'site_settings', { ws: A.id });
    assert.deepEqual(Object.keys(site).sort(), [
      'companyName', 'copyrightLine', 'editCounter', 'logo', 'logoVersion',
      'privacyPolicy', 'structure', 'supportContact', 'termsOfUse', 'updatedAt',
    ]);
    assert.deepEqual(site.structure, { levels: [], nameLevelId: null, editCounter: 0 });
    assert.equal(site.companyName, A.name);
    assert.equal(site.logo, null);
    assert.equal(site.logoVersion, 0);
    assert.equal(site.editCounter, 0);
    assert.deepEqual(site.privacyPolicy, { content: EMPTY, updatedAt: null });
    assert.deepEqual(site.termsOfUse, { content: EMPTY, updatedAt: null });
  });

  test('is for every person of the workspace and for nobody else', async () => {
    for (const who of [w.superA, w.hrA, w.managerA, w.staffA]) {
      assert.equal((await ok(who, 'site_settings', { ws: w.A.id })).companyName, w.A.name);
    }
    for (const who of [w.superB, w.stranger, w.invited]) {
      await refused(who, 'site_settings', { ws: w.A.id }, 'NOT_FOUND');
    }
  });
});

describe('save_site_settings', () => {
  test('saves what changed, counts the edit, charges the growth and records it', async () => {
    const A = await workspace('saving');
    const policy = doc(
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'What we keep' }] },
      paragraph('As little as we can.', [{ type: 'bold' }, { type: 'link', attrs: { href: 'https://example.org/privacy' } }]),
      { type: 'bulletList', content: [{ type: 'listItem', content: [paragraph('Names'), paragraph('Answers')] }] },
      { type: 'orderedList', content: [{ type: 'listItem', content: [paragraph('Write to us', [{ type: 'link', attrs: { href: 'mailto:privacy@example.org' } }])] }] },
    );
    const saved = await ok(A.owner, 'save_site_settings', save(A, 0, {
      companyName: '  Northwind Trading ', copyrightLine: '2026 Northwind Trading', privacyPolicy: policy,
    }));
    assert.equal(saved.companyName, 'Northwind Trading');
    assert.equal(saved.copyrightLine, '2026 Northwind Trading');
    assert.deepEqual(saved.privacyPolicy.content, policy);
    assert.equal(saved.privacyPolicy.updatedAt, saved.updatedAt);
    assert.equal(saved.termsOfUse.updatedAt, null);
    assert.equal(saved.editCounter, 1);
    const audit = await lastAudit(A.id);
    assert.equal(audit.action, 'SITE_SETTINGS_CHANGED');
    assert.equal(audit.entity_type, 'SITE_SETTINGS');
    assert.deepEqual(audit.facts, { changed: 'companyName, copyrightLine, privacyPolicy' });
    assert.deepEqual(await ok(A.owner, 'site_settings', { ws: A.id }), saved);
    await assertCounted(A.id);

    // Shrinking gives the bytes back.
    const shrunk = await ok(A.owner, 'save_site_settings', save(A, 1, { companyName: 'Northwind Trading', copyrightLine: '2026 Northwind Trading' }));
    assert.deepEqual(shrunk.privacyPolicy.content, EMPTY);
    assert.ok(shrunk.privacyPolicy.updatedAt > saved.privacyPolicy.updatedAt);
    assert.equal(shrunk.editCounter, 2);
    await assertCounted(A.id);
  });

  test('a save that changes nothing writes nothing', async () => {
    const A = await workspace('same');
    const rows = (await trail(A.id)).length;
    const same = await ok(A.owner, 'save_site_settings', save(A, 0));
    assert.equal(same.editCounter, 0);
    assert.equal((await trail(A.id)).length, rows);
  });

  test('is refused when the copy it was made from is no longer the stored one', async () => {
    const A = await workspace('stale');
    await ok(A.owner, 'save_site_settings', save(A, 0, { copyrightLine: 'first' }));
    const details = await refused(A.owner, 'save_site_settings', save(A, 0, { copyrightLine: 'second' }), 'SITE_SETTINGS_STALE');
    assert.deepEqual(details, { editCounter: 1 });
    assert.equal((await ok(A.owner, 'site_settings', { ws: A.id })).copyrightLine, 'first');
    for (const counter of [-1, null]) {
      const bad = await refused(A.owner, 'save_site_settings', { ...save(A, 0), edit_counter: counter }, 'VALIDATION_FAILED');
      assert.equal(bad.fields[0].path, 'editCounter');
    }
  });

  test('is for super administrators of this workspace', async () => {
    for (const who of [w.hrA, w.managerA, w.staffA]) {
      await refused(who, 'save_site_settings', save(w.A, 0, { copyrightLine: 'mine' }), 'FORBIDDEN');
    }
    for (const who of [w.superB, w.stranger]) {
      await refused(who, 'save_site_settings', save(w.A, 0, { copyrightLine: 'mine' }), 'NOT_FOUND');
    }
    assert.equal((await ok(w.superA, 'site_settings', { ws: w.A.id })).copyrightLine, '');
  });

  test('refuses a body that breaks a rule, naming the field', async () => {
    const A = await workspace('fields');
    const bad: [Record<string, unknown>, string][] = [
      [{ companyName: '' }, 'companyName'], [{ companyName: 'x'.repeat(81) }, 'companyName'],
      [{ companyName: 'two\nlines' }, 'companyName'], [{ companyName: 7 }, 'companyName'],
      [{ copyrightLine: 'x'.repeat(201) }, 'copyrightLine'], [{ copyrightLine: null }, 'copyrightLine'],
      [{ logo: { mediaType: 'image/png', base64: 'AAAA' } }, 'logo'],
      [{ supportContact: 'me' }, 'supportContact'],
    ];
    for (const [change, path] of bad) {
      const details = await refused(A.owner, 'save_site_settings', save(A, 0, change), 'VALIDATION_FAILED');
      assert.equal(details.fields[0].path, path, JSON.stringify(change));
    }
    const { privacyPolicy: _, ...without } = body(A);
    const missing = await refused(
      A.owner, 'save_site_settings', { ws: A.id, body: JSON.stringify(without), edit_counter: 0 }, 'VALIDATION_FAILED',
    );
    assert.equal(missing.fields[0].path, 'privacyPolicy');
    await refused(A.owner, 'save_site_settings', { ws: A.id, body: '[]', edit_counter: 0 }, 'VALIDATION_FAILED');
  });

  test('refuses a policy whose shape, links or length break the bounds', async () => {
    const A = await workspace('policy');
    const link = (href: unknown) => doc(paragraph('here', [{ type: 'link', attrs: { href } }]));
    const bad: [unknown, string][] = [
      [{ type: 'doc' }, 'SHAPE'],
      [{ type: 'page', content: [] }, 'SHAPE'],
      [{ type: 'doc', content: [], extra: 1 }, 'SHAPE'],
      ['<p>hello</p>', 'SHAPE'],
      [doc({ type: 'image', attrs: { src: 'https://example.org/x.png' } }), 'SHAPE'],
      [doc({ type: 'paragraph', content: [{ type: 'text', text: 'x' }], attrs: { style: 'color:red' } }), 'SHAPE'],
      [doc({ type: 'heading', attrs: { level: 1 }, content: [] }), 'SHAPE'],
      [doc({ type: 'heading', content: [] }), 'SHAPE'],
      [doc({ type: 'bulletList', content: [] }), 'SHAPE'],
      [doc({ type: 'bulletList', content: [paragraph('not an item')] }), 'SHAPE'],
      [doc({ type: 'paragraph', content: [{ type: 'text', text: '' }] }), 'SHAPE'],
      [doc({ type: 'paragraph', content: [{ type: 'hardBreak' }] }), 'SHAPE'],
      [doc(paragraph('x', [{ type: 'underline' }])), 'SHAPE'],
      [doc(paragraph('x', [{ type: 'bold' }, { type: 'bold' }])), 'SHAPE'],
      [doc(paragraph('x', [{ type: 'link', attrs: { href: 'https://example.org', target: '_blank' } }])), 'SHAPE'],
      [link('javascript:alert(1)'), 'LINK'],
      [link('data:text/html,hello'), 'LINK'],
      [link('//example.org'), 'LINK'],
      [link('https://example.org/"onmouseover="x'), 'LINK'],
      [link('https://example.org/ a'), 'LINK'],
      [link(7), 'LINK'],
      [link(`https://example.org/${'a'.repeat(2000)}`), 'LINK'],
      [doc(...Array.from({ length: 401 }, () => paragraph('x'))), 'TOO_LONG'],
      [doc(paragraph('x'.repeat(40001))), 'TOO_LONG'],
      [doc({ type: 'paragraph', content: Array.from({ length: 4001 }, () => ({ type: 'text', text: 'x' })) }), 'TOO_LONG'],
    ];
    for (const [policy, reason] of bad) {
      for (const field of ['privacyPolicy', 'termsOfUse']) {
        const details = await refused(A.owner, 'save_site_settings', save(A, 0, { [field]: policy }), 'SITE_POLICY_NOT_ACCEPTED');
        assert.equal(details.policy, field);
        assert.equal(details.reason, reason, JSON.stringify(policy).slice(0, 120));
        assert.equal(typeof details.path, 'string');
      }
    }
    assert.equal((await ok(A.owner, 'site_settings', { ws: A.id })).editCounter, 0);
    // The bounds themselves are accepted.
    await ok(A.owner, 'save_site_settings', save(A, 0, {
      privacyPolicy: doc(...Array.from({ length: 400 }, () => paragraph('x'.repeat(90)))),
    }));
    await assertCounted(A.id);
  });

  test('stops at the plan\'s bytes for settings, at the budget, and in read-only mode', async () => {
    const A = await workspace('bounds');
    const big = doc(paragraph('x'.repeat(30000)));
    await withPlan({ settings_bytes: 20000 }, async () => {
      await refused(A.owner, 'save_site_settings', save(A, 0, { privacyPolicy: big }), 'PAYLOAD_TOO_LARGE');
    });
    await withPlan({ budget_bytes: 5000 }, async () => {
      const details = await refused(A.owner, 'save_site_settings', save(A, 0, { privacyPolicy: big }), 'QUOTA_EXCEEDED');
      assert.equal(details.limit, 'workspaceBytes');
    });
    await withSettings({ read_only: true }, async () => {
      await refused(A.owner, 'save_site_settings', save(A, 0, { copyrightLine: 'x' }), 'SERVICE_UNAVAILABLE');
      await ok(A.owner, 'site_settings', { ws: A.id });
    });
    assert.equal((await ok(A.owner, 'site_settings', { ws: A.id })).editCounter, 0);
    await assertCounted(A.id);
  });
});
