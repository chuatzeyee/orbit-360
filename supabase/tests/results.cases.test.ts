// The shared named cases: every case of tools/db/cases is loaded, its run is
// closed by the real function, and what the database stored and what the one
// door returns are compared with what the ENGINE made of the same case, cell
// for cell. The cases are written by running the engine
// (tools/db/emit-cases.mjs); the first test fails if they are stale.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, sql } from './helpers/db.ts';
import { assertCounted, ok } from './helpers/expect.ts';
import {
  cases, expectedWords, inCaseWords, load, storedResults, type Case, type Loaded,
} from './helpers/results.ts';
import { suite, workspace, type Workspace } from './helpers/world.ts';
import { stale } from '../../tools/db/emit-cases.mjs';

suite();

const ALL = cases();
let A: Workspace;

before(async () => {
  A = await workspace('cases');
});

describe('the cases are the engine\'s', () => {
  test('the files of tools/db/cases are what running the engine gives now', async () => {
    assert.deepEqual(await stale(), []);
  });

  test('there are at least forty, and every boundary is among them', () => {
    assert.ok(ALL.length >= 40, `${ALL.length} cases`);
    const names = ALL.map((c) => c.name);
    for (const name of [
      'group-of-2-at-minimum-3', 'group-of-3-at-minimum-3', 'group-of-4-at-minimum-3',
      'group-of-4-at-minimum-5', 'group-of-5-at-minimum-5', 'group-of-6-at-minimum-5',
      'rating-answered-by-2-at-minimum-3', 'rating-answered-by-3-at-minimum-3', 'rating-answered-by-4-at-minimum-3',
      'choice-answered-by-2-at-minimum-3', 'comment-answered-by-2-at-minimum-3', 'comment-answered-by-3-at-minimum-3',
      'partial-answers', 'self-only', 'no-manager', 'template-raises-minimum', 'template-below-the-run',
      'empty-submission-not-counted', 'identified-partial-answers', 'mode-tie', 'median-even-count',
      'mcq-option-counts', 'comments-per-group-never-pooled', 'answer-to-unknown-question-excluded',
      'group-nobody-was-assigned-to', 'two-manager-responses', 'largest-run-at-the-ceilings',
    ]) {
      assert.ok(names.includes(name), `the case ${name}`);
    }
    // Two different template minimums at least, and both minimums of a run.
    assert.ok(new Set(ALL.map((c) => c.templateMinimum).filter((m) => m !== null)).size >= 2);
    assert.ok(new Set(ALL.map((c) => c.minimum)).size >= 2);
  });
});

/**
 * The engine counts every stored row that is not an answer. The database keeps
 * that count and returns it to nobody; what administrators read is the part
 * that lies in shown groups, so that it says nothing of a withheld one.
 */
async function excludedAsTheEngine(cycleId: string, c: Case, state: any): Promise<void> {
  const stored = await one(
    'select results_excluded_answer_count as every, results_excluded_shown_count as shown from app.cycles where id = $1',
    [cycleId],
  );
  assert.equal(stored.every, c.expected.excluded);
  assert.equal(state.excludedAnswerCount, stored.shown);
  if (c.expected.excluded !== null) {
    assert.ok(stored.shown <= c.expected.excluded);
  }
}

async function closeAndCompare(c: Case): Promise<Loaded> {
  const loaded = await load(A, c);
  const at = { ws: A.id, cycle_id: loaded.cycleId };
  const closed = await ok(A.owner, 'close_cycle', at);
  assert.equal(closed.status, 'CLOSED');
  const state = await ok(A.owner, 'cycle_reports', at);
  assert.equal(state.resultsStatus, c.expected.status, JSON.stringify(state));
  assert.equal(state.resultsFailureReason, c.expected.failureReason);
  await excludedAsTheEngine(loaded.cycleId, c, state);

  if (c.expected.status === 'FAILED') {
    // A computation that fails stores nothing at all.
    assert.equal(await storedResults(loaded.cycleId), '');
    assert.equal(state.resultsComputedAt, null);
    await sql(`delete from app.faults where function_name = 'compute_results'`);
  }
  for (const expected of c.expected.ratees) {
    const report = await ok(A.owner, 'report_cells', { ...at, ratee_id: loaded.id[expected.ratee] });
    const got = inCaseWords(report, loaded);
    const want = expectedWords(expected);
    assert.deepEqual(got.groups, want.groups, `${c.name}: the groups of ${expected.ratee}`);
    assert.deepEqual(got.cells, want.cells, `${c.name}: the cells of ${expected.ratee}`);
    assert.deepEqual(got.markers, want.markers, `${c.name}: what stands in each cell's place for ${expected.ratee}`);
    // The head says who was reviewed and who managed them when the run closed.
    assert.equal(report.head.ratee.displayName, c.people[expected.ratee].displayName);
    const manager = c.people[expected.ratee].manager;
    assert.equal(report.head.recordedManager?.id ?? null, manager ? loaded.id[manager] : null);
  }
  // The tables hold exactly the rows the engine would store, and no other.
  const rows = await one(
    `select (select count(*) from app.result_groups where cycle_id = $1) as groups,
            (select count(*) from app.result_cells where cycle_id = $1) as cells,
            (select count(*) from app.result_groups where cycle_id = $1 and outcome <> 'SHOWN'
               and (response_count is not null or attributed_rater_id is not null)) as counted`,
    [loaded.cycleId],
  );
  assert.equal(rows.groups, c.expected.ratees.reduce((n, r) => n + r.groups.length, 0));
  assert.equal(rows.cells, c.expected.ratees.reduce((n, r) => n + r.cells.length, 0));
  assert.equal(rows.counted, 0, 'a group that is not shown keeps no count and no name');
  await assertCounted(A.id);
  return loaded;
}

describe('every case: close the run, read the door, compare with the engine', () => {
  for (const c of ALL.filter((each) => each.name !== 'largest-run-at-the-ceilings')) {
    test(`${c.name}: ${c.about}`, async () => {
      const loaded = await closeAndCompare(c);
      // Computing again reads the same frozen answers and writes the same rows, byte for byte.
      const first = await storedResults(loaded.cycleId);
      const again = await ok(A.owner, 'recompute_results', { ws: A.id, cycle_id: loaded.cycleId });
      assert.equal(again.resultsStatus, c.expected.status);
      assert.equal(await storedResults(loaded.cycleId), first, 'recompute-is-identical');
      if (c.expected.status === 'FAILED') {
        await sql(`delete from app.faults where function_name = 'compute_results'`);
      }
      await assertCounted(A.id);
    });
  }

  test('largest-run-at-the-ceilings: 40 reviewees, 400 assignments, every cell equal; its close is timed', async () => {
    const c = ALL.find((each) => each.name === 'largest-run-at-the-ceilings')!;
    assert.equal(c.ratees.length, 40);
    assert.equal(c.assignments.length, 400);
    const loaded = await load(A, c);
    const at = { ws: A.id, cycle_id: loaded.cycleId };
    const from = performance.now();
    await ok(A.owner, 'close_cycle', at);
    const took = performance.now() - from;
    console.log(`      close of the largest case (40 reviewees, 400 assignments, 12 questions): ${took.toFixed(0)} ms`);
    assert.ok(took < 2000, `close_cycle took ${took.toFixed(0)} ms`);
    let cells = 0;
    for (const expected of c.expected.ratees) {
      const report = await ok(A.owner, 'report_cells', { ...at, ratee_id: loaded.id[expected.ratee] });
      const got = inCaseWords(report, loaded);
      const want = expectedWords(expected);
      assert.deepEqual(got.groups, want.groups, `the groups of ${expected.ratee}`);
      assert.deepEqual(got.cells, want.cells, `the cells of ${expected.ratee}`);
      assert.deepEqual(got.markers, want.markers);
      cells += want.cells.length;
    }
    assert.ok(cells > 1000, `${cells} cells compared`);
    const state = await ok(A.owner, 'cycle_reports', at);
    await excludedAsTheEngine(loaded.cycleId, c, state);
    const first = await storedResults(loaded.cycleId);
    await ok(A.owner, 'recompute_results', at);
    assert.equal(await storedResults(loaded.cycleId), first);
    await assertCounted(A.id);
  });
});
