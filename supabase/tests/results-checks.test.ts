// The checks that hold even if a function is wrong. Each bad row is written
// straight into the result tables as the owner of the database, past every
// function, and each must be refused by the table itself.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { failure, one, sql } from './helpers/db.ts';
import { ok } from './helpers/expect.ts';
import { review, scene, type Scene } from './helpers/domain.ts';
import { cases, load, templateWithMinimum, type Loaded } from './helpers/results.ts';
import { suite } from './helpers/world.ts';

suite();

let s: Scene;
let open: Scene;
let key: [string, string, string];

const GROUP = `insert into app.result_groups
  (cycle_id, ratee_id, rater_group_type, workspace_id, outcome, response_count, attributed_rater_id, min_applied)
  values ($1, $2, $4, $3, $5, $6, $7, $8)`;
const CELL = `insert into app.result_cells
  (cycle_id, ratee_id, question_id, rater_group_type, workspace_id, withheld, answer_count, mean, median, mode, rating_counts, option_counts, comments)
  values ($1, $2, $4, $5, $3, $6, $7, $8, $9, $10, $11, $12, $13)`;
const COUNTS = (n: number) => JSON.stringify([{ value: 1, count: 0 }, { value: 4, count: n }]);

/** Empties the run's results, so that each test writes its own rows. */
const empty = () => sql('delete from app.result_groups where cycle_id = $1', [s.cycleId]);
const group = (type: string, outcome: string, count: number | null, rater: string | null, minimum: number | null) =>
  failure(GROUP, [...key, type, outcome, count, rater, minimum]);
const cell = (type: string, question: string, withheld: boolean, values: any[]) =>
  failure(CELL, [...key, question, type, withheld, ...values]);
const NOTHING = [null, null, null, null, null, null, null];

before(async () => {
  // A closed run with four peers who all answered: every group is shown.
  s = await scene({ label: 'checks', peers: 4 });
  await review(s, s.ratee, s.assignment.self, 'Mine.');
  await review(s, s.boss, s.assignment.boss, 'From the manager.');
  for (const [at, peer] of s.peers.entries()) {
    await review(s, peer, s.assignment[`peer${at}`], `Peer ${at}.`);
  }
  await ok(s.owner, 'close_cycle', { ws: s.ws.id, cycle_id: s.cycleId });
  key = [s.cycleId, s.ratee.personId!, s.ws.id];
  open = await scene({ label: 'checks-open' });
});

describe('result_groups refuses', () => {
  test('the rows the real computation wrote are accepted when written again (the checks are not simply refusing everything)', async () => {
    const rows = await sql('select * from app.result_groups where cycle_id = $1', [s.cycleId]);
    assert.equal(rows.length, 3);
    await empty();
    assert.equal(await group('PEER', 'SHOWN', 4, null, 3), null);
    assert.equal(await group('SELF', 'SHOWN', 1, s.ratee.personId!, null), null);
    assert.equal(await group('MANAGER', 'NO_RESPONSE', null, null, null), null);
  });

  test('a shown anonymous group of two', async () => {
    await empty();
    const refused = await group('PEER', 'SHOWN', 2, null, 3);
    assert.equal(refused?.code, '23514');
    assert.match(refused!.message, /result_groups_anonymous_shown/);
  });

  test('a shown anonymous group under the minimum it records', async () => {
    await empty();
    assert.match((await group('PEER', 'SHOWN', 4, null, 5))!.message, /result_groups_anonymous_shown/);
  });

  test('a withheld group that keeps its count', async () => {
    await empty();
    assert.match((await group('PEER', 'WITHHELD', 2, null, 3))!.message, /result_groups_count_only_when_shown/);
    assert.match((await group('PEER', 'WITHHELD', 0, null, 3))!.message, /result_groups_count_only_when_shown/);
  });

  test('a shown group with no count', async () => {
    await empty();
    assert.match((await group('PEER', 'SHOWN', null, null, 3))!.message, /result_groups_count_only_when_shown/);
  });

  test('a name on an anonymous group, shown or withheld', async () => {
    await empty();
    assert.match((await group('PEER', 'SHOWN', 4, s.peers[0].personId!, 3))!.message, /result_groups_no_name/);
    assert.match((await group('PEER', 'WITHHELD', null, s.peers[0].personId!, 3))!.message, /result_groups_no_name/);
  });

  test('a name on an identified group that has no response', async () => {
    await empty();
    assert.match((await group('SELF', 'NO_RESPONSE', null, s.ratee.personId!, null))!.message, /result_groups_no_name/);
  });

  test('an anonymous group with no minimum, or one under three; an identified group with one', async () => {
    await empty();
    assert.match((await group('PEER', 'WITHHELD', null, null, null))!.message, /result_groups_minimum/);
    assert.match((await group('PEER', 'SHOWN', 4, null, 2))!.message, /result_groups_minimum/);
    assert.match((await group('SELF', 'SHOWN', 1, s.ratee.personId!, 3))!.message, /result_groups_minimum/);
  });

  test('"nobody answered" said of an anonymous group, and "withheld" of an identified one', async () => {
    await empty();
    assert.match((await group('PEER', 'NO_RESPONSE', null, null, 3))!.message, /result_groups_outcome/);
    assert.match((await group('SELF', 'WITHHELD', null, null, null))!.message, /result_groups_outcome/);
  });

  test('an identified group shown with two responses, or with no name', async () => {
    await empty();
    assert.match((await group('MANAGER', 'SHOWN', 2, s.boss.personId!, null))!.message, /result_groups_identified_shown/);
    assert.match((await group('MANAGER', 'SHOWN', 1, null, null))!.message, /result_groups_identified_shown/);
  });

  test('a group held to less than the run\'s minimum, or less than the bound template\'s', async () => {
    const c = cases().find((each) => each.name === 'template-minimum-met')!;
    const withTemplate: Loaded = await load(s.ws, c);
    await ok(s.owner, 'close_cycle', { ws: s.ws.id, cycle_id: withTemplate.cycleId });
    const stored = await one(
      `select min_applied, response_count from app.result_groups where cycle_id = $1 and rater_group_type = 'DIRECT_REPORT'`,
      [withTemplate.cycleId],
    );
    assert.deepEqual(stored, { min_applied: 5, response_count: 5 });
    await sql('delete from app.result_groups where cycle_id = $1', [withTemplate.cycleId]);
    // The run asks for 3 and its template for 5: a row that says 4 is refused, though 4 is over 3.
    const under = await failure(GROUP, [
      withTemplate.cycleId, withTemplate.id.aisha, s.ws.id, 'DIRECT_REPORT', 'SHOWN', 4, null, 4,
    ]);
    assert.equal(under?.code, 'ORBRG');
    assert.equal(await failure(GROUP, [
      withTemplate.cycleId, withTemplate.id.aisha, s.ws.id, 'DIRECT_REPORT', 'SHOWN', 5, null, 5,
    ]), null);
    // And under the run's own minimum of five, with a template that asks for three.
    const five = await load(s.ws, cases().find((each) => each.name === 'template-below-the-run')!);
    await ok(s.owner, 'close_cycle', { ws: s.ws.id, cycle_id: five.cycleId });
    await sql('delete from app.result_groups where cycle_id = $1', [five.cycleId]);
    assert.equal((await failure(GROUP, [
      five.cycleId, five.id.aisha, s.ws.id, 'DIRECT_REPORT', 'SHOWN', 4, null, 3,
    ]))?.code, 'ORBRG');
  });

  test('a result for a run that is not closed', async () => {
    const refused = await failure(GROUP, [
      open.cycleId, open.ratee.personId, open.ws.id, 'SELF', 'NO_RESPONSE', null, null, null,
    ]);
    assert.equal(refused?.code, 'ORBRG');
  });

  test('a result for a person who is not a reviewee of the run, or a group the run does not use', async () => {
    await empty();
    assert.equal((await failure(GROUP, [
      s.cycleId, s.peers[0].personId, s.ws.id, 'SELF', 'NO_RESPONSE', null, null, null,
    ]))?.code, '23503');
    assert.equal((await group('DIRECT_REPORT', 'WITHHELD', null, null, 3))?.code, '23503');
  });

  test('any edit of a stored group: results are replaced whole, never changed', async () => {
    await empty();
    assert.equal(await group('PEER', 'WITHHELD', null, null, 3), null);
    const edited = await failure(
      `update app.result_groups set outcome = 'SHOWN', response_count = 3 where cycle_id = $1`, [s.cycleId],
    );
    assert.equal(edited?.code, 'ORBRF');
  });
});

describe('result_cells refuses', () => {
  const q = () => s.survey.q.Listens.id;
  const text = () => s.survey.q['One thing'].id;
  const shownGroups = async () => {
    await empty();
    assert.equal(await group('PEER', 'SHOWN', 4, null, 3), null);
    assert.equal(await group('SELF', 'SHOWN', 1, s.ratee.personId!, null), null);
  };

  test('good cells are accepted: a released rating, a marker, comments, an identified cell nobody answered', async () => {
    await shownGroups();
    assert.equal(await cell('PEER', q(), false, [4, 4, 4, 4, COUNTS(4), null, null]), null);
    assert.equal(await cell('PEER', text(), true, NOTHING), null);
    assert.equal(await cell('SELF', text(), false, [1, null, null, null, null, null, '["Mine."]']), null);
    assert.equal(await cell('SELF', q(), false, [0, null, null, null, null, null, null]), null);
  });

  test('a released anonymous cell with two answers', async () => {
    await shownGroups();
    const refused = await cell('PEER', q(), false, [2, 4, 4, 4, COUNTS(2), null, null]);
    assert.equal(refused?.code, '23514');
    assert.match(refused!.message, /result_cells_anonymous_released/);
  });

  test('a withheld cell that keeps a count, a figure, counts or a comment', async () => {
    await shownGroups();
    for (const values of [
      [2, null, null, null, null, null, null],
      [null, 4, 4, 4, COUNTS(2), null, null],
      [null, null, null, null, null, '[]', null],
      [null, null, null, null, null, null, '["Said by one of two."]'],
    ]) {
      const refused = await cell('PEER', q(), true, values);
      assert.match(refused!.message, /result_cells_withheld_holds_nothing/, JSON.stringify(values));
    }
  });

  test('a released cell with no count; a cell nobody answered that carries a figure', async () => {
    await shownGroups();
    assert.match((await cell('PEER', q(), false, [null, 4, 4, 4, COUNTS(4), null, null]))!.message, /result_cells_released_has_count/);
    assert.match((await cell('SELF', q(), false, [0, 0, 0, 0, COUNTS(0), null, null]))!.message, /result_cells_empty_holds_nothing/);
  });

  test('a withheld cell in an identified group; an identified cell of two answers', async () => {
    await shownGroups();
    assert.match((await cell('SELF', q(), true, NOTHING))!.message, /result_cells_withheld_is_anonymous/);
    assert.match((await cell('SELF', text(), false, [2, null, null, null, null, null, '["One.","Two."]']))!.message, /result_cells_identified_one/);
  });

  test('figures that do not agree with the count beside them: four said, the ratings or comments of fewer', async () => {
    await shownGroups();
    // The counts over the scale are added up by the statement's own check.
    const counts = await cell('PEER', q(), false, [4, 4, 4, 4, COUNTS(2), null, null]);
    assert.equal(counts?.code, 'ORBRC');
    assert.match(counts!.message, /do not add up/);
    assert.match((await cell('PEER', text(), false, [4, null, null, null, null, null, '["Only one."]']))!.message, /result_cells_figures_agree/);
    assert.match((await cell('PEER', q(), false, [4, 4, null, null, COUNTS(4), null, null]))!.message, /result_cells_one_kind/);
    assert.match((await cell('PEER', q(), false, [4, 4, 4, 4, COUNTS(4), null, '["a","b","c","d"]']))!.message, /result_cells_one_kind/);
  });

  test('a cell under a group that is withheld, released or not', async () => {
    await empty();
    assert.equal(await group('PEER', 'WITHHELD', null, null, 3), null);
    assert.equal((await cell('PEER', q(), false, [4, 4, 4, 4, COUNTS(4), null, null]))?.code, 'ORBRC');
    assert.equal((await cell('PEER', q(), true, NOTHING))?.code, 'ORBRC');
  });

  test('a cell under an identified group that has no response', async () => {
    await empty();
    assert.equal(await group('SELF', 'NO_RESPONSE', null, null, null), null);
    assert.equal((await cell('SELF', q(), false, [1, 4, 4, 4, COUNTS(1), null, null]))?.code, 'ORBRC');
  });

  test('a cell with no group row at all', async () => {
    await empty();
    assert.equal((await cell('PEER', q(), false, [4, 4, 4, 4, COUNTS(4), null, null]))?.code, 'ORBRC');
    assert.equal((await cell('PEER', q(), true, NOTHING))?.code, 'ORBRC');
  });

  test('a cell of another workspace than its group row', async () => {
    await shownGroups();
    const refused = await failure(CELL, [key[0], key[1], open.ws.id, q(), 'PEER', false, 4, 4, 4, 4, COUNTS(4), null, null]);
    assert.equal(refused?.code, 'ORBRC');
  });

  test('the cells of a group go when its group row goes', async () => {
    await shownGroups();
    assert.equal(await cell('PEER', q(), false, [4, 4, 4, 4, COUNTS(4), null, null]), null);
    assert.equal(await cell('SELF', q(), false, [1, 4, 4, 4, COUNTS(1), null, null]), null);
    await sql(`delete from app.result_groups where cycle_id = $1 and rater_group_type = 'PEER'`, [s.cycleId]);
    const left = await sql('select rater_group_type from app.result_cells where cycle_id = $1', [s.cycleId]);
    assert.deepEqual(left, [{ rater_group_type: 'SELF' }]);
    await empty();
    assert.equal((await one('select count(*) as n from app.result_cells where cycle_id = $1', [s.cycleId])).n, 0);
  });

  test('a released cell with more answers than its group has responses, or fewer than its group\'s minimum', async () => {
    await empty();
    assert.equal(await group('PEER', 'SHOWN', 4, null, 4), null);
    assert.equal((await cell('PEER', q(), false, [5, 4, 4, 4, COUNTS(5), null, null]))?.code, 'ORBRC');
    // Three is over the floor, and under this group's minimum of four.
    assert.equal((await cell('PEER', q(), false, [3, 4, 4, 4, COUNTS(3), null, null]))?.code, 'ORBRC');
    assert.equal(await cell('PEER', q(), false, [4, 4, 4, 4, COUNTS(4), null, null]), null);
  });

  test('any edit of a stored cell', async () => {
    await shownGroups();
    assert.equal(await cell('PEER', text(), true, NOTHING), null);
    const edited = await failure(
      `update app.result_cells set withheld = false, answer_count = 3, comments = '["a","b","c"]' where cycle_id = $1`,
      [s.cycleId],
    );
    assert.equal(edited?.code, 'ORBRF');
  });
});

describe('what the stored minimum was read from cannot move under it', () => {
  test('the groups of a run that has started cannot be changed or added to', async () => {
    const lowered = await failure(
      `update app.cycle_rater_groups set min_responses = 3 where cycle_id = $1 and group_type = 'PEER'`, [open.cycleId],
    );
    assert.equal(lowered?.code, 'ORBGF');
    const added = await failure(
      `insert into app.cycle_rater_groups (cycle_id, group_type, workspace_id, is_anonymous, min_responses)
       values ($1, 'DIRECT_REPORT', $2, true, 3)`, [open.cycleId, open.ws.id],
    );
    assert.equal(added?.code, 'ORBGF');
  });

  test('the template and the questionnaire of a run that has started cannot be swapped', async () => {
    const other = await templateWithMinimum(open.ws, null);
    const swapped = await failure(
      'update app.cycles set report_template_version_id = $2 where id = $1', [open.cycleId, other],
    );
    assert.equal(swapped?.code, 'ORBCF');
  });

  test('the minimum of a published template version cannot be edited', async () => {
    const version = await templateWithMinimum(open.ws, 5);
    const edited = await failure('update app.report_template_versions set min_responses = 3 where id = $1', [version]);
    assert.equal(edited?.code, 'ORBRT');
  });

  test('a run cannot be marked released without computed results', async () => {
    const refused = await failure(`update app.cycles set results_released = true where id = $1`, [open.cycleId]);
    assert.equal(refused?.code, '23514');
  });
});

describe('the computation fails closed', () => {
  test('if a table check refuses a row, the run is FAILED with a reference, nothing is stored, and the fault is recorded without any answer', async () => {
    const c = cases().find((each) => each.name === 'engine-cycle-a')!;
    const loaded = await load(s.ws, c);
    // A fault planted in the arithmetic: every list of ratings now "has" a count that disagrees.
    const original = (await one(`select pg_get_functiondef('app.rating_figures(int[],int,int,int)'::regprocedure) as def`)).def;
    await sql(original.replace(`|| cardinality(array_positions(ratings, v_value)) || '}'`, `|| 0 || '}'`));
    try {
      const closed = await ok(s.owner, 'close_cycle', { ws: s.ws.id, cycle_id: loaded.cycleId });
      assert.equal(closed.resultsStatus, 'FAILED');
      const state = await ok(s.owner, 'cycle_reports', { ws: s.ws.id, cycle_id: loaded.cycleId });
      assert.match(state.resultsFailureReason, /^The computation stopped because of an unexpected error\. Quote reference [0-9a-f]{8}\.$/);
      assert.equal(state.resultsComputedAt, null);
      const rows = await one(
        `select (select count(*) from app.result_groups where cycle_id = $1) as groups,
                (select count(*) from app.result_cells where cycle_id = $1) as cells`, [loaded.cycleId],
      );
      assert.deepEqual(rows, { groups: 0, cells: 0 });
      const fault = await one(`select sqlstate, message from app.faults where function_name = 'compute_results' order by at desc limit 1`);
      assert.equal(fault.sqlstate, 'ORBRC');
      assert.match(fault.message, /do not add up/);
      for (const comment of ['More notice', 'Keep the weekly', 'delegate']) {
        assert.ok(!fault.message.includes(comment));
      }
    } finally {
      await sql(original);
      await sql(`delete from app.faults where function_name = 'compute_results'`);
    }
    // Put right, the same run computes.
    const again = await ok(s.owner, 'recompute_results', { ws: s.ws.id, cycle_id: loaded.cycleId });
    assert.equal(again.resultsStatus, 'COMPUTED');
  });
});
