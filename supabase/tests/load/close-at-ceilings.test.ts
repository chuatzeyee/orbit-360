// The time of closing a run, which is when the results are computed, against
// the two limits that matter: the design's two seconds at the plan's
// ceilings, and the eight seconds after which the hosted database cancels a
// call. Every timed call goes through the Data API as a signed-in person, so
// the role's own statement limit applies as it does when hosted.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, sql, withPlan } from '../helpers/db.ts';
import { assertCounted, ok } from '../helpers/expect.ts';
import { storedResults, synthetic } from '../helpers/results.ts';
import { suite, workspace, type Workspace } from '../helpers/world.ts';

suite();

let A: Workspace;
const timed = async <T>(label: string, most: number, body: () => Promise<T>): Promise<T> => {
  const from = performance.now();
  const out = await body();
  const took = performance.now() - from;
  console.log(`      ${label}: ${took.toFixed(0)} ms`);
  assert.ok(took < most, `${label} took ${took.toFixed(0)} ms, over ${most} ms`);
  return out;
};
const resultDisk = async () =>
  (await one(`select pg_total_relation_size('app.result_groups') + pg_total_relation_size('app.result_cells') as bytes`)).bytes;

before(async () => {
  A = await workspace('close-load');
});

describe('closing at the ceilings of the free plan', () => {
  test('40 reviewees, 320 assignments, 60 questions: close, read, export and recompute each under 2 s; the disk within 1.3 of the charge', async () => {
    const limit = await one(`select current_setting('statement_timeout') as own, (select rolconfig::text from pg_roles where rolname = 'authenticated') as role`);
    assert.match(limit.role, /statement_timeout=8s/, 'the signed-in role is cancelled at eight seconds here as it is when hosted');
    await sql('vacuum app.result_groups, app.result_cells');
    const disk = await resultDisk();
    // Every ceiling at once is more than the free plan's storage holds, and
    // activation refuses such a run (load/ceilings.test.ts): the storage is
    // loosened here, because this test is about time.
    await withPlan({ budget_bytes: 1000000000 }, async () => {
    const run = await synthetic(A, 40, 60);
    assert.equal(run.answers, 19200);
    const at = { ws: A.id, cycle_id: run.cycleId };
    const closed = await timed('close_cycle at the ceilings (19,200 answers)', 2000, () => ok(A.owner, 'close_cycle', at));
    assert.equal(closed.resultsStatus, 'COMPUTED');
    const rows = await one(
      `select (select count(*) from app.result_groups where cycle_id = $1) as groups,
              (select count(*) from app.result_cells where cycle_id = $1) as cells,
              (select count(*) from app.result_cells where cycle_id = $1 and withheld) as withheld`, [run.cycleId],
    );
    assert.deepEqual(rows, { groups: 160, cells: 9600, withheld: 0 });
    await assertCounted(A.id);
    // What the results take on disk against what they were charged, before
    // anything is recomputed: a recomputation writes the rows again, and the
    // room of the old ones is the database's to reuse only once it has vacuumed.
    await sql('vacuum app.result_groups, app.result_cells');
    const grown = (await resultDisk()) - disk;
    const charged = (await one('select app.result_bytes($1) as bytes', [run.cycleId])).bytes;
    const reserved = (await one(
      `select 40 * 60 * 4 * app.cost('result_cell') + 40 * 4 * app.cost('result_group')
              + 40 * 4 * app.version_counts_bytes(v.canonical_text)
              + 320 * (select assignment_text_bytes from app.plans where code = 'free') as bytes
       from app.cycles c join app.survey_versions v on v.id = c.survey_version_id where c.id = $1`, [run.cycleId],
    )).bytes;
    console.log(`      results: ${charged} bytes charged, ${grown} bytes of disk, factor ${(grown / charged).toFixed(2)}; set aside for them at activation ${reserved}`);
    assert.ok(grown / charged <= 1.3, `the disk grew ${(grown / charged).toFixed(2)} times the charge`);
    assert.ok(charged <= reserved, 'what activation sets aside for results covers what they count');
    const report = await timed('report_cells', 2000, () => ok(A.owner, 'report_cells', { ...at, ratee_id: run.ratees[0] }));
    assert.equal(report.results.cells.length, 240);
    const all = await timed('cycle_export_rows, every reviewee', 2000, () => ok(A.owner, 'cycle_export_rows', at));
    assert.equal(all.reports.length, 40);
    await timed('cycle_report_ratees', 2000, () => ok(A.owner, 'cycle_report_ratees', at));
    const first = await storedResults(run.cycleId);
    await timed('recompute_results', 2000, () => ok(A.owner, 'recompute_results', at));
    assert.equal(await storedResults(run.cycleId), first);
    await timed('export_workspace', 2000, () => ok(A.owner, 'export_workspace', { ws: A.id }));

    await timed('delete_cycle', 2000, () => ok(A.owner, 'delete_cycle', { ...at, confirm_name: closed.name }));
    await assertCounted(A.id);
    });
  });
});

describe('far past the ceilings', () => {
  test('300 reviewees with 8 reviewers each on 60 questions (144,000 answers): the close fits the eight-second limit', async () => {
    const run = await synthetic(A, 300, 60);
    assert.equal(run.assignments, 2400);
    assert.equal(run.answers, 144000);
    const at = { ws: A.id, cycle_id: run.cycleId };
    const closed = await timed('close_cycle, 300 reviewees x 8 reviewers x 60 questions', 8000, () => ok(A.owner, 'close_cycle', at));
    assert.equal(closed.resultsStatus, 'COMPUTED');
    const rows = await one(
      `select (select count(*) from app.result_groups where cycle_id = $1) as groups,
              (select count(*) from app.result_cells where cycle_id = $1) as cells`, [run.cycleId],
    );
    assert.deepEqual(rows, { groups: 1200, cells: 72000 });
    await timed('recompute_results', 8000, () => ok(A.owner, 'recompute_results', at));
    await timed('report_cells', 2000, () => ok(A.owner, 'report_cells', { ...at, ratee_id: run.ratees[150] }));
    await timed('cycle_report_ratees, 200 of 300', 2000, () => ok(A.owner, 'cycle_report_ratees', { ...at, filter: '{"pageSize":200}' }));
    await assertCounted(A.id);
    await timed('delete_cycle', 8000, () => ok(A.owner, 'delete_cycle', { ...at, confirm_name: closed.name }));
  });
});
