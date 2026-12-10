// Report templates written under schema version 1, the old definition: the
// seeded standard one, and a workspace's own for one questionnaire. What is
// new with designs (schema version 2, drafts, the text and its checksum) is in
// the report-design tests; here is what a version 1 definition is still held
// to when it is published.
import { execFileSync } from 'node:child_process';
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { failure, sql, withPlan } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused } from './helpers/expect.ts';
import { checksumOf, classic, STANDARD_TEMPLATE_ID, STANDARD_VERSION_ID } from './helpers/designs.ts';
import { publish, type Published } from './helpers/domain.ts';
import { newId } from './helpers/tokens.ts';
import { suite, world, workspace, type Workspace, type World } from './helpers/world.ts';

suite();

let w: World;
let blocks: number;
before(async () => {
  w = await world();
  blocks = JSON.parse(await classic()).blocks.length;
});

/** A workspace with a published questionnaire and a version 1 draft made for it. */
async function scoped(label: string): Promise<{ ws: Workspace; survey: Published; id: string }> {
  const ws = await workspace(label);
  const survey = await publish(ws);
  const made = await ok(ws.owner, 'create_report_template', {
    ws: ws.id, body: JSON.stringify({ name: 'House style', surveyId: survey.surveyId }), definition: await classic(),
  });
  return { ws, survey, id: made.id };
}
const publishing = (t: { ws: Workspace; survey: Published; id: string }, definition: string, counter = 0) =>
  ['publish_report_template', { ws: t.ws.id, template_id: t.id, definition, edit_counter: counter, checked_survey_version_id: t.survey.versionId }] as const;

describe('the standard template', () => {
  test('is seeded from the engine, belongs to no workspace, and every workspace reads it', async () => {
    execFileSync('node', ['tools/db/emit-seed.mjs', '--check'], { cwd: new URL('../..', import.meta.url) });
    for (const [who, ws] of [[w.superA, w.A], [w.superB, w.B], [w.hrA, w.A]] as const) {
      const { items } = await ok(who, 'report_templates', { ws: ws.id });
      assert.deepEqual(items[0], { ...items[0], id: STANDARD_TEMPLATE_ID, name: 'Standard report', isStandard: true, isReadOnly: true, versionCount: 1 });
      const detail = await ok(who, 'report_template', { ws: ws.id, template_id: STANDARD_TEMPLATE_ID });
      assert.equal(detail.versions.length, 1);
      const version = await ok(who, 'report_template_version', { ws: ws.id, template_id: STANDARD_TEMPLATE_ID, version_id: detail.versions[0].id });
      assert.equal(version.id, STANDARD_VERSION_ID);
      assert.equal(version.schemaVersion, 1);
      assert.equal(version.minResponses, null);
      const definition = JSON.parse(version.definitionText);
      assert.equal(definition.schemaVersion, 1);
      assert.equal(definition.blocks[0].kind, 'HEAD');
    }
    await refused(w.staffA, 'report_templates', { ws: w.A.id }, 'FORBIDDEN');
  });

  test('is read-only', async () => {
    await refused(
      w.superA, 'publish_report_template',
      { ws: w.A.id, template_id: STANDARD_TEMPLATE_ID, definition: await classic((d) => { d.display.decimalPlaces = 2; }), edit_counter: 0 },
      'REPORT_TEMPLATE_READ_ONLY',
    );
    assert.equal((await failure('update app.report_template_versions set version_number = 2 where id = $1', [STANDARD_VERSION_ID]))?.code, 'ORBRT');
    assert.equal((await failure('delete from app.report_template_versions where id = $1', [STANDARD_VERSION_ID]))?.code, 'ORBRT');
  });
});

describe('a workspace\'s own template under schema version 1', () => {
  test('is published for its questionnaire with its minimum lifted out, and seen by that workspace only', async () => {
    const t = await scoped('tpl-own');
    const text = await classic((d) => { d.minimums.figures = 4; });
    const version = await ok(t.ws.owner, ...publishing(t, text));
    assert.deepEqual(
      [version.versionNumber, version.schemaVersion, version.minResponses, version.contentChecksum, version.checkedSurveyVersionId],
      [1, 1, 4, checksumOf(text), t.survey.versionId],
    );
    assert.equal((await lastAudit(t.ws.id)).action, 'REPORT_TEMPLATE_PUBLISHED');
    await assertCounted(t.ws.id);

    assert.equal((await ok(t.ws.owner, 'report_templates', { ws: t.ws.id })).items.length, 3);
    assert.equal((await ok(w.superB, 'report_templates', { ws: w.B.id })).items.length, 2);
    const theirs = await refused(w.superB, 'report_template', { ws: w.B.id, template_id: t.id }, 'NOT_FOUND');
    const none = await refused(w.superB, 'report_template', { ws: w.B.id, template_id: newId() }, 'NOT_FOUND');
    assert.deepEqual(theirs, none);
    await refused(w.superB, 'report_template_version', { ws: w.B.id, template_id: t.id, version_id: version.id }, 'NOT_FOUND');
    await refused(w.superB, 'publish_report_template', { ws: w.B.id, template_id: t.id, definition: text, edit_counter: 1 }, 'NOT_FOUND');
  });

  test('the two settings a definition gained later are taken, and change nothing SQL lifts out', async () => {
    const t = await scoped('tpl-later');
    const text = await classic((d) => { d.commentsSayingNothing = 'DROP'; d.copyrightLine = null; });
    const version = await ok(t.ws.owner, ...publishing(t, text));
    assert.deepEqual([version.schemaVersion, version.minResponses], [1, null]);
    for (const change of [(d: any) => { d.commentsSayingNothing = 7; }, (d: any) => { d.copyrightLine = ['x']; }]) {
      await refused(t.ws.owner, ...publishing(t, await classic(change), 1), 'VALIDATION_FAILED');
    }
  });
});

describe('a version 1 definition at publication: structure and size', () => {
  test('a definition that breaks the structure is refused, naming where', async () => {
    const t = await scoped('tpl-structure');
    const bad: [(d: any) => void, string][] = [
      [(d) => { delete d.scoring; }, 'scoring'],
      [(d) => { d.theme = 'dark'; }, 'theme'],
      [(d) => { d.blocks = {}; }, 'blocks'],
      [(d) => { d.blocks.push({ kind: 'HOLOGRAM' }); }, `blocks.${blocks}.kind`],
      [(d) => { d.blocks.push({ kind: 'RICH_TEXT' }); }, `blocks.${blocks}.kind`],
      [(d) => { d.blocks.push({ title: 'No kind' }); }, `blocks.${blocks}.kind`],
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
      const details = await refused(t.ws.owner, ...publishing(t, await classic(change)), 'VALIDATION_FAILED');
      assert.equal(details.fields[0].path, path);
    }
    assert.equal((await sql('select 1 from app.report_template_versions where workspace_id = $1', [t.ws.id])).length, 0);
  });

  test('a definition that leaves a released comment out is not published, by the function and by the table', async () => {
    const t = await scoped('tpl-comments');
    const leaves: ((d: any) => void)[] = [
      (d) => { d.minimums.comments = 5; },
      (d) => { d.blocks = d.blocks.filter((block: any) => block.kind !== 'COMMENTS'); },
      (d) => { d.blocks.find((block: any) => block.kind === 'COMMENTS').groups = ['PEER']; },
      (d) => { d.blocks.find((block: any) => block.kind === 'COMMENTS').questionIds = [newId()]; },
    ];
    for (const change of leaves) {
      await refused(t.ws.owner, ...publishing(t, await classic(change)), 'REPORT_TEMPLATE_DOES_NOT_FIT');
    }
    const text = await classic();
    await ok(t.ws.owner, ...publishing(t, text));
    const row = await failure(
      `insert into app.report_template_versions (workspace_id, template_id, version_number, schema_version, definition_text, content_checksum, shows_every_comment)
       values ($1, $2, 2, 1, $3, $4, false)`, [t.ws.id, t.id, text, checksumOf(text)],
    );
    assert.equal(row?.code, '23514');
    const crossed = await failure(
      `insert into app.report_template_versions (workspace_id, template_id, version_number, schema_version, definition_text, content_checksum, shows_every_comment)
       values ($1, $2, 2, 1, $3, $4, true)`, [w.B.id, t.id, text, checksumOf(text)],
    );
    assert.equal(crossed?.code, 'ORBRT', 'a version cannot sit in another workspace than its template');
  });

  test('the size is bounded by the plan, before anything is parsed', async () => {
    const t = await scoped('tpl-size');
    await withPlan({ report_template_bytes: 1000 }, async () => {
      const details = await refused(t.ws.owner, ...publishing(t, await classic()), 'PAYLOAD_TOO_LARGE');
      assert.equal(details.maxBytes, 1000);
      await refused(t.ws.owner, 'save_report_template_draft', { ws: t.ws.id, template_id: t.id, definition: 'x'.repeat(1001), edit_counter: 0 }, 'PAYLOAD_TOO_LARGE');
    });
    // A plan cannot lift the bound of the table.
    await withPlan({ report_template_bytes: 1000000 }, async () => {
      const details = await refused(t.ws.owner, 'save_report_template_draft', { ws: t.ws.id, template_id: t.id, definition: 'x'.repeat(204801), edit_counter: 0 }, 'PAYLOAD_TOO_LARGE');
      assert.equal(details.maxBytes, 204800);
    });
  });

  test('the kinds of block of each schema version are rows of a table', async () => {
    const rows = await sql('select schema_version, cardinality(block_kinds) as kinds, top_keys from app.report_template_schemas order by 1');
    assert.deepEqual(rows.map((row) => [row.schema_version, row.kinds]), [[1, 16], [2, 15]]);
    assert.deepEqual(rows[1].top_keys, ['schemaVersion', 'data', 'theme', 'motion', 'pages']);
  });
});
