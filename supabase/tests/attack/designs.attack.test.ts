// Report designs, attacked. A design is text an administrator writes, and it
// is delivered with every report, so the attacks are the ones a hostile or a
// mistaken design could carry:
//
//   * publish a design that hides a group's comments, by any sequence, so
//     that the report would promise something the database does not keep;
//   * lower the minimum of a run through a design;
//   * change what the one door returns by binding another design;
//   * reach another workspace's template, version, draft or questionnaire;
//   * push more through the gate than a design may be;
//   * reach the checks or the tables without the functions.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { failure, one, sql } from '../helpers/db.ts';
import { assertCounted, faultCount, ok, refused, stopped } from '../helpers/expect.ts';
import { call, raw } from '../helpers/rest.ts';
import {
  checksumOf, classic, design, designOfBytes, publishedTemplate, REEL_VERSION_ID, STANDARD_VERSION_ID,
  type PublishedTemplate,
} from '../helpers/designs.ts';
import { publish, scene, type Published, type Scene } from '../helpers/domain.ts';
import { cases, inCaseWords, load } from '../helpers/results.ts';
import { newId } from '../helpers/tokens.ts';
import { member, snapshot, suite, workspace, type Workspace } from '../helpers/world.ts';

suite();

let A: Workspace;
let survey: Published;
let shown: string;
before(async () => {
  A = await workspace('dsn-attack');
  survey = await publish(A);
  shown = await design();
});

const everyBlock = (d: any, change: (block: any) => void) =>
  d.pages.forEach((page: any) => page.blocks.filter((block: any) => block.kind === 'COMMENTS').forEach(change));

describe('a design that hides a group\'s comments', () => {
  // Each of these leaves some released comment out of the report, as the engine reads the design.
  const hiding = async (): Promise<[string, string][]> => [
    ['only the peers', await design((d) => everyBlock(d, (block) => { block.groups = ['PEER']; }))],
    ['no group at all', await design((d) => everyBlock(d, (block) => { block.groups = []; }))],
    ['the groups left unsaid', await design((d) => everyBlock(d, (block) => { delete block.groups; }))],
    ['groups that are not a list', await design((d) => everyBlock(d, (block) => { block.groups = false; }))],
    ['one question only', await design((d) => everyBlock(d, (block) => { block.questions = [newId()]; }))],
    ['no question', await design((d) => everyBlock(d, (block) => { block.questions = []; }))],
    ['the questions left unsaid', await design((d) => everyBlock(d, (block) => { delete block.questions; }))],
    ['no comments block', await design((d) => d.pages.forEach((page: any) => { page.blocks = page.blocks.filter((block: any) => block.kind !== 'COMMENTS'); }))],
    ['a comments block of another kind', await design((d) => everyBlock(d, (block) => { block.kind = 'RICH_TEXT'; }))],
    ['a comments block outside the pages\' blocks', await design((d) => {
      const blocks: any[] = [];
      everyBlock(d, (block) => blocks.push({ ...block }));
      d.pages.forEach((page: any) => { page.blocks = page.blocks.filter((block: any) => block.kind !== 'COMMENTS'); });
      d.pages[0].spare = { blocks };
    })],
    // The same key twice: the last one stands, in the browser and here alike.
    ['a second "groups" after the first', shown.replaceAll('"groups":null', '"groups":null,"groups":["PEER"]')],
    ['a second "groups" written with an escape', shown.replaceAll('"groups":null', '"groups":null,"\\u0067roups":["PEER"]')],
    ['a minimum of its own for comments', await design((d) => { d.data.minimums.comments = 5; })],
  ];

  test('cannot be published by any sequence: at once, after a draft, over a version that shows them, or with a flag that says it does', async () => {
    const texts = await hiding();
    for (const [, text] of texts.slice(0, 12)) {
      // What the browser would read of it: no block that takes every question and every group.
      const parsed = JSON.parse(text);
      assert.ok(!parsed.pages.some((page: any) => page.blocks.some(
        (block: any) => block.kind === 'COMMENTS' && typeof block.questions === 'string' && block.groups === null,
      )));
    }
    const fresh = await ok(A.owner, 'create_report_template', { ws: A.id, body: '{"name":"Fresh"}', definition: shown });
    const live = await publishedTemplate(A, 'Live', shown);
    const started = await ok(A.owner, 'start_report_template_draft', { ws: A.id, template_id: live.id });
    let freshCounter = fresh.editCounter;
    let liveCounter = started.editCounter;
    for (const [label, text] of texts) {
      // At once, on a template that was never published.
      const direct = await refused(A.owner, 'publish_report_template', { ws: A.id, template_id: fresh.id, definition: text, edit_counter: freshCounter }, 'REPORT_TEMPLATE_DOES_NOT_FIT');
      assert.ok(['pages', 'data.minimums.comments'].includes(direct.path), label);
      // Saved as the draft first (a draft is held to the bounds only), then published as saved.
      const saved = await ok(A.owner, 'save_report_template_draft', { ws: A.id, template_id: fresh.id, definition: text, edit_counter: freshCounter });
      freshCounter = saved.editCounter;
      await refused(A.owner, 'publish_report_template', { ws: A.id, template_id: fresh.id, definition: text, edit_counter: freshCounter }, 'REPORT_TEMPLATE_DOES_NOT_FIT');
      // Over a template whose published version shows every comment.
      const over = await ok(A.owner, 'save_report_template_draft', { ws: A.id, template_id: live.id, definition: text, edit_counter: liveCounter });
      liveCounter = over.editCounter;
      await refused(A.owner, 'publish_report_template', { ws: A.id, template_id: live.id, definition: text, edit_counter: liveCounter }, 'REPORT_TEMPLATE_DOES_NOT_FIT');
      // With a flag in the text that says it shows them.
      const flagged = `{"showsEveryComment":true,${text.slice(1)}`;
      await refused(A.owner, 'publish_report_template', { ws: A.id, template_id: fresh.id, definition: flagged, edit_counter: freshCounter }, 'VALIDATION_FAILED');
    }
    // With a flag beside the text: there is no such argument, and no such field of a body.
    const quiet = texts[0][1];
    const extra = await call(A.owner, 'publish_report_template', { ws: A.id, template_id: fresh.id, definition: quiet, edit_counter: freshCounter, shows_every_comment: true });
    assert.equal(extra.status, 404, JSON.stringify(extra.body));
    await refused(A.owner, 'create_report_template', { ws: A.id, body: '{"name":"Flag","showsEveryComment":true}', definition: quiet }, 'VALIDATION_FAILED');
    await refused(A.owner, 'save_report_template_draft', { ws: A.id, template_id: fresh.id, definition: quiet, edit_counter: freshCounter, body: '{"showsEveryComment":true}' }, 'VALIDATION_FAILED');

    // Nothing of it was published: the one version of this workspace is the one that shows every comment.
    const versions = await sql('select id, content_checksum, shows_every_comment from app.report_template_versions where workspace_id = $1', [A.id]);
    assert.deepEqual(versions, [{ id: live.versionId, content_checksum: checksumOf(shown), shows_every_comment: true }]);
    assert.equal((await one('select count(*) as n from app.report_template_versions where not shows_every_comment')).n, 0);
    await assertCounted(A.id);
  });

  test('the same holds for a version 1 definition, and SQL reads a key written twice as the browser does', async () => {
    const scoped = await ok(A.owner, 'create_report_template', { ws: A.id, body: JSON.stringify({ name: 'Classic', surveyId: survey.surveyId }), definition: await classic() });
    const quiet = await classic((d) => { d.blocks.find((block: any) => block.kind === 'COMMENTS').groups = ['PEER']; });
    const saved = await ok(A.owner, 'save_report_template_draft', { ws: A.id, template_id: scoped.id, definition: quiet, edit_counter: 0 });
    await refused(
      A.owner, 'publish_report_template',
      { ws: A.id, template_id: scoped.id, definition: quiet, edit_counter: saved.editCounter, checked_survey_version_id: survey.versionId }, 'REPORT_TEMPLATE_DOES_NOT_FIT',
    );
    // The other order: the last "groups" is null, so every group is shown, here and in the browser.
    const lastNull = shown.replaceAll('"groups":null', '"groups":["PEER"],"groups":null');
    assert.ok(JSON.parse(lastNull).pages.some((page: any) => page.blocks.some((block: any) => block.kind === 'COMMENTS' && block.groups === null)));
    assert.equal((await one('select app.check_design($1, 204800, true) as lifted', [lastNull])).lifted.showsEveryComment, true);
  });

  test('the table refuses such a version whoever writes it', async () => {
    const live = (await sql('select template_id from app.report_template_versions where workspace_id = $1 limit 1', [A.id]))[0];
    const quiet = await design((d) => everyBlock(d, (block) => { block.groups = ['PEER']; }));
    const row = await failure(
      `insert into app.report_template_versions (workspace_id, template_id, version_number, schema_version, definition_text, content_checksum, shows_every_comment)
       values ($1, $2, 9, 2, $3, $4, false)`, [A.id, live.template_id, quiet, checksumOf(quiet)],
    );
    assert.equal(row?.code, '23514');
  });
});

describe('a design that would lower the minimum', () => {
  test('cannot be stored: the minimum of a design is none, or three and more', async () => {
    const made = await ok(A.owner, 'create_report_template', { ws: A.id, body: '{"name":"Lower"}', definition: shown });
    for (const minimum of [2, 1, 0, -3, 2.999, '2', 1e-9]) {
      const text = await design((d) => { d.data.minimums.figures = minimum; });
      for (const name of ['save_report_template_draft', 'publish_report_template']) {
        const details = await refused(A.owner, name, { ws: A.id, template_id: made.id, definition: text, edit_counter: 0 }, 'VALIDATION_FAILED');
        assert.equal(details.fields[0].path, 'data.minimums.figures');
      }
    }
    // A number written so that a careless reader sees three.
    const written = shown.replace('"figures":null', '"figures":3,"figures":2');
    assert.ok(written !== shown);
    await refused(A.owner, 'publish_report_template', { ws: A.id, template_id: made.id, definition: written, edit_counter: 0 }, 'VALIDATION_FAILED');
    assert.equal((await failure('update app.report_template_versions set min_responses = 2 where id = $1', [REEL_VERSION_ID]))?.code, 'ORBRT');
  });
});

describe('the one door, whichever design is bound', () => {
  test('returns the same groups, counts, figures and comments: a design changes none of them', async () => {
    const W = await workspace('dsn-door');
    const restyled = await publishedTemplate(W, 'Restyled', await design((d) => {
      d.theme.palette.custom = {
        light: Object.fromEntries(['paper', 'raised', 'tint', 'deep', 'accent', 'text', 'onDeep', 'onAccent', 'markOthers', 'markSelf'].map((role) => [role, '#123456'])),
        dark: null,
      };
      d.pages = d.pages.filter((page: any) => page.blocks.some((block: any) => block.kind === 'COMMENTS'));
    }));
    const names = ['comment-answered-by-2-at-minimum-3', 'comments-of-two-shown-groups-kept-apart', 'engine-cycle-a-three-direct-report-comments', 'comments-per-group-never-pooled'];
    let compared = 0;
    for (const name of names) {
      const c = cases().find((each) => each.name === name)!;
      const read = async (templateVersionId: string) => {
        const loaded = await load(W, c, { templateVersionId });
        const at = { ws: W.id, cycle_id: loaded.cycleId };
        await ok(W.owner, 'close_cycle', at);
        const out: Record<string, any> = {};
        for (const ratee of c.ratees) {
          const report = await ok(W.owner, 'report_cells', { ...at, ratee_id: loaded.id[ratee] });
          out[ratee] = { words: inCaseWords(report, loaded), template: report.template.versionId };
        }
        return out;
      };
      const standard = await read(STANDARD_VERSION_ID);
      for (const versionId of [REEL_VERSION_ID, restyled.versionId]) {
        const other = await read(versionId);
        for (const ratee of c.ratees) {
          assert.equal(other[ratee].template, versionId);
          assert.deepEqual(other[ratee].words, standard[ratee].words, `${name}, ${ratee}`);
          compared += 1;
        }
      }
    }
    assert.ok(compared >= 8);
  });

  test('a design that raises the minimum only ever withholds more', async () => {
    const W = await workspace('dsn-door-raise');
    const five = await publishedTemplate(W, 'Five', await design((d) => { d.data.minimums.figures = 5; }));
    const c = cases().find((each) => each.name === 'comments-of-two-shown-groups-kept-apart')!;
    const read = async (templateVersionId: string) => {
      const loaded = await load(W, c, { templateVersionId });
      const at = { ws: W.id, cycle_id: loaded.cycleId };
      await ok(W.owner, 'close_cycle', at);
      return inCaseWords(await ok(W.owner, 'report_cells', { ...at, ratee_id: loaded.id[c.ratees[0]] }), loaded);
    };
    const plain = await read(REEL_VERSION_ID);
    const raised = await read(five.versionId);
    const key = (cell: any) => `${cell.raterGroupType}|${cell.questionId}`;
    const plainCells = new Map(plain.cells.map((cell: any) => [key(cell), cell]));
    for (const cell of raised.cells) {
      assert.deepEqual(cell, plainCells.get(key(cell)), 'what is still shown is what was shown, unchanged');
    }
    assert.ok(raised.cells.length < plain.cells.length, 'and something shown at three is withheld at five');
    for (const group of raised.groups) {
      const before_ = plain.groups.find((each: any) => each.raterGroupType === group.raterGroupType);
      assert.ok(group.outcome === before_.outcome || group.outcome === 'WITHHELD');
      if (group.outcome === 'WITHHELD') {
        assert.equal(group.responseCount, null);
      }
    }
  });
});

describe('another workspace\'s templates', () => {
  let b: Scene;
  let theirs: PublishedTemplate;
  let theirDraft: any;
  before(async () => {
    // A workspace with room for templates of its own (a plan allows four).
    A = await workspace('dsn-attack-two');
    survey = await publish(A);
    b = await scene({ label: 'dsn-b', until: 'DRAFT' });
    theirs = await publishedTemplate(b.ws, 'B house', await design((d) => { d.pages[0].name = 'MARK-OF-B'; }));
    theirDraft = await ok(b.owner, 'create_report_template', { ws: b.ws.id, body: '{"name":"B draft"}', definition: await design((d) => { d.pages[0].name = 'MARK-OF-B'; }) });
  });

  test('a template, a version or a draft of workspace B is answered as one that does not exist, word for word', async () => {
    const digest = await snapshot(b.ws.id);
    const mine = await publishedTemplate(A, 'A house', await design((d) => { d.motion.dwellMs = 6100; }));
    const hr = await member(A, 'HR_ADMIN');
    const attempts: [string, (templateId: string, versionId: string) => Record<string, unknown>][] = [
      ['report_template', (t) => ({ template_id: t })],
      ['report_template_version', (t, v) => ({ template_id: t, version_id: v })],
      ['save_report_template_draft', (t) => ({ template_id: t, definition: shown, edit_counter: 0 })],
      ['save_report_template_draft', (t) => ({ template_id: t, definition: shown, edit_counter: 1, body: '{"name":"Taken over"}' })],
      ['start_report_template_draft', (t) => ({ template_id: t })],
      ['publish_report_template', (t) => ({ template_id: t, definition: shown, edit_counter: 0 })],
      ['publish_report_template', (t) => ({ template_id: t, definition: shown, edit_counter: 1 })],
    ];
    for (const who of [A.owner, hr]) {
      for (const [name, args] of attempts) {
        for (const target of [theirs.id, theirDraft.id]) {
          const real = await call(who, name, { ws: A.id, ...args(target, theirs.versionId) });
          const nowhere = await call(who, name, { ws: A.id, ...args(newId(), newId()) });
          assert.equal(real.status, 404, `${name}: ${JSON.stringify(real.body)}`);
          assert.equal(real.body.code, 'NOT_FOUND');
          assert.deepEqual(real.body, nowhere.body, `${name} tells a template of B from none`);
        }
      }
      // A version of B under a template of A, and under a template Orbit ships.
      for (const templateId of [mine.id, '01400000-0000-4000-8000-000000000003']) {
        const real = await call(who, 'report_template_version', { ws: A.id, template_id: templateId, version_id: theirs.versionId });
        const nowhere = await call(who, 'report_template_version', { ws: A.id, template_id: templateId, version_id: newId() });
        assert.deepEqual([real.status, real.body], [404, nowhere.body]);
      }
    }
    assert.equal(await snapshot(b.ws.id), digest, 'workspace B is as it was');
  });

  test('a questionnaire of workspace B cannot be the scope of a template of A, nor what one was checked against', async () => {
    const scoped = await ok(A.owner, 'create_report_template', { ws: A.id, body: JSON.stringify({ name: 'Scoped', surveyId: survey.surveyId }), definition: shown });
    const publishWith = (version: string) =>
      call(A.owner, 'publish_report_template', { ws: A.id, template_id: scoped.id, definition: shown, edit_counter: 0, checked_survey_version_id: version });
    const real = await publishWith(b.survey.versionId);
    const nowhere = await publishWith(newId());
    assert.equal(real.body.code, 'VALIDATION_FAILED');
    assert.deepEqual(real.body, nowhere.body);
    const body = (surveyId: string) => ({ ws: A.id, body: JSON.stringify({ name: 'Theirs', surveyId }), definition: shown });
    assert.deepEqual(
      (await call(A.owner, 'create_report_template', body(b.survey.surveyId))).body,
      (await call(A.owner, 'create_report_template', body(newId()))).body,
    );
    // The table refuses the pairing too.
    assert.equal((await failure('update app.report_templates set survey_id = $2 where id = $1', [scoped.id, b.survey.surveyId]))?.code, '23503');
  });

  test('nothing A reads shows a template of B, and a run of B cannot be bound from A', async () => {
    const texts = [
      JSON.stringify(await ok(A.owner, 'report_templates', { ws: A.id })),
      JSON.stringify(await ok(A.owner, 'export_workspace', { ws: A.id })),
    ];
    for (const text of texts) {
      for (const mark of ['MARK-OF-B', 'B house', 'B draft', theirs.id, theirs.versionId, theirDraft.id]) {
        assert.ok(!text.includes(mark), mark);
      }
    }
    const draft = await scene({ label: 'dsn-a-run', until: 'DRAFT' });
    const real = await call(draft.owner, 'bind_template', { ws: draft.ws.id, cycle_id: draft.cycleId, version_id: theirs.versionId });
    const nowhere = await call(draft.owner, 'bind_template', { ws: draft.ws.id, cycle_id: draft.cycleId, version_id: newId() });
    assert.deepEqual([real.status, real.body], [404, nowhere.body]);
    assert.equal(
      (await failure('update app.cycles set report_template_version_id = $2 where id = $1', [draft.cycleId, theirs.versionId]))?.code, 'ORBCY',
    );
  });
});

describe('the gate and the surface', () => {
  test('a body of 280,001 bytes stops at the gate for each function that carries a design, and never enters it', async () => {
    const faults = await faultCount();
    const made = await ok(A.owner, 'create_report_template', { ws: A.id, body: '{"name":"Gate"}', definition: shown });
    const calls: [string, Record<string, unknown>][] = [
      ['create_report_template', { ws: A.id, body: '{"name":"Too much"}' }],
      ['save_report_template_draft', { ws: A.id, template_id: made.id, edit_counter: 0 }],
      ['publish_report_template', { ws: A.id, template_id: made.id, edit_counter: 0 }],
    ];
    for (const [name, args] of calls) {
      const sized = (bytes: number) => {
        const empty = Buffer.byteLength(JSON.stringify({ ...args, definition: '' }));
        return JSON.stringify({ ...args, definition: 'x'.repeat(bytes - empty) });
      };
      const over = await stopped(A.owner, name, {}, 413, { rawBody: sized(280001) });
      assert.deepEqual(JSON.parse(over.body.details), { maxBytes: 280000 });
      // One byte less passes the gate and is refused by the function, for its own reason.
      const inside = await call(A.owner, name, {}, { rawBody: sized(280000) });
      assert.equal(inside.body.code, 'PAYLOAD_TOO_LARGE', `${name}: ${JSON.stringify(inside.body)}`);
      assert.deepEqual(inside.body.details, { maxBytes: 204800 });
    }
    // A design at its bound, every character of it escaped twice over in the body, still passes.
    const most = await designOfBytes(204800);
    assert.ok(Buffer.byteLength(JSON.stringify({ ws: A.id, template_id: made.id, edit_counter: 0, definition: most })) < 280000);
    await ok(A.owner, 'save_report_template_draft', { ws: A.id, template_id: made.id, definition: most, edit_counter: 0 });
    assert.equal(await faultCount(), faults, 'no refusal was a fault');
    await assertCounted(A.id);
  });

  test('a design nested deeper than a design is ever written is refused as a draft and at publication, without a fault', async () => {
    const faults = await faultCount();
    // The deepest design the engine draws is 11 levels; 32 are allowed.
    // Written as text: pages[0] is level 2 of the document (the root is 0, the list 1), so `spare` is level 3.
    const nested = async (levels: number) =>
      (await design((d) => { d.pages[0].spare = '@@'; }))
        .replace('"@@"', `${'['.repeat(levels - 3)}"x"${']'.repeat(levels - 3)}`);
    const made = await ok(A.owner, 'create_report_template', { ws: A.id, body: '{"name":"Deep"}', definition: shown });
    await ok(A.owner, 'save_report_template_draft', { ws: A.id, template_id: made.id, definition: await nested(32), edit_counter: made.editCounter });
    for (const levels of [33, 6000]) {
      const sent = await nested(levels);
      const calls: [string, Record<string, unknown>][] = [
        ['create_report_template', { ws: A.id, body: '{"name":"Deeper"}', definition: sent }],
        ['save_report_template_draft', { ws: A.id, template_id: made.id, definition: sent, edit_counter: made.editCounter + 1 }],
        ['publish_report_template', { ws: A.id, template_id: made.id, definition: sent, edit_counter: made.editCounter + 1 }],
      ];
      for (const [name, args] of calls) {
        const answer = await call(A.owner, name, args);
        assert.equal(answer.body.code, 'VALIDATION_FAILED', `${name} at ${levels}: ${JSON.stringify(answer.body).slice(0, 300)}`);
        assert.equal(answer.body.details?.fields?.[0]?.path ?? answer.body.details?.path, 'definition', JSON.stringify(answer.body.details));
      }
    }
    // A version 1 definition is held to the same bound.
    const old = await classic((d) => { let inner: any = 'x'; for (let at = 0; at < 40; at += 1) { inner = [inner]; } d.spare = inner; });
    const answer = await call(A.owner, 'create_report_template', { ws: A.id, body: '{"name":"Old and deep"}', definition: old });
    assert.equal(answer.body.code, 'VALIDATION_FAILED', JSON.stringify(answer.body).slice(0, 300));
    assert.equal(await faultCount(), faults, 'no refusal was a fault');
    await assertCounted(A.id);
  });

  test('the checks and the tables are reached through the functions only', async () => {
    for (const name of ['check_design', 'design_shows_every_comment', 'design_minimum', 'template_mine', 'bound_template', 'default_template_version']) {
      const answer = await call(A.owner, name, { definition: shown, max_bytes: 1, publishing: false, design: {} });
      assert.equal(answer.status, 404, `${name}: ${JSON.stringify(answer.body)}`);
    }
    for (const path of ['/report_templates', '/report_template_versions', '/report_template_schemas']) {
      const answer = await raw(A.owner, 'GET', path);
      assert.ok(answer.status >= 400, `${path}: HTTP ${answer.status}`);
    }
    const privileges = await sql(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'app' and p.proname ~ '(design|template)'
         and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))`,
    );
    assert.deepEqual(privileges, []);
    const tables = await one(
      `select has_table_privilege('authenticated', 'app.report_templates', 'select, insert, update, delete') as templates,
              has_table_privilege('authenticated', 'app.report_template_versions', 'select, insert, update, delete') as versions,
              has_table_privilege('anon', 'app.report_templates', 'select') as anon`,
    );
    assert.deepEqual(tables, { templates: false, versions: false, anon: false });
  });

  test('a member below an administrator reads no template and no design but the one delivered with a report they may read', async () => {
    const staff = await member(A, 'STAFF');
    const manager = await member(A, 'MANAGER');
    const live = (await sql('select id, template_id from app.report_template_versions where workspace_id = $1 limit 1', [A.id]))[0];
    for (const who of [staff, manager]) {
      for (const [name, args] of [
        ['report_templates', {}], ['report_template', { template_id: live.template_id }],
        ['report_template_version', { template_id: live.template_id, version_id: live.id }],
        ['start_report_template_draft', { template_id: live.template_id }],
        ['create_report_template', { body: '{"name":"Staff"}', definition: shown }],
        ['save_report_template_draft', { template_id: live.template_id, definition: shown, edit_counter: 0 }],
        ['publish_report_template', { template_id: live.template_id, definition: shown, edit_counter: 0 }],
      ] as [string, Record<string, unknown>][]) {
        await refused(who, name, { ws: A.id, ...args }, 'FORBIDDEN');
      }
    }
  });
});
