// What the feedback is for, and telling people: a run has a purpose fixed at
// its start, each reviewer and reviewee is shown a notice, and no answer is
// stored before its reviewer has seen it.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { failure, one, sql } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused } from './helpers/expect.ts';
import { activate, answer, cycleBody, review, scene, type Scene } from './helpers/domain.ts';
import { OFFICER } from './helpers/singapore.ts';
import { newId } from './helpers/tokens.ts';
import { member, suite } from './helpers/world.ts';

suite();

const at = (s: Scene) => ({ ws: s.ws.id, cycle_id: s.cycleId });

describe('the purpose of a run', () => {
  test('is said at creation or while a draft, from a list of three, and nothing starts without it', async () => {
    const s = await scene({ label: 'purpose', until: 'DRAFT', cycle: { purpose: null } });
    assert.equal((await ok(s.owner, 'cycle', at(s))).purpose, null);
    const readiness = await ok(s.owner, 'cycle_readiness', at(s));
    assert.deepEqual([readiness.canActivate, readiness.blockers.missing], [false, ['PURPOSE']]);
    assert.deepEqual((await refused(s.owner, 'activate_cycle', at(s), 'CYCLE_NOT_READY')).readiness.blockers.missing, ['PURPOSE']);
    assert.equal((await failure(
      `update app.cycles set status = 'ACTIVE', activated_at = now(), activated_by = $2 where id = $1`, [s.cycleId, s.owner.personId],
    ))?.code, 'ORBCP', 'nor past the function');

    for (const value of ['development', 'RESEARCH', '', null, 3]) {
      assert.equal((await refused(s.owner, 'set_cycle_purpose', { ...at(s), purpose: value }, 'VALIDATION_FAILED')).fields[0].path, 'purpose');
    }
    await refused(s.peers[0], 'set_cycle_purpose', { ...at(s), purpose: 'BOTH' }, 'FORBIDDEN');
    await refused(s.boss, 'set_cycle_purpose', { ...at(s), purpose: 'BOTH' }, 'FORBIDDEN');
    await refused(s.owner, 'set_cycle_purpose', { ws: s.ws.id, cycle_id: newId(), purpose: 'BOTH' }, 'NOT_FOUND');

    const set = await ok(s.owner, 'set_cycle_purpose', { ...at(s), purpose: 'APPRAISAL' });
    assert.equal(set.purpose, 'APPRAISAL');
    const audit = await lastAudit(s.ws.id);
    assert.deepEqual([audit.action, audit.facts], ['CYCLE_CONFIGURATION_CHANGED', { purposeAfter: 'APPRAISAL' }]);
    await ok(s.owner, 'set_cycle_purpose', { ...at(s), purpose: 'APPRAISAL' });
    assert.equal((await lastAudit(s.ws.id)).seq, audit.seq, 'the same purpose again writes nothing');
    assert.equal((await ok(s.owner, 'set_cycle_purpose', { ...at(s), purpose: 'BOTH' })).purpose, 'BOTH');
    assert.deepEqual((await ok(s.owner, 'cycle_readiness', at(s))).blockers.missing, []);
    assert.equal((await ok(s.owner, 'cycles', { ws: s.ws.id })).items[0].purpose, 'BOTH');
    await assertCounted(s.ws.id);
  });

  test('create_cycle takes it, and refuses a word that is not on the list', async () => {
    const s = await scene({ label: 'purpose-new', until: 'DRAFT' });
    assert.equal((await ok(s.owner, 'cycle', at(s))).purpose, 'DEVELOPMENT');
    const bad = await refused(s.owner, 'create_cycle', { ws: s.ws.id, body: JSON.stringify(cycleBody(s.survey.versionId, { purpose: 'PROMOTION' })) }, 'VALIDATION_FAILED');
    assert.equal(bad.fields[0].path, 'purpose');
    const row = await one(`select facts from app.audit_logs where workspace_id = $1 and action = 'CYCLE_CREATED'`, [s.ws.id]);
    assert.equal(row.facts.purpose, 'DEVELOPMENT');
  });

  test('is fixed once the run starts: by the function and by the table', async () => {
    const s = await scene({ label: 'purpose-fixed' });
    assert.deepEqual(await refused(s.owner, 'set_cycle_purpose', { ...at(s), purpose: 'APPRAISAL' }, 'CYCLE_NOT_DRAFT'), { status: 'ACTIVE' });
    assert.equal((await failure(`update app.cycles set purpose = 'APPRAISAL' where id = $1`, [s.cycleId]))?.code, 'ORBCP');
    assert.equal((await failure(`update app.cycles set purpose = null where id = $1`, [s.cycleId]))?.code, 'ORBCP');
    assert.equal((await failure(`update app.cycles set purpose = 'ANYTHING' where id = $1`, [s.cycleId]))?.code, 'ORBCP');
    await ok(s.owner, 'close_cycle', at(s));
    await refused(s.owner, 'set_cycle_purpose', { ...at(s), purpose: 'APPRAISAL' }, 'CYCLE_NOT_DRAFT');
    assert.equal((await ok(s.owner, 'cycle', at(s))).purpose, 'DEVELOPMENT');
  });

  test('a closed run says the day it will be deleted, by the organisation\'s period', async () => {
    const s = await scene({ label: 'delete-on' });
    assert.equal((await ok(s.owner, 'cycle', at(s))).deleteOn, null);
    const closed = await ok(s.owner, 'close_cycle', at(s));
    const expected = async (months: number) => (await one(
      `select ((closed_at + make_interval(months => $2)) at time zone 'UTC')::date::text as day from app.cycles where id = $1`, [s.cycleId, months],
    )).day;
    assert.equal(closed.deleteOn, await expected(24));
    await ok(s.owner, 'save_data_protection', { ws: s.ws.id, body: JSON.stringify({ officer: OFFICER, retentionMonths: 6 }), edit_counter: 0 });
    assert.equal((await ok(s.owner, 'cycle', at(s))).deleteOn, await expected(6));
    assert.equal((await ok(s.owner, 'admin_home', { ws: s.ws.id })).cycles[0].deleteOn, await expected(6));
  });
});

describe('the notice of a run', () => {
  let s: Scene;
  before(async () => {
    s = await scene({ label: 'notice', noticeSeen: false });
  });

  test('gives its reviewers and reviewees the facts to be told, and nobody else', async () => {
    const asPeer = await ok(s.peers[0], 'cycle_notice', at(s));
    assert.deepEqual(Object.keys(asPeer).sort(), [
      'asReviewee', 'asReviewer', 'coach', 'cycleId', 'cycleName', 'endDate', 'groups', 'officer', 'organisation',
      'purpose', 'retentionMonths', 'seenAt', 'status',
    ]);
    assert.deepEqual(
      [asPeer.organisation, asPeer.cycleId, asPeer.status, asPeer.purpose, asPeer.asReviewer, asPeer.asReviewee, asPeer.retentionMonths, asPeer.seenAt],
      [s.ws.name, s.cycleId, 'ACTIVE', 'DEVELOPMENT', true, false, 24, null],
    );
    assert.deepEqual(asPeer.officer, { ...OFFICER, phone: null });
    assert.deepEqual(asPeer.groups, [
      { raterGroupType: 'SELF', isAnonymous: false, minimum: null },
      { raterGroupType: 'MANAGER', isAnonymous: false, minimum: null },
      { raterGroupType: 'PEER', isAnonymous: true, minimum: 3 },
    ]);
    const asRatee = await ok(s.ratee, 'cycle_notice', at(s));
    assert.deepEqual([asRatee.asReviewer, asRatee.asReviewee], [true, true]);
    const asOwner = await ok(s.owner, 'cycle_notice', at(s));
    assert.deepEqual([asOwner.asReviewer, asOwner.asReviewee, asOwner.seenAt], [false, false, null]);
    // Nothing of who else is in the run.
    const text = JSON.stringify(asPeer);
    for (const other of [s.ratee, s.boss, s.peers[1], s.peers[2]]) {
      assert.ok(!text.includes(other.personId!) && !text.includes(other.email));
    }

    const outsider = await member(s.ws, 'STAFF');
    const none = await refused(outsider, 'cycle_notice', { ws: s.ws.id, cycle_id: newId() }, 'NOT_FOUND');
    assert.deepEqual(await refused(outsider, 'cycle_notice', at(s), 'NOT_FOUND'), none);
    await refused(outsider, 'acknowledge_notice', at(s), 'NOT_FOUND');
    await refused(s.owner, 'acknowledge_notice', at(s), 'NOT_FOUND');
  });

  test('the minimum told is the one the results are held to: the larger of the run\'s and the design\'s', async () => {
    const five = await scene({ label: 'notice-five', until: 'DRAFT', cycle: { minimum: 5 } });
    const told = await ok(five.owner, 'cycle_notice', at(five));
    assert.equal(told.groups.find((g: any) => g.raterGroupType === 'PEER').minimum, 5);
    assert.equal(told.status, 'DRAFT', 'an administrator reads the notice of a draft');
    await refused(five.peers[0], 'cycle_notice', at(five), 'NOT_FOUND');
    await refused(five.peers[0], 'acknowledge_notice', at(five), 'NOT_FOUND');
  });

  test('no answer is stored before it is seen: not by saving, not by submitting, not past the functions', async () => {
    const [peer] = s.peers;
    const id = s.assignment.peer0;
    const opened = await ok(peer, 'my_assignment', { ws: s.ws.id, assignment_id: id });
    assert.deepEqual([opened.noticeSeenAt, opened.canAnswer], [null, true], 'opening reads; it writes no answer');
    assert.equal((await ok(peer, 'my_assignments', { ws: s.ws.id })).items[0].noticeSeenAt, null);
    const save = { ws: s.ws.id, assignment_id: id, save_counter: 0, answers: JSON.stringify([answer(s.survey.q.Listens, 4)]) };
    assert.deepEqual(await refused(peer, 'save_answers', save, 'NOTICE_NOT_SEEN'), { cycleId: s.cycleId });
    await refused(peer, 'save_answers', { ...save, answers: '[]' }, 'NOTICE_NOT_SEEN');
    await refused(peer, 'submit_assignment', { ws: s.ws.id, assignment_id: id }, 'NOTICE_NOT_SEEN');
    const direct = await failure(
      `insert into app.responses (assignment_id, question_id, workspace_id, numeric_value) values ($1, $2, $3, 4)`, [id, s.survey.q.Listens.id, s.ws.id],
    );
    assert.equal(direct?.code, 'ORBIT');
    assert.match(direct!.message, /NOTICE_NOT_SEEN/);
    const row = await one('select status, save_counter, (select count(*) from app.responses r where r.assignment_id = a.id) as answers from app.assignments a where a.id = $1', [id]);
    assert.deepEqual(row, { status: 'PENDING', save_counter: 0, answers: 0 });
  });

  test('seeing it is recorded once, on the caller\'s own rows, and then they answer', async () => {
    const [peer, other] = s.peers;
    const first = await ok(peer, 'acknowledge_notice', at(s));
    assert.match(first.seenAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
    assert.deepEqual(await ok(peer, 'acknowledge_notice', at(s)), first, 'a second time answers the first moment');
    assert.equal((await ok(peer, 'cycle_notice', at(s))).seenAt, first.seenAt);
    assert.equal((await ok(peer, 'my_assignment', { ws: s.ws.id, assignment_id: s.assignment.peer0 })).noticeSeenAt, first.seenAt);
    assert.equal((await failure(`update app.assignments set notice_seen_at = now() + interval '1 hour' where id = $1`, [s.assignment.peer0]))?.code, 'ORBNS');
    assert.equal((await failure(`update app.assignments set notice_seen_at = null where id = $1`, [s.assignment.peer0]))?.code, 'ORBNS');

    const rows = await sql('select id, notice_seen_at is not null as seen from app.assignments where cycle_id = $1 order by id', [s.cycleId]);
    assert.deepEqual(rows.filter((row) => row.seen).map((row) => row.id), [s.assignment.peer0], 'nobody else\'s');
    assert.equal((await one('select notice_seen_at from app.cycle_ratees where cycle_id = $1', [s.cycleId])).notice_seen_at, null);
    await refused(other, 'save_answers', { ws: s.ws.id, assignment_id: s.assignment.peer1, save_counter: 0, answers: '[]' }, 'NOTICE_NOT_SEEN');

    await review(s, peer, s.assignment.peer0, 'After the notice.');
    assert.equal((await one('select status from app.assignments where id = $1', [s.assignment.peer0])).status, 'SUBMITTED');

    // The reviewee is a reviewer too (the self review): one acknowledgement marks both rows.
    const mine = await ok(s.ratee, 'acknowledge_notice', at(s));
    assert.equal((await one('select notice_seen_at from app.cycle_ratees where cycle_id = $1', [s.cycleId])).notice_seen_at.toISOString(), mine.seenAt);
    assert.equal((await ok(s.ratee, 'cycle_notice', at(s))).seenAt, mine.seenAt);
    assert.equal((await failure(`update app.cycle_ratees set notice_seen_at = null where cycle_id = $1`, [s.cycleId]))?.code, 'ORBNS');
  });

  test('completion counts who has seen it and names nobody', async () => {
    const completion = await ok(s.owner, 'cycle_completion', at(s));
    assert.deepEqual(completion.noticeSeen, { reviewers: 2, reviewersOf: 5, reviewees: 1, revieweesOf: 1 });
    for (const row of completion.raters) {
      assert.deepEqual(Object.keys(row).sort(), ['assigned', 'hasAccepted', 'rater', 'submitted'], 'no row says whether that person has seen it');
    }
  });

  test('it can still be seen after the run has closed, and by then nothing can be written anyway', async () => {
    const closed = await scene({ label: 'notice-closed', noticeSeen: false });
    await ok(closed.owner, 'close_cycle', at(closed));
    assert.equal((await ok(closed.boss, 'cycle_notice', at(closed))).status, 'CLOSED');
    assert.ok((await ok(closed.boss, 'acknowledge_notice', at(closed))).seenAt);
    await refused(closed.boss, 'save_answers', { ws: closed.ws.id, assignment_id: closed.assignment.boss, save_counter: 0, answers: '[]' }, 'ASSIGNMENT_CYCLE_CLOSED');
  });

  test('a run started with the helper of the other tests counts as seen by all', async () => {
    const usual = await scene({ label: 'notice-usual', until: 'DRAFT' });
    await activate(usual);
    assert.deepEqual((await ok(usual.owner, 'cycle_completion', at(usual))).noticeSeen, { reviewers: 5, reviewersOf: 5, reviewees: 1, revieweesOf: 1 });
  });
});
