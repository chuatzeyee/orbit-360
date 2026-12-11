// The state machine of a run: readiness, activation with its reservation,
// the frozen reviewer set, closing, deleting, and what each does to the bytes.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, sql, withPlan, withSettings } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused } from './helpers/expect.ts';
import { activate, answer, cycleBody, review, scene } from './helpers/domain.ts';
import { member, suite } from './helpers/world.ts';

suite();

const usage = (ws: string) => one('select used_bytes, reserved_bytes from app.workspace_usage where workspace_id = $1', [ws]);
const at = (s: any) => ({ ws: s.ws.id, cycle_id: s.cycleId });

describe('cycle_readiness', () => {
  test('a run that can start, with the bytes its start would set aside', async () => {
    const s = await scene({ label: 'ready', until: 'DRAFT' });
    const r = await ok(s.owner, 'cycle_readiness', at(s));
    assert.equal(r.canActivate, true);
    assert.deepEqual(r.blockers, { hasNoAssignments: false, endDateHasPassed: false, invalidAssignments: [], missing: [] });
    assert.deepEqual(r.smallGroups, []);
    assert.deepEqual([r.raterCount, r.rateeCount, r.assignmentCount], [5, 1, 5]);
    // 5 assignments x (450 + 350 + 4 x 220 + options (42 + 2 + 3 x 40) + 2 x 3000) + 1 x 4 x 4 x 400 + 1 x 4 x 150
    // + 1 x 4 groups x the counts of a group's cells (a scale of five: 2 + 5 x 26; two choices of three: 2 + 3 x 70 each)
    assert.equal(r.storage.reserveBytes, 5 * (450 + 350 + 880 + 164 + 6000) + 6400 + 600 + 4 * (132 + 212 + 212));
    assert.equal(r.storage.fits, true);
  });

  test('blockers, small groups and warnings', async () => {
    const s = await scene({ label: 'blocked', until: 'DRAFT', peers: 2, cycle: { startDate: '2099-01-01', endDate: '2099-02-01' } });
    let r = await ok(s.owner, 'cycle_readiness', at(s));
    assert.equal(r.warnings.isBeforeStartDate, true);
    assert.deepEqual(r.smallGroups.map((g: any) => [g.ratee.id, g.raterGroupType, g.assignedCount, g.minimum]), [[s.ratee.personId, 'PEER', 2, 3]]);
    assert.equal(r.canActivate, true, 'a small group is confirmed, not a blocker');

    await ok(s.owner, 'set_cycle_ratees', { ...at(s), people: JSON.stringify([s.ratee.personId, s.boss.personId]) });
    await ok(s.owner, 'deactivate_person', { ws: s.ws.id, person_id: s.peers[0].personId });
    await ok(s.owner, 'update_person', {
      ws: s.ws.id, person_id: s.ratee.personId,
      body: JSON.stringify({ expectedUpdatedAt: (await ok(s.owner, 'person', { ws: s.ws.id, person_id: s.ratee.personId })).updatedAt, managerId: null }),
    });
    await sql(`update app.cycles set start_date = current_date - 10, end_date = current_date - 1 where id = $1`, [s.cycleId]);
    r = await ok(s.owner, 'cycle_readiness', at(s));
    assert.equal(r.canActivate, false);
    assert.equal(r.blockers.endDateHasPassed, true);
    const reasons = Object.fromEntries(r.blockers.invalidAssignments.map((f: any) => [f.assignment.id, f.reasons]));
    assert.deepEqual(reasons, { [s.assignment.peer0]: ['RATER_DEACTIVATED'], [s.assignment.boss]: ['RELATIONSHIP_NOT_HELD'] });
    assert.deepEqual(r.warnings.rateesWithoutAssignments.map((p: any) => p.id), [s.boss.personId]);
    const details = await refused(s.owner, 'activate_cycle', at(s), 'CYCLE_NOT_READY');
    assert.equal(details.readiness.canActivate, false);
  });
});

describe('activate_cycle', () => {
  test('starts the run, sets the reservation aside, records it', async () => {
    const s = await scene({ label: 'start', until: 'DRAFT' });
    const before_ = await usage(s.ws.id);
    const reserve = (await ok(s.owner, 'cycle_readiness', at(s))).storage.reserveBytes;
    const started = await activate(s);
    assert.equal(started.status, 'ACTIVE');
    assert.equal(started.activatedBy.id, s.owner.personId);
    assert.equal(started.reservedBytes, reserve);
    const after_ = await usage(s.ws.id);
    assert.equal(after_.reserved_bytes - before_.reserved_bytes, reserve);
    const audit = await lastAudit(s.ws.id);
    assert.equal(audit.action, 'CYCLE_ACTIVATED');
    assert.equal(audit.facts.reservedBytes, reserve);
    await assertCounted(s.ws.id);
    const again = await refused(s.owner, 'activate_cycle', at(s), 'CYCLE_TRANSITION_NOT_ALLOWED');
    assert.deepEqual(again, { status: 'ACTIVE' });
  });

  test('needs reviewees, assignments, and every small group confirmed', async () => {
    const s = await scene({ label: 'confirm', until: 'DRAFT', peers: 2 });
    const small = await refused(s.owner, 'activate_cycle', at(s), 'CYCLE_SMALL_GROUPS_NOT_CONFIRMED');
    assert.equal(small.smallGroups.length, 1);
    await refused(s.owner, 'activate_cycle', { ...at(s), confirmed: JSON.stringify([{ rateeId: s.boss.personId, raterGroupType: 'PEER' }]) }, 'CYCLE_SMALL_GROUPS_NOT_CONFIRMED');
    await refused(s.owner, 'activate_cycle', { ...at(s), confirmed: '{}' }, 'VALIDATION_FAILED');
    const bare = await ok(s.owner, 'create_cycle', { ws: s.ws.id, body: JSON.stringify(cycleBody(s.survey.versionId)) });
    await refused(s.owner, 'activate_cycle', { ws: s.ws.id, cycle_id: bare.id }, 'CYCLE_HAS_NO_RATEES');
    await ok(s.owner, 'set_cycle_ratees', { ws: s.ws.id, cycle_id: bare.id, people: JSON.stringify([s.ratee.personId]) });
    const none = await refused(s.owner, 'activate_cycle', { ws: s.ws.id, cycle_id: bare.id }, 'CYCLE_NOT_READY');
    assert.equal(none.readiness.blockers.hasNoAssignments, true);
    assert.equal((await activate(s)).status, 'ACTIVE');
    assert.equal((await lastAudit(s.ws.id)).facts.confirmedSmallGroups, 1);
  });

  test('is refused when the reservation does not fit the budget, or the platform has no room to promise', async () => {
    const s = await scene({ label: 'nofit', until: 'DRAFT' });
    const before_ = await usage(s.ws.id);
    await withPlan({ budget_bytes: before_.used_bytes + 30000 }, async () => {
      const details = await refused(s.owner, 'activate_cycle', at(s), 'QUOTA_EXCEEDED');
      assert.equal(details.limit, 'workspaceBytes');
      assert.equal(details.needed, 5 * 7844 + 7000 + 4 * 556);
      assert.equal((await ok(s.owner, 'cycle_readiness', at(s))).storage.fits, false);
    });
    await withSettings({ db_base_mb: 430 }, async () => {
      await refused(s.owner, 'activate_cycle', at(s), 'PLATFORM_FULL');
    });
    assert.deepEqual(await usage(s.ws.id), before_);
    assert.equal((await ok(s.owner, 'cycle', at(s))).status, 'DRAFT');
  });
});

describe('once a run has started', () => {
  test('its reviewees, assignments and template are frozen', async () => {
    const s = await scene({ label: 'frozen' });
    const extra = await member(s.ws, 'STAFF');
    const not = { status: 'ACTIVE' };
    assert.deepEqual(await refused(s.owner, 'set_cycle_ratees', { ...at(s), people: '[]' }, 'CYCLE_NOT_DRAFT'), not);
    assert.deepEqual(await refused(
      s.owner, 'add_assignments',
      { ...at(s), assignment_rows: JSON.stringify([{ raterId: extra.personId, rateeId: s.ratee.personId, raterGroupType: 'PEER' }]) }, 'CYCLE_NOT_DRAFT',
    ), not);
    assert.deepEqual(await refused(s.owner, 'remove_assignment', { ...at(s), assignment_id: s.assignment.peer0 }, 'CYCLE_NOT_DRAFT'), not);
    const standard = await one('select id from app.report_template_versions where workspace_id is null');
    await refused(s.owner, 'bind_template', { ...at(s), version_id: standard.id }, 'CYCLE_REPORT_TEMPLATE_FROZEN');
    assert.equal((await ok(s.owner, 'cycle_template', at(s))).isFrozen, true);
    await refused(s.owner, 'delete_cycle', { ...at(s), confirm_name: (await ok(s.owner, 'cycle', at(s))).name }, 'CYCLE_TRANSITION_NOT_ALLOWED');
    await ok(s.owner, 'close_cycle', at(s));
    await refused(s.owner, 'set_cycle_ratees', { ...at(s), people: '[]' }, 'CYCLE_NOT_DRAFT');
    await refused(s.owner, 'remove_assignment', { ...at(s), assignment_id: s.assignment.peer0 }, 'CYCLE_NOT_DRAFT');
    assert.equal((await sql('select 1 from app.assignments where cycle_id = $1', [s.cycleId])).length, 5);
  });
});

describe('close_cycle', () => {
  test('closes, records each manager, drops what was not submitted, and turns the reservation into what was written', async () => {
    const s = await scene({ label: 'close' });
    await review(s, s.ratee, s.assignment.self, 'My own view.');
    await review(s, s.peers[0], s.assignment.peer0, 'Submitted comment.');
    await review(s, s.peers[1], s.assignment.peer1, 'Never submitted.', false);
    const mid = await usage(s.ws.id);
    await assertCounted(s.ws.id);
    const closed = await ok(s.owner, 'close_cycle', at(s));
    assert.deepEqual([closed.status, closed.resultsStatus, closed.resultsReleased, closed.reservedBytes], ['CLOSED', 'COMPUTED', false, 0]);
    assert.equal(closed.closedBy.id, s.owner.personId);
    const audit = await lastAudit(s.ws.id);
    assert.equal(audit.action, 'CYCLE_CLOSED');
    assert.deepEqual(audit.facts, { assignments: 5, submitted: 2 });
    const end = await usage(s.ws.id);
    assert.equal(end.reserved_bytes, 0);
    // The self-review is shown whole and counts as what it is. The one peer's review is of a
    // withheld group and counts as the run's flat rate, whatever was written in it: four
    // questions, the two option lists full, the whole allowance of comments.
    const flat = (await one('select review_flat_bytes as bytes from app.cycles where id = $1', [s.cycleId])).bytes;
    assert.equal(flat, 4 * 220 + 42 + (2 + 3 * 40) + 3000);
    const answers = 2 * 220 + 'My own view.'.length + flat;
    // The results are counted with the run: three group rows and the four cells of the self group.
    const results = (await one('select app.result_bytes($1) as bytes', [s.cycleId])).bytes;
    assert.ok(results >= 3 * 150 + 4 * 400, `the results count ${results} bytes`);
    assert.equal(end.used_bytes - mid.used_bytes, answers + 350 + JSON.stringify(audit.facts).length + 3 + results);
    await assertCounted(s.ws.id);
    const left = await sql(
      `select a.status, count(r.*) as answers from app.assignments a left join app.responses r on r.assignment_id = a.id
       where a.cycle_id = $1 group by a.id, a.status order by a.status, answers`, [s.cycleId],
    );
    assert.deepEqual(left.map((row) => [row.status, row.answers]), [['IN_PROGRESS', 0], ['PENDING', 0], ['PENDING', 0], ['SUBMITTED', 2], ['SUBMITTED', 2]]);
    const ratee = await one('select manager_at_close from app.cycle_ratees where cycle_id = $1', [s.cycleId]);
    assert.equal(ratee.manager_at_close, s.boss.personId);
    assert.deepEqual(await refused(s.owner, 'close_cycle', at(s), 'CYCLE_TRANSITION_NOT_ALLOWED'), { status: 'CLOSED' });
    assert.deepEqual(await refused(s.owner, 'activate_cycle', at(s), 'CYCLE_TRANSITION_NOT_ALLOWED'), { status: 'CLOSED' });
  });

  test('a draft cannot be closed; closing and answering are never refused for bytes', async () => {
    const draft = await scene({ label: 'close-draft', until: 'DRAFT' });
    assert.deepEqual(await refused(draft.owner, 'close_cycle', at(draft), 'CYCLE_TRANSITION_NOT_ALLOWED'), { status: 'DRAFT' });
    const s = await scene({ label: 'close-full' });
    await withPlan({ budget_bytes: 1000 }, async () => {
      await withSettings({ db_bytes: 500 * 1048576 }, async () => {
        await review(s, s.peers[0], s.assignment.peer0, 'Still room for what was promised.');
        await refused(s.owner, 'create_survey', { ws: s.ws.id, body: '{"title":"No room"}' }, 'PLATFORM_FULL');
        assert.equal((await ok(s.owner, 'close_cycle', at(s))).status, 'CLOSED');
      });
      await refused(s.owner, 'create_survey', { ws: s.ws.id, body: '{"title":"No room"}' }, 'QUOTA_EXCEEDED');
      const name = (await ok(s.owner, 'cycle', at(s))).name;
      await ok(s.owner, 'delete_cycle', { ...at(s), confirm_name: name });
    });
    await assertCounted(s.ws.id);
  });
});

describe('delete_cycle', () => {
  test('gives back every byte of a closed run, answers included, and frees an open place', async () => {
    const s = await scene({ label: 'delete', until: 'DRAFT' });
    const empty = await usage(s.ws.id);
    const detail = await ok(s.owner, 'cycle', at(s));
    await activate(s);
    await review(s, s.peers[0], s.assignment.peer0);
    await ok(s.owner, 'close_cycle', at(s));
    const out = await ok(s.owner, 'delete_cycle', { ...at(s), confirm_name: detail.name });
    // The results of the run go with it: three group rows, and no cell, since one peer alone answered.
    // The one review is of a withheld group: it counts as the flat rate, not as what was written.
    const flat = 4 * 220 + 42 + (2 + 3 * 40) + 3000;
    assert.equal(out.bytesGivenBack, 1200 + 3 * 150 + 250 + 5 * 450 + flat + 3 * 150);
    const audit = await lastAudit(s.ws.id);
    assert.equal(audit.action, 'CYCLE_DELETED');
    assert.equal(audit.facts.status, 'CLOSED');
    for (const table of ['cycles', 'cycle_rater_groups', 'cycle_ratees', 'assignments', 'responses']) {
      assert.equal((await sql(`select 1 from app.${table} where workspace_id = $1`, [s.ws.id])).length, 0, table);
    }
    await assertCounted(s.ws.id);
    const end = await usage(s.ws.id);
    assert.ok(end.used_bytes < empty.used_bytes + 3000, 'only audit rows remain of the run');
    assert.equal(end.reserved_bytes, 0);
    await refused(s.owner, 'cycle', at(s), 'NOT_FOUND');
  });
});
