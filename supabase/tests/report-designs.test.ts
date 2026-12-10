// Report designs as the database stores them: the text byte for byte with the
// SHA-256 of its bytes, the bounds SQL holds, a version that is frozen, and
// the seeded templates that refuse every writer.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { failure, one, sql } from './helpers/db.ts';
import { assertCounted, ok, refused } from './helpers/expect.ts';
import {
  checksumOf, classic, design, DESIGN_BYTES, designOfBytes, publishedTemplate,
  REEL_TEMPLATE_ID, REEL_VERSION_ID, STANDARD_TEMPLATE_ID, STANDARD_VERSION_ID,
} from './helpers/designs.ts';
import { suite, workspace, type Workspace } from './helpers/world.ts';

suite();

let A: Workspace;
let made = 0;
before(async () => {
  A = await workspace('dsn');
});

const create = (text: string, ws = A) => {
  made += 1;
  return ok(ws.owner, 'create_report_template', { ws: ws.id, body: JSON.stringify({ name: `Design ${made}` }), definition: text });
};
const refuseCreate = (text: string, code: string) =>
  refused(A.owner, 'create_report_template', { ws: A.id, body: '{"name":"Refused"}', definition: text }, code);
const palette = (change: Record<string, unknown> = {}) => ({
  paper: '#ffffff', raised: '#f4f4f4', tint: '#eeeeee', deep: '#101820', accent: '#3355ff',
  text: '#111111', onDeep: '#ffffff', onAccent: '#ffffff', markOthers: '#3355ff', markSelf: '#aa5500',
  ...change,
});

describe('the text of a design', () => {
  test('is stored byte for byte and comes back identical, with the SHA-256 of the bytes that were sent', async () => {
    // Odd spacing, escapes where none are needed, a character outside the
    // basic plane written both ways: nothing of it may be rewritten.
    const d = JSON.parse(await design());
    d.pages[0].name = 'MARK';
    const text = JSON.stringify(d, null, '\t ')
      .replace('"MARK"', '"Caf\\u00e9 \\ud83d\\ude80 \u{1F680} \\/ \\"quoted\\" naïve"')
      .replace('"schemaVersion": 2', '"schemaVersion"  :\r\n 2');
    assert.notEqual(text, JSON.stringify(JSON.parse(text)));
    const draft = await create(text);
    assert.equal(draft.draft.definitionText, text);
    const version = await ok(A.owner, 'publish_report_template', { ws: A.id, template_id: draft.id, definition: text, edit_counter: 0 });
    assert.equal(version.contentChecksum, checksumOf(text));
    const read = await ok(A.owner, 'report_template_version', { ws: A.id, template_id: draft.id, version_id: version.id });
    assert.equal(read.definitionText, text);
    assert.equal(read.contentChecksum, checksumOf(text));
    assert.equal(read.schemaVersion, 2);
    const stored = await one(
      `select octet_length(definition_text) as bytes, content_checksum, shows_every_comment, min_responses
       from app.report_template_versions where id = $1`, [version.id],
    );
    assert.deepEqual(stored, { bytes: Buffer.byteLength(text), content_checksum: checksumOf(text), shows_every_comment: true, min_responses: null });
    await assertCounted(A.id);
  });

  test('a version 1 definition is stored as text too, never rewritten', async () => {
    const B = await workspace('dsn-v1');
    const survey = await ok(B.owner, 'create_survey', { ws: B.id, body: '{"title":"For the classic"}' });
    const text = JSON.stringify(JSON.parse(await classic()), null, 2);
    const draft = await ok(B.owner, 'create_report_template', { ws: B.id, body: JSON.stringify({ name: 'Classic', surveyId: survey.id }), definition: text });
    assert.equal(draft.scope, 'SURVEY');
    assert.deepEqual(draft.survey, { id: survey.id, title: 'For the classic' });
    assert.equal(draft.draft.schemaVersion, 1);
    assert.equal(draft.draft.definitionText, text);
  });
});

describe('the bounds', () => {
  test('204,800 bytes is taken and 204,801 is refused, before anything parses the text', async () => {
    const most = await designOfBytes(DESIGN_BYTES);
    assert.equal(Buffer.byteLength(most), DESIGN_BYTES);
    const draft = await create(most);
    const version = await ok(A.owner, 'publish_report_template', { ws: A.id, template_id: draft.id, definition: most, edit_counter: 0 });
    assert.equal(version.contentChecksum, checksumOf(most));
    assert.deepEqual(await refuseCreate(await designOfBytes(DESIGN_BYTES + 1), 'PAYLOAD_TOO_LARGE'), { maxBytes: DESIGN_BYTES });
    // Text that is no JSON at all: its length is what is refused, so it was never cast.
    assert.deepEqual(await refuseCreate('{'.repeat(DESIGN_BYTES + 1), 'PAYLOAD_TOO_LARGE'), { maxBytes: DESIGN_BYTES });
    // Characters of several bytes count as their bytes.
    assert.deepEqual(await refuseCreate('é'.repeat(DESIGN_BYTES / 2 + 1), 'PAYLOAD_TOO_LARGE'), { maxBytes: DESIGN_BYTES });
    await refused(
      A.owner, 'publish_report_template',
      { ws: A.id, template_id: draft.id, definition: await designOfBytes(DESIGN_BYTES + 1), edit_counter: 1 }, 'PAYLOAD_TOO_LARGE',
    );
    await assertCounted(A.id);
  });

  test('a text that is not a JSON object of schema version 1 or 2 is refused', async () => {
    for (const text of ['', 'nope', '[]', '"text"', 'null', '{"schemaVersion":2', `${'['.repeat(20000)}`]) {
      await refuseCreate(text, 'VALIDATION_FAILED');
    }
    const bad: [(d: any) => void, string][] = [
      [(d) => { d.schemaVersion = 3; }, 'schemaVersion'],
      [(d) => { d.schemaVersion = 0; }, 'schemaVersion'],
      [(d) => { d.schemaVersion = '2'; }, 'schemaVersion'],
      [(d) => { d.schemaVersion = 2.5; }, 'schemaVersion'],
      [(d) => { delete d.schemaVersion; }, 'schemaVersion'],
      [(d) => { d.blocks = []; }, 'blocks'],
      [(d) => { delete d.motion; }, 'motion'],
    ];
    for (const [change, path] of bad) {
      const details = await refuseCreate(await design(change), 'VALIDATION_FAILED');
      assert.equal(details.fields[0].path, path);
    }
    const written = await refuseCreate((await design()).replace('"schemaVersion":2', '"schemaVersion":2.0'), 'VALIDATION_FAILED');
    assert.equal(written.fields[0].path, 'schemaVersion');
  });

  test('at most 40 pages and 300 blocks in all, every block of a known kind', async () => {
    const pages = (count: number, blocks: number) => (d: any) => {
      const page = d.pages[0];
      const block = page.blocks[0];
      d.pages = Array.from({ length: count }, (_, p) => ({
        ...page, id: `p${p}`,
        blocks: Array.from({ length: Math.min(24, Math.max(0, blocks - p * 24)) }, (_b, b) => ({ ...block, id: `p${p}b${b}` })),
      }));
    };
    await create(await design(pages(40, 300)), await workspace('dsn-pages'));
    assert.equal((await refuseCreate(await design(pages(41, 41)), 'VALIDATION_FAILED')).fields[0].path, 'pages');
    assert.equal((await refuseCreate(await design(pages(40, 301)), 'VALIDATION_FAILED')).fields[0].path, 'pages');
    const bad: [(d: any) => void, string][] = [
      [(d) => { d.pages = {}; }, 'pages'],
      [(d) => { d.pages[1] = 'page'; }, 'pages.1'],
      [(d) => { d.pages[1].blocks = null; }, 'pages.1.blocks'],
      [(d) => { d.pages[0].blocks[1].kind = 'HOLOGRAM'; }, 'pages.0.blocks.1.kind'],
      [(d) => { d.pages[0].blocks[1].kind = 'STATEMENT'; }, 'pages.0.blocks.1.kind'],
      [(d) => { delete d.pages[0].blocks[0].kind; }, 'pages.0.blocks.0.kind'],
      [(d) => { d.pages[2].blocks[0] = 7; }, 'pages.2.blocks.0.kind'],
    ];
    for (const [change, path] of bad) {
      assert.equal((await refuseCreate(await design(change), 'VALIDATION_FAILED')).fields[0].path, path);
    }
  });

  test('every colour, in the theme and in a page\'s own field, is a hash and six lower-case hexadecimal digits', async () => {
    const B = await workspace('dsn-colours');
    await create(await design((d) => {
      d.theme.palette.custom = { light: palette(), dark: palette({ paper: '#000000' }) };
      d.pages[0].field = { kind: 'CUSTOM', background: '#0a0b0c', ink: '#fafafa' };
    }), B);
    await create(await design((d) => { d.theme.palette.custom = { light: palette(), dark: null }; }), B);
    for (const colour of ['#FFF', '#fff', '#gggggg', '#ABCDEF', '#abcdef0', 'abcdef', 'red', '', ' #abcdef', '#abcdef\n', 12, null, ['#abcdef'], { c: '#abcdef' }]) {
      const inTheme = await refuseCreate(await design((d) => { d.theme.palette.custom = { light: palette({ accent: colour }), dark: null }; }), 'VALIDATION_FAILED');
      assert.equal(inTheme.fields[0].path, 'theme.palette.custom.light.accent', JSON.stringify(colour));
      const inDark = await refuseCreate(await design((d) => { d.theme.palette.custom = { light: palette(), dark: palette({ text: colour }) }; }), 'VALIDATION_FAILED');
      assert.equal(inDark.fields[0].path, 'theme.palette.custom.dark.text');
      const onPage = await refuseCreate(await design((d) => { d.pages[1].field = { kind: 'CUSTOM', background: colour, ink: '#000000' }; }), 'VALIDATION_FAILED');
      assert.equal(onPage.fields[0].path, 'pages.1.field.background');
      const alternate = await refuseCreate(await design((d) => {
        d.pages[1].repeat = { over: 'SECTION', whenNone: 'SKIP', alternate: { field: { kind: 'CUSTOM', background: '#000000', ink: colour }, transition: 'WIPE' } };
      }), 'VALIDATION_FAILED');
      assert.equal(alternate.fields[0].path, 'pages.1.repeat.alternate.field.ink');
    }
    // A colour written anywhere else in the theme, or a custom field that names none.
    assert.equal((await refuseCreate(await design((d) => { d.theme.accent = '#FFF'; }), 'VALIDATION_FAILED')).fields[0].path, 'theme');
    assert.equal((await refuseCreate(await design((d) => { d.theme.palette.custom = '#ffffff'; }), 'VALIDATION_FAILED')).fields[0].path, 'theme.palette.custom');
    assert.equal((await refuseCreate(await design((d) => { d.theme.palette.custom = { light: '#ffffff', dark: null }; }), 'VALIDATION_FAILED')).fields[0].path, 'theme.palette.custom.light');
    assert.equal((await refuseCreate(await design((d) => { d.pages[0].field = { kind: 'CUSTOM' }; }), 'VALIDATION_FAILED')).fields[0].path, 'pages.0.field.background');
    assert.equal((await refuseCreate(await design((d) => { d.theme = null; }), 'VALIDATION_FAILED')).fields[0].path, 'theme');
  });

  test('the minimum a design asks for is none, or a whole number from 3 to 20', async () => {
    for (const minimum of [2, 0, -1, 21, 3.5, '4', true, [3]]) {
      const details = await refuseCreate(await design((d) => { d.data.minimums.figures = minimum; }), 'VALIDATION_FAILED');
      assert.equal(details.fields[0].path, 'data.minimums.figures', JSON.stringify(minimum));
    }
    assert.equal((await refuseCreate(await design((d) => { delete d.data.minimums.figures; }), 'VALIDATION_FAILED')).fields[0].path, 'data.minimums.figures');
    assert.equal((await refuseCreate(await design((d) => { d.data.minimums = null; }), 'VALIDATION_FAILED')).fields[0].path, 'data.minimums');
    assert.equal((await refuseCreate(await design((d) => { d.data = []; }), 'VALIDATION_FAILED')).fields[0].path, 'data');
    for (const minimum of [3, 20]) {
      const B = await workspace('dsn-min');
      const text = await design((d) => { d.data.minimums.figures = minimum; });
      const out = await publishedTemplate(B, `Minimum ${minimum}`, text);
      assert.equal(out.template.versions[0].minResponses, minimum);
    }
  });

  test('nothing refused left a row behind', async () => {
    const names = (await sql('select name from app.report_templates where workspace_id = $1', [A.id])).map((row) => row.name);
    assert.ok(!names.includes('Refused'));
    await assertCounted(A.id);
  });
});

describe('a version is frozen', () => {
  test('it cannot be updated or deleted, by the owner of the database either', async () => {
    const B = await workspace('dsn-frozen');
    const own = await publishedTemplate(B, 'Frozen');
    for (const id of [own.versionId, STANDARD_VERSION_ID, REEL_VERSION_ID]) {
      for (const statement of [
        `update app.report_template_versions set definition_text = '{"schemaVersion":2}', content_checksum = encode(sha256('{"schemaVersion":2}'), 'hex') where id = $1`,
        'update app.report_template_versions set min_responses = 3 where id = $1',
        'update app.report_template_versions set shows_every_comment = true where id = $1',
        'update app.report_template_versions set checked_survey_version_id = null where id = $1',
        'delete from app.report_template_versions where id = $1',
      ]) {
        assert.equal((await failure(statement, [id]))?.code, 'ORBRT', statement);
      }
    }
    // Deleting its template does not take a version with it.
    for (const id of [own.id, STANDARD_TEMPLATE_ID, REEL_TEMPLATE_ID]) {
      assert.equal((await failure('delete from app.report_templates where id = $1', [id]))?.code, 'ORBRT');
    }
    // Only the deletion of the workspace does.
    await ok(B.owner, 'delete_workspace', { ws: B.id, confirm_name: B.name });
    assert.equal((await sql('select 1 from app.report_template_versions where id = $1', [own.versionId])).length, 0);
  });

  test('the table refuses a row the functions would never write', async () => {
    const B = await workspace('dsn-rows');
    const own = await publishedTemplate(B, 'Rows');
    const text = await design();
    const insert = (columns: Record<string, unknown>) => {
      const row: Record<string, unknown> = {
        workspace_id: B.id, template_id: own.id, version_number: 2, schema_version: 2, definition_text: text,
        content_checksum: checksumOf(text), min_responses: null, shows_every_comment: true, ...columns,
      };
      const names = Object.keys(row);
      return failure(
        `insert into app.report_template_versions (${names.join(', ')}) values (${names.map((_, n) => `$${n + 1}`).join(', ')})`,
        Object.values(row),
      );
    };
    assert.equal((await insert({ content_checksum: checksumOf(`${text} `) }))?.code, '23514', 'a checksum of another text');
    assert.equal((await insert({ content_checksum: checksumOf(text).toUpperCase() }))?.code, '23514');
    assert.equal((await insert({ shows_every_comment: false }))?.code, '23514', 'a version that hides a comment');
    assert.equal((await insert({ min_responses: 2 }))?.code, '23514', 'a minimum under three');
    assert.equal((await insert({ schema_version: 1 }))?.code, '23514', 'a schema version the text does not say');
    const three = text.replace('"schemaVersion":2', '"schemaVersion":3');
    assert.ok(['23514', '23503'].includes((await insert({ schema_version: 3, definition_text: three, content_checksum: checksumOf(three) }))?.code ?? ''));
    const long = await designOfBytes(DESIGN_BYTES + 1);
    assert.equal((await insert({ definition_text: long, content_checksum: checksumOf(long) }))?.code, '23514', 'a text over the bound');
    const notJson = 'not json';
    assert.ok((await insert({ definition_text: notJson, content_checksum: checksumOf(notJson) })) !== null);
    assert.equal((await insert({ workspace_id: A.id }))?.code, 'ORBRT', 'a version in another workspace than its template');
    assert.equal((await insert({}))?.code ?? null, null, 'and the row the functions would write is taken');
  });
});

describe('the templates Orbit ships', () => {
  test('refuse every writer, whoever asks', async () => {
    const before_ = await one(`select md5(string_agg(to_jsonb(t)::text, '|' order by t.id)) as digest from app.report_templates t where workspace_id is null`);
    const text = await design((d) => { d.motion.dwellMs = 7000; });
    for (const id of [STANDARD_TEMPLATE_ID, REEL_TEMPLATE_ID]) {
      for (const counter of [0, 1]) {
        await refused(A.owner, 'save_report_template_draft', { ws: A.id, template_id: id, definition: text, edit_counter: counter }, 'REPORT_TEMPLATE_READ_ONLY');
        await refused(A.owner, 'publish_report_template', { ws: A.id, template_id: id, definition: text, edit_counter: counter }, 'REPORT_TEMPLATE_READ_ONLY');
      }
      await refused(A.owner, 'save_report_template_draft', { ws: A.id, template_id: id, definition: text, edit_counter: 0, body: '{"name":"Mine now"}' }, 'REPORT_TEMPLATE_READ_ONLY');
      await refused(A.owner, 'start_report_template_draft', { ws: A.id, template_id: id }, 'REPORT_TEMPLATE_READ_ONLY');
      const detail = await ok(A.owner, 'report_template', { ws: A.id, template_id: id });
      assert.deepEqual([detail.isReadOnly, detail.draft, detail.hasDraft, detail.versions.length, detail.createdBy], [true, null, false, 1, null]);
    }
    const after_ = await one(`select md5(string_agg(to_jsonb(t)::text, '|' order by t.id)) as digest from app.report_templates t where workspace_id is null`);
    assert.equal(after_.digest, before_.digest);
    // And the table holds a seeded template to having no draft.
    assert.equal((await failure(`update app.report_templates set draft_text = '{}', draft_schema_version = 2 where id = $1`, [REEL_TEMPLATE_ID]))?.code, '23514');
    assert.equal((await failure(`update app.report_templates set is_standard = true where id = $1`, [REEL_TEMPLATE_ID]))?.code, '23505', 'one standard template');
  });
});
