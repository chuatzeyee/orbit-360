// A template of a workspace as it is written: created as a draft, saved under
// an edit counter, published as a frozen version, and drafted again from it.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { failure, one, sql } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused, trail } from './helpers/expect.ts';
import { checksumOf, classic, design, publishedTemplate } from './helpers/designs.ts';
import { publish } from './helpers/domain.ts';
import { newId } from './helpers/tokens.ts';
import { member, suite, workspace, type Workspace } from './helpers/world.ts';

suite();

let A: Workspace;
let text: string;
before(async () => {
  A = await workspace('drafts');
  text = await design();
});

const used = async (ws: Workspace): Promise<number> =>
  (await one('select used_bytes from app.workspace_usage where workspace_id = $1', [ws.id])).used_bytes;
const bytes = (value: string): number => Buffer.byteLength(value);

describe('creating a template', () => {
  test('stores the text as its first draft and publishes nothing; it is charged and recorded', async () => {
    const before_ = await used(A);
    const made = await ok(A.owner, 'create_report_template', {
      ws: A.id, body: JSON.stringify({ name: '  House style ', description: ' Ours ' }), definition: text,
    });
    assert.deepEqual(
      [made.name, made.description, made.scope, made.survey, made.isStandard, made.isReadOnly, made.state, made.latestVersionNumber, made.hasDraft, made.boundCycleCount, made.editCounter],
      ['House style', 'Ours', 'GENERAL', null, false, false, 'NEVER_PUBLISHED', null, true, 0, 0],
    );
    assert.deepEqual(made.versions, []);
    assert.deepEqual(
      { ...made.draft, updatedAt: null }, { definitionText: text, schemaVersion: 2, editCounter: 0, updatedAt: null },
    );
    assert.equal(made.createdBy.id, A.owner.personId);
    assert.equal((await sql('select 1 from app.report_template_versions where template_id = $1', [made.id])).length, 0);
    const audit = await lastAudit(A.id);
    assert.deepEqual([audit.action, audit.entity_id, audit.facts], ['REPORT_TEMPLATE_CREATED', made.id, { schemaVersion: 2, scope: 'GENERAL' }]);
    assert.ok((await used(A)) - before_ >= 400 + bytes(text));
    await assertCounted(A.id);
    const listed = (await ok(A.owner, 'report_templates', { ws: A.id })).items;
    assert.deepEqual(listed.map((item: any) => item.name), ['Standard report', 'Reel', 'House style']);
    assert.equal(listed[2].definitionText, undefined, 'a list carries no text');
  });

  test('refuses a name taken, a body that breaks a rule, a questionnaire that is not there, and a fifth template', async () => {
    const B = await workspace('drafts-limits');
    const create = (body: unknown, definition = text) =>
      ['create_report_template', { ws: B.id, body: typeof body === 'string' ? body : JSON.stringify(body), definition }] as const;
    await ok(B.owner, ...create({ name: 'One' }));
    for (const name of ['one', 'Standard Report', 'REEL']) {
      await refused(B.owner, ...create({ name }), 'CONFLICT');
    }
    for (const body of ['{}', '{"name":""}', '{"name":"x","colour":1}', `{"name":"${'x'.repeat(201)}"}`, '{"name":"x","surveyId":7}', '{"name":"x","surveyId":"nope"}', '{"name":"x","description":3}']) {
      await refused(B.owner, ...create(body), 'VALIDATION_FAILED');
    }
    const none = await refused(B.owner, ...create({ name: 'For none', surveyId: newId() }), 'NOT_FOUND');
    const elsewhere = await publish(A);
    assert.deepEqual(await refused(B.owner, ...create({ name: 'For theirs', surveyId: elsewhere.surveyId }), 'NOT_FOUND'), none);
    for (const name of ['Two', 'Three', 'Four']) {
      await ok(B.owner, ...create({ name }));
    }
    const details = await refused(B.owner, ...create({ name: 'Five' }), 'QUOTA_EXCEEDED');
    assert.deepEqual(details, { limit: 'reportTemplates', held: 4, most: 4 });
    const manager = await member(B, 'MANAGER');
    await refused(manager, ...create({ name: 'No' }), 'FORBIDDEN');
    await assertCounted(B.id);
  });

  test('a template for any questionnaire must be a design; one for a questionnaire may be a version 1 definition', async () => {
    const B = await workspace('drafts-scope');
    const old = await classic();
    const details = await refused(B.owner, 'create_report_template', { ws: B.id, body: '{"name":"General classic"}', definition: old }, 'REPORT_TEMPLATE_DOES_NOT_FIT');
    assert.deepEqual(details, { path: 'schemaVersion' });
    const survey = await publish(B);
    const scoped = await ok(B.owner, 'create_report_template', { ws: B.id, body: JSON.stringify({ name: 'Scoped classic', surveyId: survey.surveyId }), definition: old });
    assert.equal(scoped.draft.schemaVersion, 1);
    // A general template cannot be saved into a version 1 draft either, by the function or by the table.
    const general = await ok(B.owner, 'create_report_template', { ws: B.id, body: '{"name":"General"}', definition: text });
    await refused(B.owner, 'save_report_template_draft', { ws: B.id, template_id: general.id, definition: old, edit_counter: 0 }, 'REPORT_TEMPLATE_DOES_NOT_FIT');
    await refused(B.owner, 'publish_report_template', { ws: B.id, template_id: general.id, definition: old, edit_counter: 0 }, 'REPORT_TEMPLATE_DOES_NOT_FIT');
    assert.equal((await failure('update app.report_templates set draft_schema_version = 1 where id = $1', [general.id]))?.code, '23514');

    // What a template for a questionnaire was checked against is a version of that questionnaire.
    const publishScoped = (version: string | null) =>
      ['publish_report_template', { ws: B.id, template_id: scoped.id, definition: old, edit_counter: 0, checked_survey_version_id: version }] as const;
    const other = await publish(B, undefined);
    for (const version of [null, newId(), other.versionId, (await publish(A)).versionId]) {
      const refusal = await refused(B.owner, ...publishScoped(version), 'VALIDATION_FAILED');
      assert.equal(refusal.fields[0].path, 'checkedSurveyVersionId');
    }
    const version = await ok(B.owner, ...publishScoped(survey.versionId));
    assert.deepEqual([version.schemaVersion, version.checkedSurveyVersionId, version.template.scope], [1, survey.versionId, 'SURVEY']);
    const checked = await refused(
      B.owner, 'publish_report_template',
      { ws: B.id, template_id: general.id, definition: text, edit_counter: 0, checked_survey_version_id: survey.versionId }, 'VALIDATION_FAILED',
    );
    assert.equal(checked.fields[0].path, 'checkedSurveyVersionId');
    await assertCounted(B.id);
  });
});

describe('saving a draft', () => {
  test('replaces the text under the edit counter, charges what it grew by and gives back what it shrank by', async () => {
    const B = await workspace('drafts-save');
    const made = await ok(B.owner, 'create_report_template', { ws: B.id, body: '{"name":"Saved"}', definition: text });
    const longer = await design((d) => { d.pages[0].name = 'A longer name for the first page'; });
    const from = await used(B);
    const saved = await ok(B.owner, 'save_report_template_draft', { ws: B.id, template_id: made.id, definition: longer, edit_counter: 0 });
    assert.deepEqual([saved.editCounter, saved.draft.editCounter, saved.draft.definitionText, saved.state], [1, 1, longer, 'NEVER_PUBLISHED']);
    assert.ok(saved.updatedAt > made.updatedAt);
    assert.equal((await used(B)) - from, bytes(longer) - bytes(text));
    const back = await ok(B.owner, 'save_report_template_draft', { ws: B.id, template_id: made.id, definition: text, edit_counter: 1 });
    assert.equal(back.editCounter, 2);
    assert.equal(await used(B), from);
    assert.equal((await trail(B.id)).filter((row) => row.entity_id === made.id).length, 1, 'a save is not an audit event');
    await assertCounted(B.id);

    // Another administrator saved in between: the stale copy is refused and nothing changes.
    const hr = await member(B, 'HR_ADMIN');
    await ok(hr, 'save_report_template_draft', { ws: B.id, template_id: made.id, definition: longer, edit_counter: 2 });
    for (const stale of [0, 2, 4]) {
      const details = await refused(B.owner, 'save_report_template_draft', { ws: B.id, template_id: made.id, definition: text, edit_counter: stale }, 'REPORT_TEMPLATE_STALE');
      assert.deepEqual([details.editCounter, details.hasDraft, details.changedBy.id], [3, true, hr.personId]);
      await refused(B.owner, 'publish_report_template', { ws: B.id, template_id: made.id, definition: text, edit_counter: stale }, 'REPORT_TEMPLATE_STALE');
    }
    for (const counter of [-1, null]) {
      await refused(B.owner, 'save_report_template_draft', { ws: B.id, template_id: made.id, definition: text, edit_counter: counter }, 'VALIDATION_FAILED');
    }
    assert.equal((await ok(B.owner, 'report_template', { ws: B.id, template_id: made.id })).draft.definitionText, longer);
    await assertCounted(B.id);
  });

  test('may rename and describe the template in the same call', async () => {
    const B = await workspace('drafts-name');
    const made = await ok(B.owner, 'create_report_template', { ws: B.id, body: '{"name":"First","description":"Kept"}', definition: text });
    await ok(B.owner, 'create_report_template', { ws: B.id, body: '{"name":"Taken"}', definition: text });
    const save = (counter: number, body: unknown) =>
      ['save_report_template_draft', { ws: B.id, template_id: made.id, definition: text, edit_counter: counter, body: JSON.stringify(body) }] as const;
    const renamed = await ok(B.owner, ...save(0, { name: ' Second ' }));
    assert.deepEqual([renamed.name, renamed.description], ['Second', 'Kept']);
    const described = await ok(B.owner, ...save(1, { description: null }));
    assert.deepEqual([described.name, described.description], ['Second', null]);
    await refused(B.owner, ...save(2, { name: 'taken' }), 'CONFLICT');
    await refused(B.owner, ...save(2, { name: 'reel' }), 'CONFLICT');
    await refused(B.owner, ...save(2, { name: '' }), 'VALIDATION_FAILED');
    await refused(B.owner, ...save(2, { name: 'x', state: 'PUBLISHED' }), 'VALIDATION_FAILED');
    await ok(B.owner, ...save(2, { name: 'SECOND' }));
    await assertCounted(B.id);
  });

  test('is held to the bounds, and may leave a comment out: only publication asks that', async () => {
    const B = await workspace('drafts-bounds');
    const made = await ok(B.owner, 'create_report_template', { ws: B.id, body: '{"name":"Bounds"}', definition: text });
    const save = (definition: string, counter: number) =>
      ['save_report_template_draft', { ws: B.id, template_id: made.id, definition, edit_counter: counter }] as const;
    await refused(B.owner, ...save(await design((d) => { d.schemaVersion = 3; }), 0), 'VALIDATION_FAILED');
    await refused(B.owner, ...save(await design((d) => { d.pages[0].field = { kind: 'CUSTOM', background: '#FFF', ink: '#000000' }; }), 0), 'VALIDATION_FAILED');
    await refused(B.owner, ...save('x'.repeat(204801), 0), 'PAYLOAD_TOO_LARGE');
    const quiet = await design((d) => { d.pages.forEach((page: any) => { page.blocks = page.blocks.filter((block: any) => block.kind !== 'COMMENTS'); }); });
    const saved = await ok(B.owner, ...save(quiet, 0));
    assert.equal(saved.draft.definitionText, quiet);
    const details = await refused(B.owner, 'publish_report_template', { ws: B.id, template_id: made.id, definition: quiet, edit_counter: 1 }, 'REPORT_TEMPLATE_DOES_NOT_FIT');
    assert.deepEqual(details, { path: 'pages' });
    assert.equal((await ok(B.owner, 'report_template', { ws: B.id, template_id: made.id })).state, 'NEVER_PUBLISHED');
    await assertCounted(B.id);
  });
});

describe('publishing', () => {
  test('stores the text sent as the next version, clears the draft, and is charged and recorded', async () => {
    const B = await workspace('drafts-publish');
    const made = await ok(B.owner, 'create_report_template', { ws: B.id, body: '{"name":"Published"}', definition: text });
    const final = await design((d) => { d.data.minimums.figures = 4; });
    const from = await used(B);
    const version = await ok(B.owner, 'publish_report_template', { ws: B.id, template_id: made.id, definition: final, edit_counter: 0 });
    assert.deepEqual(
      [version.versionNumber, version.schemaVersion, version.minResponses, version.contentChecksum, version.onOffer, version.publishedBy.id, version.checkedSurveyVersionId],
      [1, 2, 4, checksumOf(final), true, B.owner.personId, null],
    );
    assert.equal(version.definitionText, undefined);
    const t = version.template;
    assert.deepEqual([t.state, t.hasDraft, t.draft, t.latestVersionNumber, t.editCounter, t.versions.length], ['PUBLISHED', false, null, 1, 1, 1]);
    const audit = await lastAudit(B.id);
    assert.deepEqual([audit.action, audit.facts], ['REPORT_TEMPLATE_PUBLISHED', { versionNumber: 1, schemaVersion: 2, contentChecksum: checksumOf(final) }]);
    // The version is charged at its bytes and the draft given back.
    assert.equal((await used(B)) - from, 400 + bytes(final) - bytes(text) + 350 + bytes(JSON.stringify(audit.facts)) + [...JSON.stringify(audit.facts)].filter((c) => c === ',' || c === ':').length);
    await assertCounted(B.id);

    // The same text again is not a new version; a stale counter is refused.
    await refused(B.owner, 'publish_report_template', { ws: B.id, template_id: made.id, definition: final, edit_counter: 1 }, 'CONFLICT');
    await refused(B.owner, 'publish_report_template', { ws: B.id, template_id: made.id, definition: text, edit_counter: 0 }, 'REPORT_TEMPLATE_STALE');
    await assertCounted(B.id);
  });

  test('a draft is started from the latest version, once', async () => {
    const B = await workspace('drafts-start');
    const own = await publishedTemplate(B, 'Started', text);
    const from = await used(B);
    const started = await ok(B.owner, 'start_report_template_draft', { ws: B.id, template_id: own.id });
    assert.deepEqual([started.hasDraft, started.draft.definitionText, started.draft.schemaVersion, started.editCounter, started.state], [true, text, 2, 2, 'PUBLISHED']);
    assert.equal((await used(B)) - from, bytes(text));
    const again = await ok(B.owner, 'start_report_template_draft', { ws: B.id, template_id: own.id });
    assert.equal(again.editCounter, 2, 'asking twice changes nothing');
    assert.equal(await used(B), from + bytes(text));
    // The draft is edited and published as version 2; the first version is as it was.
    const next = await design((d) => { d.motion.dwellMs = 8000; });
    await ok(B.owner, 'save_report_template_draft', { ws: B.id, template_id: own.id, definition: next, edit_counter: 2 });
    const second = await ok(B.owner, 'publish_report_template', { ws: B.id, template_id: own.id, definition: next, edit_counter: 3 });
    assert.equal(second.versionNumber, 2);
    assert.deepEqual(second.template.versions.map((v: any) => [v.versionNumber, v.contentChecksum]), [[2, checksumOf(next)], [1, checksumOf(text)]]);
    const first = await ok(B.owner, 'report_template_version', { ws: B.id, template_id: own.id, version_id: own.versionId });
    assert.equal(first.definitionText, text);
    await refused(B.owner, 'start_report_template_draft', { ws: B.id, template_id: newId() }, 'NOT_FOUND');
    const staff = await member(B, 'STAFF');
    await refused(staff, 'start_report_template_draft', { ws: B.id, template_id: own.id }, 'FORBIDDEN');
    await assertCounted(B.id);
  });

  test('a template takes five versions and no sixth', async () => {
    const B = await workspace('drafts-five');
    const own = await publishedTemplate(B, 'Five', text);
    let counter = 1;
    for (let version = 2; version <= 5; version += 1) {
      const out = await ok(B.owner, 'publish_report_template', {
        ws: B.id, template_id: own.id, definition: await design((d) => { d.motion.dwellMs = 6000 + version * 100; }), edit_counter: counter,
      });
      assert.equal(out.versionNumber, version);
      counter += 1;
    }
    const details = await refused(
      B.owner, 'publish_report_template',
      { ws: B.id, template_id: own.id, definition: await design((d) => { d.motion.dwellMs = 9000; }), edit_counter: counter }, 'QUOTA_EXCEEDED',
    );
    assert.deepEqual(details, { limit: 'versionsPerTemplate', held: 5, most: 5 });
    await assertCounted(B.id);
  });
});
