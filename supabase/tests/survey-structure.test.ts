// The engine's draft rules, asked again in SQL: shape, limits, identifiers.
// Also the canonical text and its checksum, reproduced by SQL.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, withPlan } from './helpers/db.ts';
import { ok, refused } from './helpers/expect.ts';
import { canonical, draftBody, sha256 } from './helpers/domain.ts';
import { newId } from './helpers/tokens.ts';
import { suite, workspace } from './helpers/world.ts';

suite();

const fresh = async (label: string) => {
  const A = await workspace(label);
  const made = await ok(A.owner, 'create_survey', { ws: A.id, body: '{"title":"Rules"}' });
  const send = (body: any, counter = 0) =>
    ({ ws: A.id, survey_id: made.id, body: JSON.stringify(body), edit_counter: counter });
  return { A, made, send };
};
const edit = (change: (body: any) => void) => {
  const body = draftBody({ title: 'Rules' });
  change(body);
  return body;
};
const q = (body: any, at: number) => body.sections[0].questions[at];

describe('the shape of a draft', () => {
  test('a document not of the declared shape is refused at once, naming the field', async () => {
    const { A, send } = await fresh('shape');
    const bad: [(body: any) => void, string][] = [
      [(b) => { b.extra = 1; }, 'extra'],
      [(b) => { delete b.displayMode; }, 'displayMode'],
      [(b) => { b.displayMode = 'GRID'; }, 'displayMode'],
      [(b) => { b.title = 7; }, 'title'],
      [(b) => { b.sections = {}; }, 'sections'],
      [(b) => { b.sections[0].colour = 'red'; }, 'sections.0.colour'],
      [(b) => { delete b.sections[0].description; }, 'sections.0.description'],
      [(b) => { q(b, 0).type = 'SLIDER'; }, 'sections.0.questions.0.type'],
      [(b) => { q(b, 0).options = []; }, 'sections.0.questions.0.options'],
      [(b) => { delete q(b, 0).scale; }, 'sections.0.questions.0.scale'],
      [(b) => { q(b, 0).scale.min = 1.5; }, 'sections.0.questions.0.scale.min'],
      [(b) => { q(b, 0).scale.unit = 'x'; }, 'sections.0.questions.0.scale.unit'],
      [(b) => { q(b, 0).ratingDisplay = 'DIAL'; }, 'sections.0.questions.0.ratingDisplay'],
      [(b) => { q(b, 0).isRequired = 'yes'; }, 'sections.0.questions.0.isRequired'],
      [(b) => { q(b, 1).scale = {}; }, 'sections.0.questions.1.scale'],
      [(b) => { q(b, 2).allowsMultiple = null; }, 'sections.0.questions.2.allowsMultiple'],
      [(b) => { q(b, 2).options[0] = 'Too slow'; }, 'sections.0.questions.2.options.0'],
      [(b) => { q(b, 2).options[0].id = 'one'; }, 'sections.0.questions.2.options.0.id'],
      [(b) => { b.sections[0].id = 5; }, 'sections.0.id'],
    ];
    for (const [change, path] of bad) {
      const details = await refused(A.owner, 'save_survey_draft', send(edit(change)), 'VALIDATION_FAILED');
      assert.deepEqual(details.fields.map((field: any) => field.path), [path]);
    }
    await refused(A.owner, 'save_survey_draft', { ...send({}), body: '[1]' }, 'VALIDATION_FAILED');
    await refused(A.owner, 'save_survey_draft', { ...send({}), body: 'x'.repeat(100001) }, 'PAYLOAD_TOO_LARGE');
  });
});

describe('the rules of a draft', () => {
  test('every broken rule is listed with the engine\'s words', async () => {
    const { A, send } = await fresh('rules');
    const body = edit((b) => {
      b.title = '   ';
      b.description = 'x'.repeat(2001);
      b.sections[0].name = '';
      q(b, 0).title = 'x'.repeat(501);
      q(b, 0).scale = { min: 0, max: 0, step: 0, minLabel: 'x'.repeat(101), maxLabel: null };
      q(b, 1).text = ' ';
      q(b, 1).category = '';
      q(b, 2).options = [{ text: 'Same' }, { text: 'same' }, { text: '' }];
      q(b, 3).options = [{ text: 'Only' }];
    });
    const { fields } = await refused(A.owner, 'save_survey_draft', send(body), 'VALIDATION_FAILED');
    const at = 'sections.0.questions';
    assert.deepEqual(fields, [
      { path: 'title', message: 'A title is needed.' },
      { path: 'description', message: 'Must be at most 2000 characters.' },
      { path: 'sections.0.name', message: 'A section name is needed.' },
      { path: `${at}.0.title`, message: 'Must be at most 500 characters.' },
      { path: `${at}.0.scale.min`, message: 'With stars the lowest value must be 1.' },
      { path: `${at}.0.scale.max`, message: 'The highest value must be a whole number above the lowest and no greater than 10.' },
      { path: `${at}.0.scale.step`, message: 'The step must be a whole number of at least 1 that divides the range exactly.' },
      { path: `${at}.0.scale.minLabel`, message: 'Must be at most 100 characters.' },
      { path: `${at}.1.text`, message: 'The question text is needed.' },
      { path: `${at}.1.category`, message: 'A category is needed.' },
      { path: `${at}.2.options.1.text`, message: 'Each option of a question must have a different text.' },
      { path: `${at}.2.options.2.text`, message: 'The text of an option is needed.' },
      { path: `${at}.3.options`, message: 'A multiple-choice question has between 2 and 10 options.' },
    ]);
  });

  test('the scale: range, step that divides it, and the stars rule', async () => {
    const { A, send } = await fresh('scale');
    const scale = (min: number, max: number, step: number, display = 'NUMERIC') =>
      edit((b) => { q(b, 0).scale = { min, max, step, minLabel: null, maxLabel: null }; q(b, 0).ratingDisplay = display; });
    const bad: [any, string][] = [
      [scale(-1, 5, 1), 'scale.min'], [scale(0, 11, 1), 'scale.max'],
      [scale(5, 5, 1), 'scale.max'], [scale(0, 10, 3), 'scale.step'], [scale(1, 5, 2, 'STARS'), 'scale.step'],
      [scale(0, 5, 1, 'STARS'), 'scale.min'],
    ];
    for (const [body, path] of bad) {
      const { fields } = await refused(A.owner, 'save_survey_draft', send(body), 'VALIDATION_FAILED');
      assert.deepEqual(fields.map((field: any) => field.path), [`sections.0.questions.0.${path}`]);
    }
    const good = await ok(A.owner, 'save_survey_draft', send(scale(0, 10, 5, 'SLIDER')));
    assert.deepEqual(good.definition.sections[0].questions[0].scale, { min: 0, max: 10, step: 5, minLabel: null, maxLabel: null });
  });

  test('at most 20 sections and the plan\'s 60 questions', async () => {
    const { A, send } = await fresh('counts');
    const section = (n: number) => ({ name: `S${n}`, description: null, questions: [] });
    const many = edit((b) => { b.sections = Array.from({ length: 21 }, (_, n) => section(n)); });
    const tooMany = await refused(A.owner, 'save_survey_draft', send(many), 'VALIDATION_FAILED');
    assert.deepEqual(tooMany.fields, [{ path: 'sections', message: 'A survey has at most 20 sections.' }]);
    const text = (n: number) => ({ type: 'TEXT', title: `T${n}`, text: 'Say.', selfText: null, category: 'C', isRequired: false });
    const full = edit((b) => { b.sections[0].questions = Array.from({ length: 61 }, (_, n) => text(n)); });
    const over = await refused(A.owner, 'save_survey_draft', send(full), 'VALIDATION_FAILED');
    assert.deepEqual(over.fields, [{ path: 'sections', message: 'A survey has at most 60 questions across all its sections.' }]);
    full.sections[0].questions.pop();
    await ok(A.owner, 'save_survey_draft', send(full));
    await withPlan({ max_questions: 3 }, async () => {
      await refused(A.owner, 'save_survey_draft', send(draftBody({ title: 'Rules' }), 1), 'VALIDATION_FAILED');
    });
  });

  test('an identifier must name an item of the stored draft, once, and an option stays with its question', async () => {
    const { A, send } = await fresh('ids');
    const invented = await refused(
      A.owner, 'save_survey_draft', send(edit((b) => { b.sections[0].id = newId(); q(b, 0).id = newId(); })), 'VALIDATION_FAILED',
    );
    assert.deepEqual(invented.fields.map((field: any) => field.path), ['sections.0.id', 'sections.0.questions.0.id']);
    assert.match(invented.fields[0].message, /names no section of the stored draft/);
    const saved = await ok(A.owner, 'save_survey_draft', send(draftBody({ title: 'Rules' })));
    const twice = structuredClone(saved.definition);
    twice.sections[0].questions[1].id = twice.sections[0].questions[0].id;
    const repeated = await refused(A.owner, 'save_survey_draft', send(twice, 1), 'VALIDATION_FAILED');
    assert.deepEqual(repeated.fields, [{ path: 'sections.0.questions.1.id', message: 'This identifier is used more than once.' }]);
    const moved = structuredClone(saved.definition);
    moved.sections[0].questions[3].options[0].id = moved.sections[0].questions[2].options[0].id;
    moved.sections[0].questions[2].options[0] = { text: 'Too slow' };
    const stolen = await refused(A.owner, 'save_survey_draft', send(moved, 1), 'VALIDATION_FAILED');
    assert.deepEqual(stolen.fields.map((field: any) => field.path), ['sections.0.questions.3.options.0.id']);
    const kept = await ok(A.owner, 'save_survey_draft', send(saved.definition, 1));
    assert.deepEqual(kept.definition, saved.definition, 'a document sent back as it was read is stored as it was');
  });
});

describe('the canonical text and the checksum', () => {
  test('SQL writes the canonical form byte for byte as the engine does, for text that needs escaping', async () => {
    const tricky = 'Quote " backslash \\ slash / tab\t newline\n return\r bell\u0007 del\u007f é 漢字 🚀   <b>&amp;</b>';
    const { A, send } = await fresh('canon');
    const saved = await ok(A.owner, 'save_survey_draft', send(edit((b) => {
      b.description = tricky;
      q(b, 0).text = tricky;
      q(b, 2).options[1].text = `About right ${tricky}`;
    })));
    const text = canonical(saved.definition);
    const row = await one(
      `select app.canonical_survey(draft) as text, encode(sha256(convert_to(app.canonical_survey(draft), 'UTF8')), 'hex') as checksum
       from app.surveys where id = $1`, [saved.id],
    );
    assert.equal(row.text, text);
    assert.equal(row.checksum, sha256(text));
    const out = await ok(A.owner, 'publish_survey', { ws: A.id, survey_id: saved.id, canonical_text: text, edit_counter: 1 });
    assert.equal(out.version.checksum, sha256(text), 'the checksum returned is the browser\'s own digest');
  });

  test('a fixed document gives a fixed digest, on both sides', async () => {
    const fixed = '{"title":"Fixed","description":null,"displayMode":"SEQUENTIAL","sections":[]}';
    const row = await one(`select encode(sha256(convert_to($1, 'UTF8')), 'hex') as checksum, app.canonical_survey($1::jsonb) as text`, [fixed]);
    assert.equal(row.text, fixed);
    assert.equal(row.checksum, sha256(fixed));
    assert.equal(row.checksum.length, 64);
  });
});
