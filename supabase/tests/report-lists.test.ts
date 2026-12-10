// The lists that lead to a report: the reports about me, the reports about
// the people I managed when each run closed, and an administrator's list of a
// run's reviewees. None of them carries a figure.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ok, refused } from './helpers/expect.ts';
import { activate, cycleBody, review, scene, type Scene } from './helpers/domain.ts';
import { member, suite } from './helpers/world.ts';

suite();

let s: Scene;
let second: Scene;
let at: { ws: string; cycle_id: string };

before(async () => {
  s = await scene({ label: 'lists', peers: 2 });
  await review(s, s.ratee, s.assignment.self, 'Mine.');
  await review(s, s.peers[0], s.assignment.peer0, 'One of two.');
  at = { ws: s.ws.id, cycle_id: s.cycleId };
  // A second run about a peer and the reviewee, both reviewed by the manager.
  const cycle = await ok(s.owner, 'create_cycle', {
    ws: s.ws.id, body: JSON.stringify(cycleBody(s.survey.versionId, { raterGroups: ['SELF', 'MANAGER'] })),
  });
  second = { ...s, cycleId: cycle.id };
  await ok(s.owner, 'set_cycle_ratees', {
    ws: s.ws.id, cycle_id: cycle.id, people: JSON.stringify([s.ratee.personId, s.peers[0].personId]),
  });
  const added = await ok(s.owner, 'add_assignments', {
    ws: s.ws.id, cycle_id: cycle.id, assignment_rows: JSON.stringify([
      { raterId: s.ratee.personId, rateeId: s.ratee.personId, raterGroupType: 'SELF' },
      { raterId: s.boss.personId, rateeId: s.ratee.personId, raterGroupType: 'MANAGER' },
    ]),
  });
  await activate(second);
  await review(second, s.ratee, added.assignmentIds[0], 'Second run.');
});

describe('reports_mine and reports_team', () => {
  test('empty until a run is released, whatever has been computed', async () => {
    assert.deepEqual((await ok(s.ratee, 'reports_mine', { ws: s.ws.id })).items, []);
    await ok(s.owner, 'close_cycle', at);
    assert.deepEqual((await ok(s.ratee, 'reports_mine', { ws: s.ws.id })).items, []);
    assert.deepEqual((await ok(s.boss, 'reports_team', { ws: s.ws.id })).items, []);
  });

  test('after release: the reviewee has one report, the manager at close has one team, a peer and an administrator have none of their own', async () => {
    await ok(s.owner, 'release_results', at);
    const mine = (await ok(s.ratee, 'reports_mine', { ws: s.ws.id })).items;
    assert.equal(mine.length, 1);
    assert.deepEqual(Object.keys(mine[0]).sort(), ['cycle', 'rateeId']);
    assert.deepEqual(Object.keys(mine[0].cycle).sort(), ['closedAt', 'id', 'name']);
    assert.deepEqual([mine[0].cycle.id, mine[0].rateeId], [s.cycleId, s.ratee.personId]);
    const team = (await ok(s.boss, 'reports_team', { ws: s.ws.id })).items;
    assert.equal(team.length, 1);
    assert.equal(team[0].cycle.id, s.cycleId);
    assert.deepEqual(team[0].ratees.map((p: any) => p.id), [s.ratee.personId]);
    for (const who of [s.peers[0], s.owner, s.boss]) {
      assert.deepEqual((await ok(who, 'reports_mine', { ws: s.ws.id })).items, []);
    }
    for (const who of [s.peers[0], s.owner, s.ratee]) {
      assert.deepEqual((await ok(who, 'reports_team', { ws: s.ws.id })).items, []);
    }
    // What the list offers, the door gives.
    await ok(s.ratee, 'report_cells', { ws: s.ws.id, cycle_id: mine[0].cycle.id, ratee_id: mine[0].rateeId });
    await ok(s.boss, 'report_cells', { ws: s.ws.id, cycle_id: team[0].cycle.id, ratee_id: team[0].ratees[0].id });
  });

  test('two released runs: most recently closed first', async () => {
    const run = { ws: s.ws.id, cycle_id: second.cycleId };
    await ok(s.owner, 'close_cycle', run);
    await ok(s.owner, 'release_results', run);
    const mine = (await ok(s.ratee, 'reports_mine', { ws: s.ws.id })).items;
    assert.deepEqual(mine.map((item: any) => item.cycle.id), [second.cycleId, s.cycleId]);
    const team = (await ok(s.boss, 'reports_team', { ws: s.ws.id })).items;
    assert.deepEqual(team.map((item: any) => item.cycle.id), [second.cycleId, s.cycleId]);
    // The peer was a reviewee of the second run, and reports to nobody.
    assert.equal((await ok(s.peers[0], 'reports_mine', { ws: s.ws.id })).items.length, 1);
    assert.deepEqual(team[0].ratees.map((p: any) => p.id), [s.ratee.personId]);
  });
});

describe('cycle_report_ratees', () => {
  test('each reviewee with how many reviews were submitted and which groups are withheld, and no count of a withheld group', async () => {
    const list = await ok(s.owner, 'cycle_report_ratees', at);
    assert.equal(list.total, 1);
    assert.deepEqual(list.items[0].completion, { submittedCount: 2, assignedCount: 4 });
    assert.deepEqual(list.items[0].groupsNotShown, ['PEER']);
    assert.equal(list.items[0].ratee.id, s.ratee.personId);
    assert.deepEqual(Object.keys(list.items[0]).sort(), ['completion', 'groupsNotShown', 'ratee']);
  });

  test('searching, ordering and paging', async () => {
    const run = { ws: s.ws.id, cycle_id: second.cycleId };
    const all = await ok(s.owner, 'cycle_report_ratees', run);
    assert.equal(all.total, 2);
    const names = all.items.map((item: any) => item.ratee.displayName);
    assert.deepEqual(names, [...names].sort((a: string, b: string) => a.toLowerCase().localeCompare(b.toLowerCase())));
    const down = await ok(s.owner, 'cycle_report_ratees', { ...run, filter: '{"direction":"desc"}' });
    assert.deepEqual(down.items.map((item: any) => item.ratee.displayName), [...names].reverse());
    const most = await ok(s.owner, 'cycle_report_ratees', { ...run, filter: '{"sort":"completion","direction":"desc"}' });
    assert.equal(most.items[0].ratee.id, s.ratee.personId);
    assert.deepEqual(most.items[1].completion, { submittedCount: 0, assignedCount: 0 });
    const page = await ok(s.owner, 'cycle_report_ratees', { ...run, filter: '{"pageSize":1,"page":2}' });
    assert.equal(page.total, 2);
    assert.deepEqual(page.items.map((item: any) => item.ratee.displayName), [names[1]]);
    const found = await ok(s.owner, 'cycle_report_ratees', { ...run, filter: JSON.stringify({ search: names[0].slice(0, 5).toUpperCase() }) });
    assert.ok(found.items.some((item: any) => item.ratee.displayName === names[0]));
    await refused(s.owner, 'cycle_report_ratees', { ...run, filter: '{"sort":"salary"}' }, 'VALIDATION_FAILED');
    await refused(s.owner, 'cycle_report_ratees', { ...run, filter: '{"other":1}' }, 'VALIDATION_FAILED');
  });

  test('refused for a run without results, for an unknown run, and for anyone but an administrator', async () => {
    const open = await scene({ label: 'lists-open' });
    const details = await refused(open.owner, 'cycle_report_ratees', { ws: open.ws.id, cycle_id: open.cycleId }, 'REPORT_CYCLE_NOT_CLOSED');
    assert.deepEqual(details, { cycleStatus: 'ACTIVE' });
    await refused(s.owner, 'cycle_report_ratees', { ws: s.ws.id, cycle_id: open.cycleId }, 'NOT_FOUND');
    for (const who of [s.ratee, s.boss]) {
      await refused(who, 'cycle_report_ratees', at, 'FORBIDDEN');
    }
    const hr = await member(s.ws, 'HR_ADMIN');
    assert.equal((await ok(hr, 'cycle_report_ratees', at)).total, 1);
  });
});
