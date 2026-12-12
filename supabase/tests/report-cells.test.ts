// The one door: api.report_cells. What it returns, to whom, and that everyone
// else is answered exactly as for a report that does not exist.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { withSettings } from './helpers/db.ts';
import { ok, refused, trail } from './helpers/expect.ts';
import { call } from './helpers/rest.ts';
import { activate, answer, cycleBody, review, scene, sha256, type Scene } from './helpers/domain.ts';
import type { Persona } from './helpers/personas.ts';
import { newId } from './helpers/tokens.ts';
import { member, suite, workspace } from './helpers/world.ts';

suite();

let s: Scene;
let hr: Persona;
let at: { ws: string; cycle_id: string };
let report: { ws: string; cycle_id: string; ratee_id: string };

/** Gives a person another manager, as an administrator does on the people page. */
async function reassign(t: Scene, personId: string, managerId: string | null): Promise<void> {
  const person = await ok(t.owner, 'person', { ws: t.ws.id, person_id: personId });
  await ok(t.owner, 'update_person', {
    ws: t.ws.id, person_id: personId,
    body: JSON.stringify({ expectedUpdatedAt: person.updatedAt, managerId }),
  });
}

before(async () => {
  // Three peers, the manager and the reviewee answer; one peer also picks a pace.
  s = await scene({ label: 'door' });
  hr = await member(s.ws, 'HR_ADMIN');
  await review(s, s.ratee, s.assignment.self, 'Mine.');
  await review(s, s.boss, s.assignment.boss, 'From the manager.');
  for (const [n, peer] of s.peers.entries()) {
    const id = s.assignment[`peer${n}`];
    const opened = await ok(peer, 'my_assignment', { ws: s.ws.id, assignment_id: id });
    await ok(peer, 'save_answers', {
      ws: s.ws.id, assignment_id: id, save_counter: opened.saveCounter,
      answers: JSON.stringify([
        answer(s.survey.q.Listens, 3 + n), answer(s.survey.q['One thing'], `Peer comment ${n}.`),
        ...(n === 0 ? [answer(s.survey.q.Pace, [s.survey.q.Pace.options[1].id])] : []),
      ]),
    });
    await ok(peer, 'submit_assignment', { ws: s.ws.id, assignment_id: id });
  }
  at = { ws: s.ws.id, cycle_id: s.cycleId };
  report = { ...at, ratee_id: s.ratee.personId! };
});

describe('before the run is closed', () => {
  test('nobody reads a report: an administrator is told the run is not closed, everyone else that there is no such report', async () => {
    const details = await refused(s.owner, 'report_cells', report, 'REPORT_CYCLE_NOT_CLOSED');
    assert.deepEqual(details, { cycleStatus: 'ACTIVE' });
    await refused(hr, 'report_cells', report, 'REPORT_CYCLE_NOT_CLOSED');
    for (const who of [s.ratee, s.boss, s.peers[0]]) {
      await refused(who, 'report_cells', report, 'REPORT_NOT_FOUND');
    }
  });
});

describe('once computed', () => {
  let read: any;

  before(async () => {
    await ok(s.owner, 'close_cycle', at);
    read = await ok(s.owner, 'report_cells', report);
  });

  test('an administrator reads it at once, released or not; the reviewee, the manager and a peer do not', async () => {
    assert.equal(read.head.resultsReleased, false);
    assert.deepEqual(await ok(hr, 'report_cells', report), read);
    for (const who of [s.ratee, s.boss, s.peers[0]]) {
      await refused(who, 'report_cells', report, 'REPORT_NOT_FOUND');
    }
  });

  test('the answer is what the engine\'s report builder takes: head, settings, the frozen questionnaire, the template, the stored rows', async () => {
    assert.deepEqual(Object.keys(read).sort(), ['head', 'results', 'settings', 'surveyVersion', 'template']);
    assert.deepEqual(read.head.cycle.id, s.cycleId);
    assert.ok(read.head.cycle.closedAt && read.head.resultsComputedAt);
    assert.deepEqual(Object.keys(read.head.ratee).sort(), ['displayName', 'id', 'jobTitle', 'unit', 'unitLevel']);
    assert.equal(read.head.ratee.id, s.ratee.personId);
    assert.equal(read.head.recordedManager.id, s.boss.personId);
    assert.deepEqual(read.settings, [
      { raterGroupType: 'SELF' }, { raterGroupType: 'MANAGER' }, { raterGroupType: 'PEER', minimum: 3 },
    ]);
    assert.equal(read.surveyVersion.canonicalText, s.survey.canonicalText);
    assert.equal(read.surveyVersion.checksum, sha256(read.surveyVersion.canonicalText));
    // The bound template, the Reel unless another was chosen: the text that was published and its checksum.
    assert.deepEqual(Object.keys(read.template).sort(), [
      'contentChecksum', 'definitionText', 'isStandard', 'minResponses', 'name', 'schemaVersion', 'templateId', 'versionId', 'versionNumber',
    ]);
    assert.deepEqual(
      [read.template.name, read.template.isStandard, read.template.schemaVersion, read.template.versionNumber, read.template.minResponses],
      ['Reel', false, 2, 1, null],
    );
    assert.equal(sha256(read.template.definitionText), read.template.contentChecksum);
    assert.equal(JSON.parse(read.template.definitionText).schemaVersion, 2);
  });

  test('the groups: self and manager attributed by name, the peers shown with their count and no name', async () => {
    const by = Object.fromEntries(read.results.groups.map((g: any) => [g.raterGroupType, g]));
    assert.deepEqual(by.SELF, {
      raterGroupType: 'SELF', outcome: 'SHOWN', responseCount: 1,
      attributedRater: { id: s.ratee.personId, displayName: read.head.ratee.displayName },
    });
    assert.equal(by.MANAGER.attributedRater.id, s.boss.personId);
    assert.deepEqual(by.PEER, { raterGroupType: 'PEER', outcome: 'SHOWN', responseCount: 3, attributedRater: null });
  });

  test('the cells: figures where three answered, a marker where one did, and the peers\' comments together under no name', async () => {
    const cell = (group: string, title: string) => read.results.cells.find(
      (each: any) => each.raterGroupType === group && each.questionId === s.survey.q[title].id,
    );
    assert.deepEqual(cell('PEER', 'Listens'), {
      questionId: s.survey.q.Listens.id, raterGroupType: 'PEER', withheld: false, answerCount: 3,
      mean: 4, median: 4, mode: 3,
      ratingCounts: [1, 2, 3, 4, 5].map((value) => ({ value, count: value >= 3 ? 1 : 0 })),
      optionCounts: null, comments: null,
    });
    assert.deepEqual([...cell('PEER', 'One thing').comments].sort(), ['Peer comment 0.', 'Peer comment 1.', 'Peer comment 2.']);
    // One peer of three chose a pace: the cell is a marker and holds nothing, not even that one answered.
    assert.deepEqual(cell('PEER', 'Pace'), {
      questionId: s.survey.q.Pace.id, raterGroupType: 'PEER', withheld: true, answerCount: null,
      mean: null, median: null, mode: null, ratingCounts: null, optionCounts: null, comments: null,
    });
    assert.ok(!JSON.stringify(read).includes(s.survey.q.Pace.options[1].id + '","count":1'));
    assert.deepEqual(cell('SELF', 'One thing').comments, ['Mine.']);
    assert.equal(cell('SELF', 'Pace').answerCount, 0);
    assert.equal(cell('SELF', 'Pace').withheld, false);
    assert.equal(read.results.cells.length, 12);
  });

  test('nothing of an assignment is in it: no reviewer of an anonymous group, no assignment identifier, no account', async () => {
    const text = JSON.stringify(read);
    for (const peer of s.peers) {
      assert.ok(!text.includes(peer.personId!), 'a peer\'s person identifier');
      assert.ok(!text.includes(peer.userId) && !text.includes(peer.sub) && !text.includes(peer.email));
    }
    for (const id of Object.values(s.assignment)) {
      assert.ok(!text.includes(id), 'an assignment identifier');
    }
  });
});

describe('once released', () => {
  let notFound: any;

  before(async () => {
    await ok(s.owner, 'release_results', at);
    notFound = (await call(s.peers[0], 'report_cells', { ...report, cycle_id: newId() })).body;
  });

  test('the reviewee and the manager recorded at close read the same report an administrator reads', async () => {
    const admin = await ok(s.owner, 'report_cells', report);
    assert.equal(admin.head.resultsReleased, true);
    assert.deepEqual(await ok(s.ratee, 'report_cells', report), admin);
    assert.deepEqual(await ok(s.boss, 'report_cells', report), admin);
  });

  test('reading is not a write: no audit row, and it works while the platform is read-only', async () => {
    const before_ = (await trail(s.ws.id)).length;
    await withSettings({ read_only: true }, async () => {
      await ok(s.ratee, 'report_cells', report);
    });
    assert.equal((await trail(s.ws.id)).length, before_);
  });

  test('everyone else is refused exactly like a report that does not exist, word for word', async () => {
    assert.equal(notFound.code, 'REPORT_NOT_FOUND');
    const outsider = await workspace('door-other');
    const attempts: [string, Persona, Record<string, unknown>][] = [
      ['a peer who reviewed them', s.peers[0], report],
      ['another peer', s.peers[2], report],
      ['the reviewee, about a person who was not reviewed', s.ratee, { ...at, ratee_id: s.boss.personId }],
      ['the reviewee, about a peer', s.ratee, { ...at, ratee_id: s.peers[0].personId }],
      ['the manager, about a person who was not reviewed', s.boss, { ...at, ratee_id: s.boss.personId }],
      ['the reviewee, about nobody', s.ratee, { ...at, ratee_id: newId() }],
      ['the reviewee, in a run that does not exist', s.ratee, { ...report, cycle_id: newId() }],
      ['an administrator, about a person who was not reviewed', s.owner, { ...at, ratee_id: s.boss.personId }],
      ['an administrator, in a run that does not exist', s.owner, { ...report, cycle_id: newId() }],
      ['an administrator, with another workspace\'s person', s.owner, { ...at, ratee_id: outsider.owner.personId }],
    ];
    for (const [what, who, args] of attempts) {
      const answer_ = await call(who, 'report_cells', args);
      assert.equal(answer_.status, 404, what);
      assert.deepEqual(answer_.body, notFound, what);
    }
    // A member of another workspace is not told this one exists at all.
    const stranger = await call(outsider.owner, 'report_cells', report);
    assert.equal(stranger.body.code, 'NOT_FOUND');
    // In their own workspace, this run and this person are a report that does not exist.
    const elsewhere = await call(outsider.owner, 'report_cells', { ...report, ws: outsider.id });
    assert.deepEqual(elsewhere.body, notFound);
  });

  test('nobody at all, a signed-out token and a deactivated reviewee read nothing', async () => {
    assert.equal((await call(null, 'report_cells', report)).status, 401);
    const leaver = await scene({ label: 'door-left', until: 'CLOSED' });
    const theirs = { ws: leaver.ws.id, cycle_id: leaver.cycleId, ratee_id: leaver.ratee.personId };
    await ok(leaver.owner, 'release_results', { ws: leaver.ws.id, cycle_id: leaver.cycleId });
    await ok(leaver.ratee, 'report_cells', theirs);
    await ok(leaver.owner, 'deactivate_person', { ws: leaver.ws.id, person_id: leaver.ratee.personId });
    await refused(leaver.ratee, 'report_cells', theirs, 'NOT_FOUND');
  });
});

describe('the manager is the one recorded when the run closed', () => {
  test('a manager who became manager after close reads nothing; the manager at close still reads after the line moved', async () => {
    const newBoss = await member(s.ws, 'MANAGER');
    await reassign(s, s.ratee.personId!, newBoss.personId!);
    const answer_ = await call(newBoss, 'report_cells', report);
    assert.equal(answer_.body.code, 'REPORT_NOT_FOUND');
    assert.deepEqual((await ok(newBoss, 'reports_team', { ws: s.ws.id })).items, []);
    const old = await ok(s.boss, 'report_cells', report);
    assert.equal(old.head.recordedManager.id, s.boss.personId);
    assert.equal((await ok(s.boss, 'reports_team', { ws: s.ws.id })).items.length, 1);
  });

  test('a person with no manager when the run closed has none recorded, and gaining one later opens nothing', async () => {
    const t = await scene({ label: 'door-nomgr', until: 'DRAFT' });
    // The scene's reviewee reports to the boss; a second run is about the boss, who reports to nobody.
    const cycle = await ok(t.owner, 'create_cycle', { ws: t.ws.id, body: JSON.stringify(cycleBody(t.survey.versionId, { raterGroups: ['SELF'] })) });
    const run = { ws: t.ws.id, cycle_id: cycle.id };
    await ok(t.owner, 'set_cycle_ratees', { ...run, people: JSON.stringify([t.boss.personId]) });
    const added = await ok(t.owner, 'add_assignments', {
      ...run, assignment_rows: JSON.stringify([{ raterId: t.boss.personId, rateeId: t.boss.personId, raterGroupType: 'SELF' }]),
    });
    const second: Scene = { ...t, cycleId: cycle.id };
    await activate(second);
    await review(second, t.boss, added.assignmentIds[0], 'About myself.');
    await ok(t.owner, 'close_cycle', run);
    await ok(t.owner, 'release_results', run);
    const about = { ...run, ratee_id: t.boss.personId };
    const read = await ok(t.boss, 'report_cells', about);
    assert.equal(read.head.recordedManager, null);
    const late = await member(t.ws, 'MANAGER');
    await reassign(t, t.boss.personId!, late.personId!);
    await refused(late, 'report_cells', about, 'REPORT_NOT_FOUND');
  });
});

describe('a group under the minimum', () => {
  test('two peers of three submitted: the group is withheld, and the answer holds no count, no figure and no word of theirs', async () => {
    const t = await scene({ label: 'door-two' });
    await review(t, t.ratee, t.assignment.self, 'Mine.');
    await review(t, t.peers[0], t.assignment.peer0, 'Said by the first of two.');
    await review(t, t.peers[1], t.assignment.peer1, 'Said by the second of two.');
    await review(t, t.peers[2], t.assignment.peer2, 'Saved and never submitted.', false);
    const run = { ws: t.ws.id, cycle_id: t.cycleId };
    await ok(t.owner, 'close_cycle', run);
    await ok(t.owner, 'release_results', run);
    for (const who of [t.owner, t.ratee, t.boss]) {
      const read = await ok(who, 'report_cells', { ...run, ratee_id: t.ratee.personId });
      const peers = read.results.groups.find((g: any) => g.raterGroupType === 'PEER');
      assert.deepEqual(peers, { raterGroupType: 'PEER', outcome: 'WITHHELD', responseCount: null, attributedRater: null });
      assert.deepEqual(read.results.cells.filter((c: any) => c.raterGroupType === 'PEER'), []);
      const text = JSON.stringify(read.results) + JSON.stringify(read.head) + JSON.stringify(read.settings);
      for (const hidden of ['first of two', 'second of two', 'never submitted']) {
        assert.ok(!text.includes(hidden));
      }
      // The only numbers about the peers are the minimum; the count of two is nowhere.
      assert.equal(read.settings.find((g: any) => g.raterGroupType === 'PEER').minimum, 3);
    }
  });
});
