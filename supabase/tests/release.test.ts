// Closing computes; releasing opens the reports to the people they are
// about; withdrawing closes them again; recomputing gives the same rows.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, sql } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused } from './helpers/expect.ts';
import { review, scene, type Scene } from './helpers/domain.ts';
import { storedResults } from './helpers/results.ts';
import { member, suite } from './helpers/world.ts';

suite();

/** A run in which the reviewee, the manager and every peer answered. */
async function answered(label: string, peers = 3): Promise<Scene> {
  const s = await scene({ label, peers });
  await review(s, s.ratee, s.assignment.self, 'Mine.');
  await review(s, s.boss, s.assignment.boss, 'From the manager.');
  for (const [at, peer] of s.peers.entries()) {
    await review(s, peer, s.assignment[`peer${at}`], `Peer ${at}.`);
  }
  return s;
}

describe('closing a run computes its results', () => {
  test('close_cycle answers COMPUTED and stores the rows; before it, nothing of a result exists', async () => {
    const s = await answered('rel-close');
    const at = { ws: s.ws.id, cycle_id: s.cycleId };
    assert.equal(await storedResults(s.cycleId), '');
    const before = await ok(s.owner, 'cycle_reports', at);
    assert.equal(before.resultsStatus, null);
    assert.equal(before.canRecompute, false);
    const closed = await ok(s.owner, 'close_cycle', at);
    assert.equal(closed.resultsStatus, 'COMPUTED');
    assert.equal(closed.resultsReleased, false);
    assert.ok(closed.resultsComputedAt);
    const state = await ok(s.owner, 'cycle_reports', at);
    assert.deepEqual(
      { ...state, closedAt: null, resultsComputedAt: null },
      {
        cycleId: s.cycleId, cycleName: closed.name, cycleStatus: 'CLOSED', closedAt: null, rateeCount: 1,
        resultsStatus: 'COMPUTED', resultsComputedAt: null, resultsFailureReason: null,
        excludedAnswerCount: 0, resultsReleased: false, canRecompute: true,
      },
    );
    const rows = await one(
      `select (select count(*) from app.result_groups where cycle_id = $1) as groups,
              (select count(*) from app.result_cells where cycle_id = $1) as cells`, [s.cycleId],
    );
    // Three groups, four questions each.
    assert.deepEqual(rows, { groups: 3, cells: 12 });
    await assertCounted(s.ws.id);
  });

  test('the bytes of the results are charged at close and given back when the run is deleted', async () => {
    const s = await answered('rel-bytes');
    const used = async () => (await one('select used_bytes from app.workspace_usage where workspace_id = $1', [s.ws.id])).used_bytes;
    const closed = await ok(s.owner, 'close_cycle', { ws: s.ws.id, cycle_id: s.cycleId });
    const results = (await one('select app.result_bytes($1) as bytes', [s.cycleId])).bytes;
    assert.ok(results > 3 * 150 + 12 * 300, `the results count ${results} bytes`);
    await assertCounted(s.ws.id);
    const before = await used();
    const gone = await ok(s.owner, 'delete_cycle', { ws: s.ws.id, cycle_id: s.cycleId, confirm_name: closed.name });
    assert.ok(gone.bytesGivenBack > results);
    assert.ok(await used() < before - results);
    assert.equal(await storedResults(s.cycleId), '');
    await assertCounted(s.ws.id);
  });
});

describe('release_results', () => {
  test('releases a closed run with computed results, once; the audit says who', async () => {
    const s = await answered('rel-once');
    const at = { ws: s.ws.id, cycle_id: s.cycleId };
    await refused(s.owner, 'release_results', at, 'CYCLE_TRANSITION_NOT_ALLOWED');
    await ok(s.owner, 'close_cycle', at);
    const released = await ok(s.owner, 'release_results', at);
    assert.equal(released.resultsReleased, true);
    assert.equal(released.resultsReleaseChangedBy.id, s.owner.personId);
    assert.ok(released.resultsReleaseChangedAt);
    const audit = await lastAudit(s.ws.id);
    assert.equal(audit.action, 'RESULTS_RELEASED');
    assert.equal(audit.entity_id, s.cycleId);
    await refused(s.owner, 'release_results', at, 'CYCLE_RESULTS_ALREADY_RELEASED');
    await refused(s.owner, 'release_results', { ...at, released: true }, 'CYCLE_RESULTS_ALREADY_RELEASED');
    await assertCounted(s.ws.id);
  });

  test('withdrawing takes the reports back, and they can be released again', async () => {
    const s = await answered('rel-back');
    const at = { ws: s.ws.id, cycle_id: s.cycleId };
    await ok(s.owner, 'close_cycle', at);
    await refused(s.owner, 'release_results', { ...at, released: false }, 'CYCLE_RESULTS_NOT_RELEASED');
    await ok(s.owner, 'release_results', at);
    const mine = { ...at, ratee_id: s.ratee.personId };
    await ok(s.ratee, 'report_cells', mine);
    const withdrawn = await ok(s.owner, 'release_results', { ...at, released: false });
    assert.equal(withdrawn.resultsReleased, false);
    assert.equal((await lastAudit(s.ws.id)).action, 'RESULTS_WITHDRAWN');
    await refused(s.ratee, 'report_cells', mine, 'REPORT_NOT_FOUND');
    assert.deepEqual((await ok(s.ratee, 'reports_mine', { ws: s.ws.id })).items, []);
    await ok(s.owner, 'release_results', at);
    await ok(s.ratee, 'report_cells', mine);
    await assertCounted(s.ws.id);
  });

  test('results that are not computed cannot be released, and the refusal says their state', async () => {
    const s = await answered('rel-notready');
    const at = { ws: s.ws.id, cycle_id: s.cycleId };
    await ok(s.owner, 'close_cycle', at);
    // As if the computation had failed.
    await sql(`delete from app.result_groups where cycle_id = $1`, [s.cycleId]);
    await sql(
      `update app.cycles set results_status = 'FAILED', results_computed_at = null,
              results_failure_reason = 'The computation was interrupted by restart. Compute the results again.'
       where id = $1`, [s.cycleId],
    );
    const details = await refused(s.owner, 'release_results', at, 'CYCLE_RESULTS_NOT_READY');
    assert.deepEqual(details, { resultsStatus: 'FAILED' });
    const state = await ok(s.owner, 'cycle_reports', at);
    assert.equal(state.excludedAnswerCount, null);
    assert.match(state.resultsFailureReason, /interrupted by restart/);
    await sql('update app.workspace_usage set used_bytes = app.counted_bytes(workspace_id) where workspace_id = $1', [s.ws.id]);
    // Computing again puts it right, and then it can be released.
    assert.equal((await ok(s.owner, 'recompute_results', at)).resultsStatus, 'COMPUTED');
    await ok(s.owner, 'release_results', at);
    await assertCounted(s.ws.id);
  });

  test('only an administrator of the workspace; an unknown run is unknown', async () => {
    const s = await answered('rel-who');
    const at = { ws: s.ws.id, cycle_id: s.cycleId };
    await ok(s.owner, 'close_cycle', at);
    for (const who of [s.ratee, s.boss, s.peers[0]]) {
      await refused(who, 'release_results', at, 'FORBIDDEN');
      await refused(who, 'recompute_results', at, 'FORBIDDEN');
      await refused(who, 'cycle_reports', at, 'FORBIDDEN');
    }
    const hr = await member(s.ws, 'HR_ADMIN');
    await refused(hr, 'release_results', { ws: s.ws.id, cycle_id: s.ws.id }, 'NOT_FOUND');
    assert.equal((await ok(hr, 'release_results', at)).resultsReleased, true);
    await refused(hr, 'release_results', { ...at, released: null }, 'VALIDATION_FAILED');
  });
});

describe('recompute_results', () => {
  test('writes the same rows again, byte for byte, released or not, and is audited', async () => {
    const s = await answered('rel-again', 4);
    const at = { ws: s.ws.id, cycle_id: s.cycleId };
    await refused(s.owner, 'recompute_results', at, 'RESULTS_NOT_RECOMPUTABLE');
    await ok(s.owner, 'close_cycle', at);
    const first = await storedResults(s.cycleId);
    assert.ok(first.length > 500);
    const again = await ok(s.owner, 'recompute_results', at);
    assert.equal(again.resultsStatus, 'COMPUTED');
    assert.equal(await storedResults(s.cycleId), first);
    assert.equal((await lastAudit(s.ws.id)).action, 'RESULTS_RECOMPUTED');
    await ok(s.owner, 'release_results', at);
    const released = await ok(s.owner, 'recompute_results', at);
    assert.equal(released.resultsReleased, true);
    assert.equal(await storedResults(s.cycleId), first);
    await assertCounted(s.ws.id);
  });

  test('a recomputation that fails withdraws the release: failed results are not results', async () => {
    const s = await answered('rel-fail');
    const at = { ws: s.ws.id, cycle_id: s.cycleId };
    await ok(s.owner, 'close_cycle', at);
    await ok(s.owner, 'release_results', at);
    // A fault planted in the arithmetic: counts that disagree with the number who answered.
    const original = (await one(`select pg_get_functiondef('app.rating_figures(int[],int,int,int)'::regprocedure) as def`)).def;
    await sql(original.replace(`|| cardinality(array_positions(ratings, v_value)) || '}'`, `|| 0 || '}'`));
    try {
      const failed = await ok(s.owner, 'recompute_results', at);
      assert.equal(failed.resultsStatus, 'FAILED');
      assert.equal(failed.resultsReleased, false);
      assert.equal(await storedResults(s.cycleId), '');
      await refused(s.ratee, 'report_cells', { ...at, ratee_id: s.ratee.personId }, 'REPORT_NOT_FOUND');
      const details = await refused(s.owner, 'report_cells', { ...at, ratee_id: s.ratee.personId }, 'REPORT_RESULTS_NOT_READY');
      assert.deepEqual(details, { resultsStatus: 'FAILED' });
      await assertCounted(s.ws.id);
    } finally {
      await sql(original);
      await sql(`delete from app.faults where function_name = 'compute_results'`);
    }
    assert.equal((await ok(s.owner, 'recompute_results', at)).resultsStatus, 'COMPUTED');
    await assertCounted(s.ws.id);
  });
});
