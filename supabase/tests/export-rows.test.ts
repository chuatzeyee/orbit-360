// What administrators can take out: the stored results of a run, for a file,
// and the whole workspace, now with its results. Both hand out the rows the
// reports are made of, already under the minimum, and never an answer.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { withPlan } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused, trail } from './helpers/expect.ts';
import { review, scene, type Scene } from './helpers/domain.ts';
import { member, suite } from './helpers/world.ts';

suite();

let s: Scene;
let at: { ws: string; cycle_id: string };
const HIDDEN = ['Said by the first of two.', 'Said by the second of two.', 'Saved and never submitted.'];

before(async () => {
  s = await scene({ label: 'rows' });
  await review(s, s.ratee, s.assignment.self, 'Mine.');
  await review(s, s.boss, s.assignment.boss, 'From the manager.');
  await review(s, s.peers[0], s.assignment.peer0, HIDDEN[0]);
  await review(s, s.peers[1], s.assignment.peer1, HIDDEN[1]);
  await review(s, s.peers[2], s.assignment.peer2, HIDDEN[2], false);
  at = { ws: s.ws.id, cycle_id: s.cycleId };
});

describe('cycle_export_rows', () => {
  test('refused until the run is closed and computed', async () => {
    const details = await refused(s.owner, 'cycle_export_rows', at, 'EXPORT_CYCLE_NOT_CLOSED');
    assert.deepEqual(details, { cycleStatus: 'ACTIVE' });
    await ok(s.owner, 'close_cycle', at);
  });

  test('every reviewee of the run, each exactly as their report reads, and audited before it returns', async () => {
    const rows = await ok(s.owner, 'cycle_export_rows', at);
    assert.deepEqual(Object.keys(rows).sort(), ['cycle', 'reports', 'settings', 'surveyVersion', 'template']);
    assert.equal(rows.reports.length, 1);
    const report = await ok(s.owner, 'report_cells', { ...at, ratee_id: s.ratee.personId });
    assert.deepEqual(rows.reports[0], { head: report.head, results: report.results });
    assert.deepEqual(rows.settings, report.settings);
    const audit = await lastAudit(s.ws.id);
    assert.equal(audit.action, 'EXPORT_REQUESTED');
    assert.deepEqual(audit.facts, { format: 'CSV', reports: 1 });
    await assertCounted(s.ws.id);
  });

  test('one reviewee alone; a person who was not reviewed is refused, as is one of another workspace', async () => {
    const one = await ok(s.owner, 'cycle_export_rows', { ...at, ratee_id: s.ratee.personId });
    assert.equal(one.reports.length, 1);
    assert.equal((await lastAudit(s.ws.id)).facts.rateeId, s.ratee.personId);
    const other = await scene({ label: 'rows-other', until: 'DRAFT' });
    const before_ = (await trail(s.ws.id)).length;
    await refused(s.owner, 'cycle_export_rows', { ...at, ratee_id: s.boss.personId }, 'EXPORT_RATEE_NOT_IN_CYCLE');
    await refused(s.owner, 'cycle_export_rows', { ...at, ratee_id: other.ratee.personId }, 'EXPORT_RATEE_NOT_IN_CYCLE');
    await refused(s.owner, 'cycle_export_rows', { ws: s.ws.id, cycle_id: other.cycleId }, 'NOT_FOUND');
    assert.equal((await trail(s.ws.id)).length, before_, 'a refused export leaves no audit row');
  });

  test('nothing under the minimum is in it: the two peers\' words and their number are nowhere', async () => {
    const text = JSON.stringify(await ok(s.owner, 'cycle_export_rows', at));
    for (const hidden of HIDDEN) {
      assert.ok(!text.includes(hidden));
    }
    for (const peer of s.peers) {
      assert.ok(!text.includes(peer.personId!));
    }
    assert.ok(text.includes('"outcome":"WITHHELD","responseCount":null'));
  });

  test('administrators only, and still possible when the workspace is full', async () => {
    for (const who of [s.ratee, s.boss, s.peers[0]]) {
      await refused(who, 'cycle_export_rows', at, 'FORBIDDEN');
    }
    const hr = await member(s.ws, 'HR_ADMIN');
    await withPlan({ budget_bytes: 1 }, async () => {
      // The margin is five per cent of one byte: nothing fits, so the audit row is refused.
      await refused(hr, 'cycle_export_rows', at, 'QUOTA_EXCEEDED');
    });
    assert.equal((await ok(hr, 'cycle_export_rows', at)).reports.length, 1);
  });
});

describe('export_workspace with results', () => {
  test('each run carries its stored result rows and nothing under the minimum', async () => {
    const doc = await ok(s.owner, 'export_workspace', { ws: s.ws.id });
    const run = doc.cycles.find((c: any) => c.id === s.cycleId);
    assert.equal(run.resultsStatus, 'COMPUTED');
    assert.equal(run.resultsExcludedAnswerCount, 0);
    assert.equal(run.resultGroups.length, 3);
    const peers = run.resultGroups.find((g: any) => g.raterGroupType === 'PEER');
    assert.deepEqual(peers, {
      rateeId: s.ratee.personId, raterGroupType: 'PEER', outcome: 'WITHHELD',
      responseCount: null, attributedRaterId: null, minimum: 3,
    });
    // Self and manager: four questions each. The peers: none.
    assert.equal(run.resultCells.length, 8);
    assert.ok(run.resultCells.every((c: any) => c.raterGroupType !== 'PEER'));
    const self = run.resultCells.find((c: any) => c.raterGroupType === 'SELF' && c.comments);
    assert.deepEqual(self.comments, ['Mine.']);
    const text = JSON.stringify({ ...doc, myAnswers: [] });
    for (const hidden of HIDDEN) {
      assert.ok(!text.includes(hidden), 'a peer\'s words under the minimum are not in the export');
    }
    await assertCounted(s.ws.id);
  });

  test('a run that is not closed has no result rows', async () => {
    const open = await scene({ label: 'rows-open' });
    await review(open, open.peers[0], open.assignment.peer0, 'In progress.');
    const doc = await ok(open.owner, 'export_workspace', { ws: open.ws.id });
    assert.deepEqual(doc.cycles[0].resultGroups, []);
    assert.deepEqual(doc.cycles[0].resultCells, []);
    assert.ok(!JSON.stringify(doc).includes('In progress.'));
  });
});
