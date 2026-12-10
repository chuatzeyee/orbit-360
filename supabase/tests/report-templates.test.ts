// Report templates: the seeded standard one, a workspace's own, the
// definition as a versioned document, its structure and size.
import { execFileSync } from 'node:child_process';
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { failure, one, sql, withPlan } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused } from './helpers/expect.ts';
import { newId } from './helpers/tokens.ts';
import { suite, world, workspace, type World } from './helpers/world.ts';

suite();

let w: World;
let standard: any;
before(async () => {
  w = await world();
  standard = (await one(`select v.id, v.template_id, v.definition from app.report_template_versions v where v.workspace_id is null`));
});

const definition = (change: (d: any) => void = () => undefined) => {
  const d = structuredClone(standard.definition);
  change(d);
  return JSON.stringify(d);
};
const create = (ws: any, name: string, text = definition(), who = ws.owner) =>
  ok(who, 'create_report_template', { ws: ws.id, body: JSON.stringify({ name }), definition: text });

describe('the standard template', () => {
  test('is seeded from the engine, belongs to no workspace, and every workspace reads it', async () => {
    execFileSync('node', ['tools/db/emit-seed.mjs', '--check'], { cwd: new URL('../..', import.meta.url) });
    for (const [who, ws] of [[w.superA, w.A], [w.superB, w.B], [w.hrA, w.A]] as const) {
      const { items } = await ok(who, 'report_templates', { ws: ws.id });
      assert.deepEqual(items.map((item: any) => [item.name, item.isStandard, item.isReadOnly, item.versionCount]), [['Standard report', true, true, 1]]);
      const detail = await ok(who, 'report_template', { ws: ws.id, template_id: items[0].id });
      assert.equal(detail.versions.length, 1);
      const version = await ok(who, 'report_template_version', { ws: ws.id, template_id: items[0].id, version_id: detail.versions[0].id });
      assert.equal(version.schemaVersion, 1);
      assert.equal(version.definition.schemaVersion, 1);
      assert.equal(version.minResponses, null);
      assert.equal(version.definition.blocks[0].kind, 'HEAD');
    }
    await refused(w.staffA, 'report_templates', { ws: w.A.id }, 'FORBIDDEN');
  });

  test('is read-only', async () => {
    await refused(
      w.superA, 'publish_report_template',
      { ws: w.A.id, template_id: standard.template_id, definition: definition((d) => { d.display.decimalPlaces = 2; }) },
      'REPORT_TEMPLATE_READ_ONLY',
    );
    assert.equal((await failure('update app.report_template_versions set version_number = 2 where id = $1', [standard.id]))?.code, 'ORBRT');
    assert.equal((await failure('delete from app.report_template_versions where id = $1', [standard.id]))?.code, 'ORBRT');
  });
});

describe('a workspace\'s own template', () => {
  test('is created with its first version, charged, recorded, and seen by that workspace only', async () => {
    const A = await workspace('tpl-own');
    const before_ = await one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id]);
    const made = await create(A, '  House style ', definition((d) => { d.minimums.figures = 4; }));
    assert.equal(made.name, 'House style');
    assert.equal(made.isStandard, false);
    assert.equal(made.versions[0].versionNumber, 1);
    assert.equal(made.versions[0].minResponses, 4, 'the template\'s own minimum is lifted out');
    const audit = await lastAudit(A.id);
    assert.equal(audit.action, 'REPORT_TEMPLATE_CREATED');
    const stored = await one('select octet_length(definition::text) as n from app.report_template_versions where template_id = $1', [made.id]);
    const after_ = await one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id]);
    assert.equal(after_.used_bytes - before_.used_bytes, 800 + stored.n + 350 + JSON.stringify(audit.facts).length + 1);
    await assertCounted(A.id);

    assert.equal((await ok(A.owner, 'report_templates', { ws: A.id })).items.length, 2);
    assert.equal((await ok(w.superB, 'report_templates', { ws: w.B.id })).items.length, 1);
    const theirs = await refused(w.superB, 'report_template', { ws: w.B.id, template_id: made.id }, 'NOT_FOUND');
    const none = await refused(w.superB, 'report_template', { ws: w.B.id, template_id: newId() }, 'NOT_FOUND');
    assert.deepEqual(theirs, none);
    await refused(w.superB, 'report_template_version', { ws: w.B.id, template_id: made.id, version_id: made.versions[0].id }, 'NOT_FOUND');
    await refused(w.superB, 'publish_report_template', { ws: w.B.id, template_id: made.id, definition: definition() }, 'NOT_FOUND');
  });

  test('takes new versions up to the plan\'s five, and refuses the same definition twice', async () => {
    const A = await workspace('tpl-versions');
    const made = await create(A, 'Versions');
    await refused(A.owner, 'publish_report_template', { ws: A.id, template_id: made.id, definition: definition() }, 'CONFLICT');
    for (let version = 2; version <= 5; version += 1) {
      const out = await ok(A.owner, 'publish_report_template', {
        ws: A.id, template_id: made.id, definition: definition((d) => { d.gap.threshold = version; }),
      });
      assert.equal(out.versionCount, version);
    }
    assert.equal((await lastAudit(A.id)).action, 'REPORT_TEMPLATE_PUBLISHED');
    const details = await refused(
      A.owner, 'publish_report_template',
      { ws: A.id, template_id: made.id, definition: definition((d) => { d.gap.threshold = 9; }) }, 'QUOTA_EXCEEDED',
    );
    assert.deepEqual(details, { limit: 'versionsPerTemplate', held: 5, most: 5 });
    await assertCounted(A.id);
  });

  test('refuses a name taken, a fifth template, and a body that breaks a rule', async () => {
    const A = await workspace('tpl-limits');
    await create(A, 'One');
    await refused(A.owner, 'create_report_template', { ws: A.id, body: '{"name":"one"}', definition: definition() }, 'CONFLICT');
    await refused(A.owner, 'create_report_template', { ws: A.id, body: '{"name":"Standard Report"}', definition: definition() }, 'CONFLICT');
    for (const body of ['{}', '{"name":""}', '{"name":"x","colour":1}', `{"name":"${'x'.repeat(201)}"}`]) {
      await refused(A.owner, 'create_report_template', { ws: A.id, body, definition: definition() }, 'VALIDATION_FAILED');
    }
    for (const name of ['Two', 'Three', 'Four']) {
      await create(A, name);
    }
    const details = await refused(A.owner, 'create_report_template', { ws: A.id, body: '{"name":"Five"}', definition: definition() }, 'QUOTA_EXCEEDED');
    assert.equal(details.limit, 'reportTemplates');
    await refused(w.managerA, 'create_report_template', { ws: w.A.id, body: '{"name":"No"}', definition: definition() }, 'FORBIDDEN');
  });
});

describe('the definition: structure and size', () => {
  test('a definition that breaks the structure is refused, naming where', async () => {
    const A = await workspace('tpl-structure');
    const bad: [(d: any) => void, string][] = [
      [(d) => { d.schemaVersion = 2; }, 'schemaVersion'],
      [(d) => { d.schemaVersion = '1'; }, 'schemaVersion'],
      [(d) => { delete d.scoring; }, 'scoring'],
      [(d) => { d.theme = 'dark'; }, 'theme'],
      [(d) => { d.blocks = {}; }, 'blocks'],
      [(d) => { d.blocks.push({ kind: 'HOLOGRAM' }); }, `blocks.${standard.definition.blocks.length}.kind`],
      [(d) => { d.blocks.push({ title: 'No kind' }); }, `blocks.${standard.definition.blocks.length}.kind`],
      [(d) => { d.blocks.shift(); }, 'blocks'],
      [(d) => { d.blocks = Array.from({ length: 31 }, () => ({ kind: 'SPREAD' })); }, 'blocks'],
      [(d) => { d.parts = Array.from({ length: 13 }, () => ({})); }, 'parts'],
      [(d) => { d.bandSets = 'none'; }, 'bandSets'],
      [(d) => { d.display = null; }, 'display'],
      [(d) => { d.minimums.figures = 2; }, 'minimums.figures'],
      [(d) => { d.minimums.figures = 21; }, 'minimums.figures'],
      [(d) => { d.minimums.figures = 3.5; }, 'minimums.figures'],
      [(d) => { d.minimums.extra = 3; }, 'minimums.extra'],
    ];
    for (const [change, path] of bad) {
      const details = await refused(A.owner, 'create_report_template', { ws: A.id, body: '{"name":"Bad"}', definition: definition(change) }, 'VALIDATION_FAILED');
      assert.equal(details.fields[0].path, path);
    }
    for (const text of ['', 'nope', '[]', '"text"']) {
      await refused(A.owner, 'create_report_template', { ws: A.id, body: '{"name":"Bad"}', definition: text }, 'VALIDATION_FAILED');
    }
    assert.equal((await sql('select 1 from app.report_templates where workspace_id = $1', [A.id])).length, 0);
  });

  test('a definition that leaves a released comment out is not stored, by the function and by the table', async () => {
    const A = await workspace('tpl-comments');
    const leaves: ((d: any) => void)[] = [
      (d) => { d.minimums.comments = 5; },
      (d) => { d.blocks = d.blocks.filter((block: any) => block.kind !== 'COMMENTS'); },
      (d) => { d.blocks.find((block: any) => block.kind === 'COMMENTS').groups = ['PEER']; },
      (d) => { d.blocks.find((block: any) => block.kind === 'COMMENTS').questionIds = [newId()]; },
    ];
    for (const change of leaves) {
      await refused(A.owner, 'create_report_template', { ws: A.id, body: '{"name":"Quiet"}', definition: definition(change) }, 'REPORT_TEMPLATE_DOES_NOT_FIT');
    }
    const made = await create(A, 'Loud');
    const row = await failure(
      `insert into app.report_template_versions (workspace_id, template_id, version_number, schema_version, definition, shows_every_comment)
       values ($1, $2, 2, 1, $3, false)`, [A.id, made.id, definition()],
    );
    assert.equal(row?.code, '23514');
    const crossed = await failure(
      `insert into app.report_template_versions (workspace_id, template_id, version_number, schema_version, definition, shows_every_comment)
       values ($1, $2, 2, 1, $3, true)`, [w.B.id, made.id, definition()],
    );
    assert.equal(crossed?.code, 'ORBRT', 'a version cannot sit in another workspace than its template');
  });

  test('the size is bounded by the plan, before and after parsing', async () => {
    const A = await workspace('tpl-size');
    const big = definition((d) => { d.shortLabels = Array.from({ length: 150 }, (_, n) => ({ label: `L${n}`.padEnd(400, 'x') })); });
    assert.ok(big.length > 60000);
    const details = await refused(A.owner, 'create_report_template', { ws: A.id, body: '{"name":"Big"}', definition: big }, 'PAYLOAD_TOO_LARGE');
    assert.equal(details.maxBytes, 60000);
    await withPlan({ report_template_bytes: 1000 }, async () => {
      await refused(A.owner, 'create_report_template', { ws: A.id, body: '{"name":"Big"}', definition: definition() }, 'PAYLOAD_TOO_LARGE');
    });
  });

  test('a new kind of block is a row of the schema table, not a change of structure', async () => {
    const A = await workspace('tpl-kinds');
    const next = definition((d) => { d.schemaVersion = 2; d.blocks.push({ kind: 'TREND' }); });
    await refused(A.owner, 'create_report_template', { ws: A.id, body: '{"name":"Next"}', definition: next }, 'VALIDATION_FAILED');
    await sql(`insert into app.report_template_schemas (schema_version, block_kinds, top_keys)
               select 2, block_kinds || 'TREND'::text, top_keys from app.report_template_schemas where schema_version = 1`);
    try {
      const made = await create(A, 'Next', next);
      assert.equal(made.versions[0].schemaVersion, 2);
      await refused(
        A.owner, 'create_report_template',
        { ws: A.id, body: '{"name":"Old"}', definition: definition((d) => { d.blocks.push({ kind: 'TREND' }); }) }, 'VALIDATION_FAILED',
      );
    } finally {
      await ok(A.owner, 'delete_workspace', { ws: A.id, confirm_name: A.name });
      await sql('delete from app.report_template_schemas where schema_version = 2');
    }
  });
});
