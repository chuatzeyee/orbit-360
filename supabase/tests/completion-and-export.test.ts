// Completion counts for administrators, the administrators' home, and the
// export of a workspace for its owners.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { withPlan, withRealRates, resetRates } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused, stopped } from './helpers/expect.ts';
import { review, scene, seen, type Scene } from './helpers/domain.ts';
import { invite, member, suite } from './helpers/world.ts';

suite();

let s: Scene;
before(async () => {
  s = await scene({ label: 'counts' });
  await review(s, s.ratee, s.assignment.self, 'My own words, mine to export.');
  await review(s, s.peers[0], s.assignment.peer0, 'A peer comment nobody exports.');
  await review(s, s.peers[1], s.assignment.peer1, 'Unfinished.', false);
});

describe('cycle_completion', () => {
  test('counts in all, by group, by reviewee and by reviewer, and nothing else', async () => {
    const pending = await invite(s.ws, 'STAFF');
    const c = await ok(s.owner, 'cycle_completion', { ws: s.ws.id, cycle_id: s.cycleId });
    assert.deepEqual(c.totals, { assigned: 5, submitted: 2, inProgress: 1, pending: 2 });
    assert.deepEqual(c.groups, [
      { raterGroupType: 'SELF', assigned: 1, submitted: 1 },
      { raterGroupType: 'MANAGER', assigned: 1, submitted: 0 },
      { raterGroupType: 'PEER', assigned: 3, submitted: 1 },
    ]);
    assert.deepEqual(c.ratees.map((r: any) => [r.ratee.id, r.assigned, r.submitted]), [[s.ratee.personId, 5, 2]]);
    assert.equal(c.raters.length, 5);
    assert.ok(!c.raters.some((r: any) => r.rater.id === pending.id), 'someone with no review is not listed');
    assert.ok(c.raters.every((r: any) => r.hasAccepted === true && r.assigned === 1));
    assert.equal(c.cycle.status, 'ACTIVE');
    const text = JSON.stringify(c);
    for (const secret of ['Unfinished', 'peer comment', 'answerer', s.peers[0].sub, s.peers[0].userId]) {
      assert.ok(!text.includes(secret), secret);
    }
    await refused(await member(s.ws, 'MANAGER'), 'cycle_completion', { ws: s.ws.id, cycle_id: s.cycleId }, 'FORBIDDEN');
  });
});

describe('admin_home', () => {
  test('counts and dates only', async () => {
    const home = await ok(s.owner, 'admin_home', { ws: s.ws.id });
    assert.deepEqual(Object.keys(home).sort(), ['cycles', 'openDataRequests', 'overdueDataRequests', 'people', 'storage', 'surveys', 'today']);
    assert.equal(home.people.total, home.people.active);
    assert.ok(home.people.pending >= 1);
    assert.deepEqual(home.surveys, { total: 1, published: 1, withDraft: 0 });
    assert.deepEqual(home.cycles.map((c: any) => [c.id, c.status, c.assignmentCount, c.submittedAssignmentCount]), [[s.cycleId, 'ACTIVE', 5, 2]]);
    assert.ok(home.storage.reservedBytes > 0 && home.storage.usedBytes > 0);
    assert.equal(home.storage.budgetBytes, 8000000);
  });
});

describe('export_workspace', () => {
  test('one document with everything the workspace entered, and nobody\'s answers but the caller\'s own', async () => {
    const ownerAsReviewer = await scene({ label: 'export' });
    const t = ownerAsReviewer;
    // The owner is a reviewer too: add them as a peer in a second run.
    const run2 = await ok(t.owner, 'create_cycle', {
      ws: t.ws.id, body: JSON.stringify({ name: 'Second', surveyVersionId: t.survey.versionId, startDate: '2026-12-01', endDate: '2099-01-01', raterGroups: ['PEER'], purpose: 'APPRAISAL' }),
    });
    await ok(t.owner, 'set_cycle_ratees', { ws: t.ws.id, cycle_id: run2.id, people: JSON.stringify([t.ratee.personId]) });
    const rows = [t.owner, ...t.peers].map((p) => ({ raterId: p.personId, rateeId: t.ratee.personId, raterGroupType: 'PEER' }));
    const added = await ok(t.owner, 'add_assignments', { ws: t.ws.id, cycle_id: run2.id, assignment_rows: JSON.stringify(rows) });
    const second: Scene = { ...t, cycleId: run2.id };
    await ok(t.owner, 'activate_cycle', { ws: t.ws.id, cycle_id: run2.id });
    await seen(run2.id);
    await review(second, t.owner, added.assignmentIds[0], 'The owner\'s own answer.');
    await review(second, t.peers[0], added.assignmentIds[1], 'A peer\'s secret answer.');
    await review(t, t.peers[1], t.assignment.peer1, 'Another secret answer.', false);

    const doc = await ok(t.owner, 'export_workspace', { ws: t.ws.id });
    assert.deepEqual([doc.format, doc.formatVersion, doc.workspace.id], ['orbit-workspace-export', 1, t.ws.id]);
    assert.equal(doc.people.length, 6);
    assert.equal(doc.surveys[0].versions[0].canonicalText, t.survey.canonicalText);
    assert.equal(doc.cycles.length, 2);
    assert.deepEqual(doc.cycles.map((c: any) => c.assignments.length).sort(), [4, 5]);
    assert.deepEqual(Object.keys(doc.cycles[0].assignments[0]).sort(), ['id', 'rateeId', 'raterGroupType', 'raterId', 'status', 'submittedAt']);
    assert.equal(doc.audit.at(-1).action, 'WORKSPACE_EXPORTED', 'the trail ends with this export');
    assert.deepEqual(doc.audit.map((row: any) => row.seq), doc.audit.map((_: any, at: number) => at + 1));
    assert.equal((await lastAudit(t.ws.id)).action, 'WORKSPACE_EXPORTED');
    assert.equal(doc.myAnswers.length, 1);
    assert.equal(doc.myAnswers[0].answers.find((a: any) => a.textValue).textValue, 'The owner\'s own answer.');
    const text = JSON.stringify(doc);
    for (const secret of ['secret answer', 'answerer', 'google', 'userId', 'textBytes', 'openedAt', t.peers[0].sub, t.peers[0].userId, t.owner.sub, t.owner.userId]) {
      assert.ok(!text.includes(secret), `the export holds ${secret}`);
    }
    await assertCounted(t.ws.id);
  });

  test('is for super administrators, works in a full workspace, and is limited to five a day', async () => {
    const hr = await member(s.ws, 'HR_ADMIN');
    await refused(hr, 'export_workspace', { ws: s.ws.id }, 'FORBIDDEN');
    await withPlan({ budget_bytes: 1 }, async () => {
      await ok(s.owner, 'export_workspace', { ws: s.ws.id });
    });
    await resetRates();
    await withRealRates(async () => {
      for (let at = 0; at < 5; at += 1) {
        await ok(s.owner, 'export_workspace', { ws: s.ws.id });
      }
      await stopped(s.owner, 'export_workspace', { ws: s.ws.id }, 429);
    });
    await resetRates();
    await assertCounted(s.ws.id);
  });
});
