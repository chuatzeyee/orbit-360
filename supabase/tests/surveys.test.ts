// Questionnaires: the draft as a document with an edit counter, publishing to
// a frozen version, the versions on offer.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { failure, one, sql, withPlan } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused, trail } from './helpers/expect.ts';
import { canonical, draftBody, publish, scene, sha256 } from './helpers/domain.ts';
import { newId } from './helpers/tokens.ts';
import { suite, world, workspace, type World } from './helpers/world.ts';

suite();

let w: World;
before(async () => {
  w = await world();
});

const create = (ws: any, title: string, who = ws.owner) =>
  ok(who, 'create_survey', { ws: ws.id, body: JSON.stringify({ title }) });
const save = (ws: any, survey: any, body: any, who = ws.owner) =>
  ok(who, 'save_survey_draft', { ws: ws.id, survey_id: survey.id, body: JSON.stringify(body), edit_counter: survey.editCounter });
const used = async (ws: string) =>
  (await one('select used_bytes from app.workspace_usage where workspace_id = $1', [ws])).used_bytes;

describe('create_survey', () => {
  test('makes an empty draft, charges it and records it', async () => {
    const A = await workspace('svy-new');
    const before_ = await used(A.id);
    const made = await create(A, '  Team review  ');
    assert.equal(made.status, 'DRAFT');
    assert.equal(made.hasDraft, true);
    assert.equal(made.editCounter, 0);
    assert.equal(made.latestVersion, null);
    assert.deepEqual(made.definition, { title: 'Team review', description: null, displayMode: 'SEQUENTIAL', sections: [] });
    assert.equal(made.updatedBy.id, A.owner.personId);
    const audit = await lastAudit(A.id);
    assert.equal(audit.action, 'SURVEY_CREATED');
    assert.equal(audit.entity_label, 'Team review');
    const row = await one('select octet_length(draft::text) as n from app.surveys where id = $1', [made.id]);
    assert.equal((await used(A.id)) - before_, 400 + row.n + 350 + 2);
    await assertCounted(A.id);
  });

  test('refuses a bad body, a title already taken, and a seventh questionnaire', async () => {
    const A = await workspace('svy-limits');
    await create(A, 'Taken');
    await refused(A.owner, 'create_survey', { ws: A.id, body: JSON.stringify({ title: 'taken' }) }, 'SURVEY_TITLE_TAKEN');
    for (const body of [{}, { title: '' }, { title: 'x'.repeat(501) }, { title: 'T', displayMode: 'GRID' }, { title: 'T', extra: 1 }, { title: 'T', description: 'x'.repeat(2001) }]) {
      await refused(A.owner, 'create_survey', { ws: A.id, body: JSON.stringify(body) }, 'VALIDATION_FAILED');
    }
    for (let at = 2; at <= 6; at += 1) {
      await create(A, `Survey ${at}`);
    }
    const details = await refused(A.owner, 'create_survey', { ws: A.id, body: JSON.stringify({ title: 'Seventh' }) }, 'QUOTA_EXCEEDED');
    assert.deepEqual(details, { limit: 'surveys', held: 6, most: 6 });
    await assertCounted(A.id);
  });

  test('is for administrators, and a title taken in another workspace is free here', async () => {
    await create(w.A, 'Shared title');
    await create(w.B, 'Shared title');
    await create(w.A, 'By HR', w.hrA);
    for (const who of [w.managerA, w.staffA]) {
      await refused(who, 'create_survey', { ws: w.A.id, body: '{"title":"No"}' }, 'FORBIDDEN');
      await refused(who, 'surveys', { ws: w.A.id }, 'FORBIDDEN');
      await refused(who, 'survey_versions_on_offer', { ws: w.A.id }, 'FORBIDDEN');
    }
  });
});

describe('save_survey_draft', () => {
  test('stores the document normalised, gives new items identifiers, and counts the edit', async () => {
    const A = await workspace('svy-save');
    const made = await create(A, 'Draft one');
    const body = draftBody({ title: '  Draft one  ', description: '   ' });
    body.sections[0].questions[1].category = 'COLLABORATION';
    const saved = await save(A, made, body);
    assert.equal(saved.editCounter, 1);
    assert.equal(saved.definition.title, 'Draft one');
    assert.equal(saved.definition.description, null);
    const [section] = saved.definition.sections;
    assert.match(section.id, /^[0-9a-f-]{36}$/);
    assert.equal(section.questions.length, 4);
    assert.equal(section.questions[1].category, 'Collaboration', 'one spelling per category: the first met');
    assert.deepEqual(Object.keys(section.questions[0]), [
      'id', 'text', 'type', 'scale', 'title', 'category', 'selfText', 'isRequired', 'ratingDisplay',
    ].sort((a, b) => a.length - b.length || a.localeCompare(b)));
    assert.equal(section.questions[2].options.length, 3);
    assert.match(section.questions[2].options[0].id, /^[0-9a-f-]{36}$/);
    const list = await ok(A.owner, 'surveys', { ws: A.id });
    assert.deepEqual(
      [list.total, list.draftTotal, list.items[0].sectionCount, list.items[0].questionCount, list.items[0].editCounter],
      [1, 1, 1, 4, 1],
    );
    await assertCounted(A.id);

    // A second save keeps the identifiers it names and shrinks the charge.
    const before_ = await used(A.id);
    const smaller = structuredClone(saved.definition);
    smaller.sections[0].questions = smaller.sections[0].questions.slice(0, 1);
    const again = await save(A, saved, smaller);
    assert.equal(again.definition.sections[0].questions[0].id, section.questions[0].id);
    assert.ok((await used(A.id)) < before_);
    await assertCounted(A.id);
  });

  test('refuses a stale edit counter with who changed it, and leaves the draft', async () => {
    const A = await workspace('svy-stale');
    const made = await create(A, 'Contested');
    const saved = await save(A, made, draftBody({ title: 'Contested' }));
    const details = await refused(
      A.owner, 'save_survey_draft',
      { ws: A.id, survey_id: made.id, body: JSON.stringify(draftBody({ title: 'Mine' })), edit_counter: 0 },
      'SURVEY_CHANGED',
    );
    assert.equal(details.editCounter, 1);
    assert.equal(details.changedBy.id, A.owner.personId);
    assert.equal(details.hasDraft, true);
    assert.equal((await ok(A.owner, 'survey', { ws: A.id, survey_id: made.id })).editCounter, saved.editCounter);
    await refused(A.owner, 'save_survey_draft', { ws: A.id, survey_id: made.id, body: '{}', edit_counter: -1 }, 'VALIDATION_FAILED');
    await refused(A.owner, 'save_survey_draft', { ws: A.id, survey_id: newId(), body: '{}', edit_counter: 0 }, 'NOT_FOUND');
  });

  test('refuses a title another questionnaire has, and a body over the plan\'s bound', async () => {
    const A = await workspace('svy-bounds');
    await create(A, 'First');
    const second = await create(A, 'Second');
    await refused(
      A.owner, 'save_survey_draft',
      { ws: A.id, survey_id: second.id, body: JSON.stringify(draftBody({ title: 'FIRST' })), edit_counter: 0 },
      'SURVEY_TITLE_TAKEN',
    );
    await withPlan({ survey_text_bytes: 500 }, async () => {
      const details = await refused(
        A.owner, 'save_survey_draft',
        { ws: A.id, survey_id: second.id, body: JSON.stringify(draftBody({ title: 'Second' })), edit_counter: 0 },
        'PAYLOAD_TOO_LARGE',
      );
      assert.equal(details.maxBytes, 500);
    });
    await assertCounted(A.id);
  });
});

describe('publish_survey', () => {
  test('freezes the stored draft as version 1 and returns the checksum of the bytes sent', async () => {
    const A = await workspace('svy-publish');
    const made = await create(A, 'To publish');
    const saved = await save(A, made, draftBody({ title: 'To publish', description: 'Café “quotes” \n and a tab\t.' }));
    const text = canonical(saved.definition);
    const out = await ok(A.owner, 'publish_survey', { ws: A.id, survey_id: made.id, canonical_text: text, edit_counter: 1 });
    assert.equal(out.version.versionNumber, 1);
    assert.equal(out.version.checksum, sha256(text));
    assert.equal(out.version.questionCount, 4);
    assert.deepEqual(
      [out.survey.status, out.survey.hasDraft, out.survey.latestVersionNumber, out.survey.editCounter],
      ['PUBLISHED', false, 1, 2],
    );
    const stored = await one('select * from app.survey_versions where id = $1', [out.version.id]);
    assert.equal(stored.canonical_text, text, 'the text is stored byte for byte');
    assert.deepEqual([stored.question_count, stored.text_question_count], [4, 1]);
    const audit = await lastAudit(A.id);
    assert.equal(audit.action, 'SURVEY_PUBLISHED');
    assert.deepEqual(audit.facts, { versionId: out.version.id, versionNumber: 1, checksum: sha256(text) });
    await assertCounted(A.id);

    const detail = await ok(A.owner, 'survey', { ws: A.id, survey_id: made.id });
    assert.deepEqual(detail.definition, JSON.parse(text), 'with no draft, the latest version is what is shown');
    assert.equal(detail.latestVersion.id, out.version.id);
    const version = await ok(A.owner, 'survey_version', { ws: A.id, version_id: out.version.id });
    assert.equal(version.canonicalText, text);
    assert.equal(version.checksum, sha256(version.canonicalText));
    assert.deepEqual(version.offer, { isOnOffer: true, isSurveyArchived: false, isWithdrawn: false });
    assert.equal(version.publishedBy.id, A.owner.personId);
    const offer = await ok(A.owner, 'survey_versions_on_offer', { ws: A.id });
    assert.deepEqual(offer.items.map((item: any) => [item.id, item.title, item.versionNumber]), [[out.version.id, 'To publish', 1]]);
  });

  test('refuses a text that is not the canonical form of the stored draft', async () => {
    const A = await workspace('svy-canon');
    const made = await create(A, 'Canon');
    const saved = await save(A, made, draftBody({ title: 'Canon' }));
    const text = canonical(saved.definition);
    const other = structuredClone(saved.definition);
    other.sections[0].questions[0].isRequired = false;
    const attempts = [
      canonical(other),                                  // not the stored draft
      JSON.stringify(saved.definition, null, 1),          // the draft, but not canonical
      text.replace('"title":"Canon"', '"title": "Canon"'), // one space
      `${text} `,
      'not json',
      '',
    ];
    for (const attempt of attempts) {
      const details = await refused(
        A.owner, 'publish_survey', { ws: A.id, survey_id: made.id, canonical_text: attempt, edit_counter: 1 }, 'VALIDATION_FAILED',
      );
      assert.equal(details.fields[0].path, 'canonicalText');
    }
    assert.equal((await sql('select 1 from app.survey_versions where survey_id = $1', [made.id])).length, 0);
    await ok(A.owner, 'publish_survey', { ws: A.id, survey_id: made.id, canonical_text: text, edit_counter: 1 });
  });

  test('refuses a draft that is not complete, naming every reason', async () => {
    const A = await workspace('svy-complete');
    const empty = await create(A, 'Empty');
    const none = await refused(
      A.owner, 'publish_survey',
      { ws: A.id, survey_id: empty.id, canonical_text: canonical(empty.definition), edit_counter: 0 }, 'SURVEY_NOT_COMPLETE',
    );
    assert.deepEqual(none, { reasons: ['NO_SECTION'], emptySectionIds: [], fields: [] });
    const saved = await save(A, empty, { title: 'Empty', description: null, displayMode: 'ALL_AT_ONCE', sections: [{ name: 'Hollow', description: null, questions: [] }] });
    const hollow = await refused(
      A.owner, 'publish_survey',
      { ws: A.id, survey_id: empty.id, canonical_text: canonical(saved.definition), edit_counter: 1 }, 'SURVEY_NOT_COMPLETE',
    );
    assert.deepEqual(hollow.reasons, ['SECTION_WITHOUT_QUESTION']);
    assert.deepEqual(hollow.emptySectionIds, [saved.definition.sections[0].id]);
  });

  test('refuses a stale counter, an unchanged draft, a missing draft and a sixth version', async () => {
    const A = await workspace('svy-versions');
    const first = await publish(A);
    const detail = await ok(A.owner, 'survey', { ws: A.id, survey_id: first.surveyId });
    await refused(
      A.owner, 'publish_survey',
      { ws: A.id, survey_id: first.surveyId, canonical_text: first.canonicalText, edit_counter: detail.editCounter }, 'SURVEY_NO_DRAFT',
    );
    await refused(
      A.owner, 'publish_survey',
      { ws: A.id, survey_id: first.surveyId, canonical_text: first.canonicalText, edit_counter: 0 }, 'SURVEY_CHANGED',
    );
    // The same document saved again is a draft, but an unchanged one.
    const same = await save(A, detail, first.definition);
    assert.equal(same.isDraftUnchanged, true);
    assert.equal((await lastAudit(A.id)).action, 'SURVEY_DRAFT_STARTED');
    const unchanged = await refused(
      A.owner, 'publish_survey',
      { ws: A.id, survey_id: first.surveyId, canonical_text: first.canonicalText, edit_counter: same.editCounter }, 'SURVEY_DRAFT_UNCHANGED',
    );
    assert.deepEqual(unchanged, { versionNumber: 1 });

    let current = same;
    for (let version = 2; version <= 5; version += 1) {
      const next = structuredClone(current.definition);
      next.description = `Revision ${version}`;
      const saved = await save(A, current, next);
      const out = await ok(A.owner, 'publish_survey', {
        ws: A.id, survey_id: first.surveyId, canonical_text: canonical(saved.definition), edit_counter: saved.editCounter,
      });
      assert.equal(out.version.versionNumber, version);
      current = await ok(A.owner, 'survey', { ws: A.id, survey_id: first.surveyId });
    }
    const sixth = structuredClone(current.definition);
    sixth.description = 'Revision 6';
    const saved = await save(A, current, sixth);
    const details = await refused(
      A.owner, 'publish_survey',
      { ws: A.id, survey_id: first.surveyId, canonical_text: canonical(saved.definition), edit_counter: saved.editCounter }, 'QUOTA_EXCEEDED',
    );
    assert.deepEqual(details, { limit: 'versionsPerSurvey', held: 5, most: 5 });
    const offer = await ok(A.owner, 'survey_versions_on_offer', { ws: A.id });
    assert.deepEqual(offer.items.map((item: any) => item.versionNumber), [5], 'only the latest version is on offer');
    assert.deepEqual((await trail(A.id)).filter((row) => row.action === 'SURVEY_PUBLISHED').length, 5);
    await assertCounted(A.id);
  });
});

describe('a version is frozen', () => {
  test('nothing but its withdrawal changes, it is never deleted, and the checksum is checked by the table', async () => {
    const A = await workspace('svy-frozen');
    const v = await publish(A);
    for (const statement of [
      `update app.survey_versions set canonical_text = canonical_text || ' ' where id = $1`,
      `update app.survey_versions set version_number = 9 where id = $1`,
      `update app.survey_versions set question_count = 1 where id = $1`,
      `delete from app.survey_versions where id = $1`,
    ]) {
      assert.equal((await failure(statement, [v.versionId]))?.code, 'ORBSV', statement);
    }
    assert.equal((await failure('truncate app.survey_versions cascade'))?.code, 'ORBSV');
    assert.equal(await failure(
      'update app.survey_versions set withdrawn_at = now(), withdrawn_by = $2 where id = $1', [v.versionId, A.owner.personId],
    ), null);
    const offer = await ok(A.owner, 'survey_versions_on_offer', { ws: A.id });
    assert.deepEqual(offer.items, [], 'a withdrawn version is not on offer');
    const bad = await failure(
      `insert into app.survey_versions (workspace_id, survey_id, version_number, canonical_text, checksum, question_count, text_question_count, published_by)
       values ($1, $2, 2, '{}', repeat('0', 64), 1, 0, $3)`,
      [A.id, v.surveyId, A.owner.personId],
    );
    assert.equal(bad?.code, '23514', 'a checksum that is not of the text is refused');
    await ok(A.owner, 'delete_workspace', { ws: A.id, confirm_name: A.name });
    assert.equal((await sql('select 1 from app.survey_versions where id = $1', [v.versionId])).length, 0, 'the cascade of its workspace removes it');
  });
});

describe('survey_version for a reviewer', () => {
  test('a reviewer reads the version of a run they review in, once it has started, and nothing else', async () => {
    const s = await scene({ label: 'svy-reader', until: 'DRAFT' });
    const [peer] = s.peers;
    const args = { ws: s.ws.id, version_id: s.survey.versionId };
    const hidden = await refused(peer, 'survey_version', args, 'NOT_FOUND');
    const unknown = await refused(peer, 'survey_version', { ws: s.ws.id, version_id: newId() }, 'NOT_FOUND');
    assert.deepEqual(hidden, unknown);
    const { activate } = await import('./helpers/domain.ts');
    await activate(s);
    const read = await ok(peer, 'survey_version', args);
    assert.deepEqual(Object.keys(read).sort(), ['canonicalText', 'checksum', 'id', 'versionNumber']);
    assert.equal(read.checksum, sha256(read.canonicalText));
    const other = await publish(s.ws);
    await refused(peer, 'survey_version', { ws: s.ws.id, version_id: other.versionId }, 'NOT_FOUND');
    await refused(peer, 'survey', { ws: s.ws.id, survey_id: s.survey.surveyId }, 'FORBIDDEN');
  });
});
