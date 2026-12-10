// Answering: a review bound to the account that opens it, autosave against
// the save counter, the engine's rules for each answer, submitting once.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, sql, withPlan, withSettings } from './helpers/db.ts';
import { assertCounted, ok, refused, stopped, trail } from './helpers/expect.ts';
import { answer, draftBody, review, scene, type Scene } from './helpers/domain.ts';
import { newId } from './helpers/tokens.ts';
import { suite } from './helpers/world.ts';

suite();

let s: Scene;
before(async () => {
  s = await scene({ label: 'answer' });
});

const mine = (who: any, id: string) => ok(who, 'my_assignment', { ws: s.ws.id, assignment_id: id });
const save = (id: string, changes: any[], counter: number) =>
  ({ ws: s.ws.id, assignment_id: id, answers: JSON.stringify(changes), save_counter: counter });

describe('my_assignments and my_assignment', () => {
  test('a reviewer lists their own reviews and opens one; the first opening binds it to their Google account', async () => {
    const [peer] = s.peers;
    const list = await ok(peer, 'my_assignments', { ws: s.ws.id });
    assert.equal(list.items.length, 1);
    const [item] = list.items;
    assert.deepEqual(
      [item.id, item.status, item.raterGroupType, item.ratee.id, item.heldByAnotherAccount, item.answeredCount, item.questionCount, item.cycle.status],
      [s.assignment.peer0, 'PENDING', 'PEER', s.ratee.personId, false, 0, 4, 'ACTIVE'],
    );
    const before_ = await one('select answerer_sub, opened_at from app.assignments where id = $1', [s.assignment.peer0]);
    assert.deepEqual([before_.answerer_sub, before_.opened_at], [null, null], 'listing binds nothing');
    const opened = await mine(peer, s.assignment.peer0);
    assert.deepEqual([opened.status, opened.saveCounter, opened.canAnswer, opened.answers], ['PENDING', 0, true, []]);
    assert.equal(opened.surveyVersion.id, s.survey.versionId);
    assert.equal(opened.surveyVersion.checksum, s.survey.checksum);
    const row = await one('select answerer_sub, opened_at from app.assignments where id = $1', [s.assignment.peer0]);
    assert.equal(row.answerer_sub, peer.sub);
    assert.ok(row.opened_at);
    assert.equal((await mine(peer, s.assignment.peer0)).openedAt, opened.openedAt, 'a second opening changes nothing');
  });

  test('nobody opens a review that is not theirs: another reviewer, an administrator, the reviewee', async () => {
    const unknown = await refused(s.peers[1], 'my_assignment', { ws: s.ws.id, assignment_id: newId() }, 'NOT_FOUND');
    for (const who of [s.peers[1], s.owner, s.ratee, s.boss]) {
      const args = { ws: s.ws.id, assignment_id: s.assignment.peer0 };
      assert.deepEqual(await refused(who, 'my_assignment', args, 'NOT_FOUND'), unknown);
      await refused(who, 'save_answers', save(s.assignment.peer0, [], 0), 'NOT_FOUND');
      await refused(who, 'submit_assignment', args, 'NOT_FOUND');
    }
    assert.equal((await ok(s.owner, 'my_assignments', { ws: s.ws.id })).items.length, 0);
  });

  test('a review of a run still in draft does not exist for its reviewer', async () => {
    const draft = await scene({ label: 'answer-draft', until: 'DRAFT' });
    assert.deepEqual((await ok(draft.peers[0], 'my_assignments', { ws: draft.ws.id })).items, []);
    await refused(draft.peers[0], 'my_assignment', { ws: draft.ws.id, assignment_id: draft.assignment.peer0 }, 'NOT_FOUND');
    await refused(draft.peers[0], 'save_answers', { ws: draft.ws.id, assignment_id: draft.assignment.peer0, answers: '[]', save_counter: 0 }, 'NOT_FOUND');
    assert.equal((await one('select answerer_sub from app.assignments where id = $1', [draft.assignment.peer0])).answerer_sub, null);
  });

  test('in read-only mode nothing is opened for the first time, and nothing saved', async () => {
    await withSettings({ read_only: true }, async () => {
      await refused(s.peers[2], 'my_assignment', { ws: s.ws.id, assignment_id: s.assignment.peer2 }, 'SERVICE_UNAVAILABLE');
      await refused(s.peers[0], 'save_answers', save(s.assignment.peer0, [], 0), 'SERVICE_UNAVAILABLE');
      await mine(s.peers[0], s.assignment.peer0);
    });
  });
});

describe('save_answers', () => {
  test('stores, replaces and takes away answers, counts the save, and writes no audit row', async () => {
    const [, peer] = s.peers;
    const id = s.assignment.peer1;
    const q = s.survey.q;
    const rows = (await trail(s.ws.id)).length;
    await mine(peer, id);
    const first = await ok(peer, 'save_answers', save(id, [
      answer(q.Listens, 3), answer(q['One thing'], '  Clear briefs.  '),
      answer(q.Pace, [q.Pace.options[1].id]), answer(q.Strengths, [q.Strengths.options[0].id, q.Strengths.options[2].id]),
    ], 0));
    assert.deepEqual(first, { saveCounter: 1, status: 'IN_PROGRESS', answeredCount: 4 });
    const read = await mine(peer, id);
    assert.deepEqual(read.answers.find((a: any) => a.questionId === q['One thing'].id), {
      questionId: q['One thing'].id, numericValue: null, textValue: '  Clear briefs.  ', selectedOptionIds: null,
    });
    assert.deepEqual(read.answers.find((a: any) => a.questionId === q.Strengths.id).selectedOptionIds, [q.Strengths.options[0].id, q.Strengths.options[2].id]);
    const second = await ok(peer, 'save_answers', save(id, [
      answer(q.Listens, 5), answer(q['One thing'], '   '), answer(q.Pace, []), answer(q.Strengths, null),
    ], 1));
    assert.deepEqual(second, { saveCounter: 2, status: 'IN_PROGRESS', answeredCount: 1 });
    assert.deepEqual((await mine(peer, id)).answers, [{ questionId: q.Listens.id, numericValue: 5, textValue: null, selectedOptionIds: null }]);
    assert.equal((await trail(s.ws.id)).length, rows, 'answering leaves no audit row');
    await assertCounted(s.ws.id);
    assert.equal((await ok(peer, 'my_assignments', { ws: s.ws.id })).items[0].answeredCount, 1);
  });

  test('refuses a save counter that is behind, and tells the current one', async () => {
    const id = s.assignment.peer1;
    const details = await refused(s.peers[1], 'save_answers', save(id, [answer(s.survey.q.Listens, 1)], 1), 'ASSIGNMENT_OUT_OF_DATE');
    assert.deepEqual(details, { saveCounter: 2 });
    await refused(s.peers[1], 'save_answers', save(id, [], -1), 'VALIDATION_FAILED');
    assert.equal((await mine(s.peers[1], id)).answers[0].numericValue, 5);
  });

  test('each answer is judged against the frozen questionnaire, with the engine\'s reasons', async () => {
    const id = s.assignment.peer1;
    const q = s.survey.q;
    const cases: [any, string][] = [
      [answer({ id: newId() }, 3), 'QUESTION_NOT_IN_SURVEY'],
      [answer(q.Listens, 6), 'RATING_NOT_ON_SCALE'], [answer(q.Listens, 0), 'RATING_NOT_ON_SCALE'],
      [answer(q.Listens, 2.5), 'RATING_NOT_ON_SCALE'], [answer(q.Listens, 'four'), 'ANSWER_OF_WRONG_KIND'],
      [answer(q['One thing'], 3), 'ANSWER_OF_WRONG_KIND'], [answer(q['One thing'], 'x'.repeat(5001)), 'COMMENT_TOO_LONG'],
      [answer(q.Pace, 'About right'), 'ANSWER_OF_WRONG_KIND'], [answer(q.Pace, [newId()]), 'OPTION_NOT_IN_QUESTION'],
      [answer(q.Pace, [q.Strengths.options[0].id]), 'OPTION_NOT_IN_QUESTION'],
      [answer(q.Pace, [q.Pace.options[0].id, q.Pace.options[1].id]), 'TOO_MANY_OPTIONS'],
      [answer(q.Strengths, [q.Strengths.options[0].id, q.Strengths.options[0].id]), 'OPTION_REPEATED'],
      [{ ...answer(q.Listens, 3), textValue: 'and a comment' }, 'ANSWER_OF_WRONG_KIND'],
    ];
    for (const [change, reason] of cases) {
      const details = await refused(s.peers[1], 'save_answers', save(id, [answer(q.Listens, 2), change], 2), 'ASSIGNMENT_ANSWERS_NOT_VALID');
      assert.deepEqual(details.answers, [{ questionId: change.questionId, reason }]);
    }
    for (const changes of [[{ numericValue: 3 }], [{ ...answer(q.Listens, 3), note: 'x' }], [{ ...answer(q.Listens, null), numericValue: '3' }],
      [{ ...answer(q.Pace, null), selectedOptionIds: 'x' }], [{ ...answer(q.Pace, null), selectedOptionIds: [1] }], 'x', {}]) {
      await refused(s.peers[1], 'save_answers', save(id, changes as any, 2), 'VALIDATION_FAILED');
    }
    // An oversized save never reaches the function: the gate stops it by its declared length.
    await stopped(s.peers[1], 'save_answers', { ...save(id, [], 2), answers: 'x'.repeat(60001) }, 413);
    const state = await mine(s.peers[1], id);
    assert.deepEqual([state.saveCounter, state.answers.length, state.answers[0].numericValue], [2, 1, 5], 'a refused save stores nothing');
  });

  test('the comments of one review together stay within the reviewer\'s allowance', async () => {
    const id = s.assignment.peer1;
    const details = await refused(s.peers[1], 'save_answers', save(id, [answer(s.survey.q['One thing'], 'é'.repeat(1501))], 2), 'VALIDATION_FAILED');
    assert.deepEqual([details.limit, details.most, details.bytes], ['assignmentTextBytes', 3000, 3002]);
    await ok(s.peers[1], 'save_answers', save(id, [answer(s.survey.q['One thing'], 'é'.repeat(1500))], 2));
    assert.equal((await one('select text_bytes from app.assignments where id = $1', [id])).text_bytes, 3000);
    await ok(s.peers[1], 'save_answers', save(id, [answer(s.survey.q['One thing'], null)], 3));
    assert.equal((await one('select text_bytes from app.assignments where id = $1', [id])).text_bytes, 0);
  });

  test('is never refused for the workspace\'s budget or the platform\'s size', async () => {
    await withPlan({ budget_bytes: 1 }, async () => {
      await withSettings({ db_bytes: 499 * 1048576 }, async () => {
        const out = await ok(s.peers[1], 'save_answers', save(s.assignment.peer1, [answer(s.survey.q['One thing'], 'Room was set aside.')], 4));
        assert.equal(out.saveCounter, 5);
      });
    });
  });
});

describe('submit_assignment', () => {
  test('needs every question that must be answered, then submits once and for all', async () => {
    const t = await scene({ label: 'submit' });
    const [peer] = t.peers;
    const id = t.assignment.peer0;
    const args = { ws: t.ws.id, assignment_id: id };
    await ok(peer, 'my_assignment', args);
    const needed = await refused(peer, 'submit_assignment', args, 'ASSIGNMENT_ANSWERS_NEEDED');
    assert.deepEqual(needed, { questionIds: [t.survey.q.Listens.id] });
    await ok(peer, 'save_answers', { ...args, save_counter: 0, answers: JSON.stringify([answer(t.survey.q.Listens, 4)]) });
    const out = await ok(peer, 'submit_assignment', args);
    assert.equal(out.status, 'SUBMITTED');
    assert.ok(out.submittedAt);
    await refused(peer, 'submit_assignment', args, 'ASSIGNMENT_ALREADY_SUBMITTED');
    await refused(peer, 'save_answers', { ...args, save_counter: 1, answers: '[]' }, 'ASSIGNMENT_ALREADY_SUBMITTED');
    const read = await ok(peer, 'my_assignment', args);
    assert.deepEqual([read.status, read.canAnswer, read.answers.length], ['SUBMITTED', false, 1], 'the reviewer still reads what they submitted');
    assert.equal((await trail(t.ws.id)).filter((row) => /SUBMIT/.test(row.action)).length, 0);
  });

  test('judges what is stored once more', async () => {
    const t = await scene({ label: 'submit-judge' });
    const args = { ws: t.ws.id, assignment_id: t.assignment.peer0 };
    await review(t, t.peers[0], t.assignment.peer0, 'Fine.', false);
    await sql(`update app.responses set numeric_value = 9 where assignment_id = $1 and numeric_value is not null`, [t.assignment.peer0]);
    const details = await refused(t.peers[0], 'submit_assignment', args, 'ASSIGNMENT_ANSWERS_NOT_VALID');
    assert.deepEqual(details.answers, [{ questionId: t.survey.q.Listens.id, reason: 'RATING_NOT_ON_SCALE' }]);
  });

  test('after the run closes nothing is saved or submitted; what was submitted can still be read by its author', async () => {
    const t = await scene({ label: 'closed' });
    await review(t, t.peers[0], t.assignment.peer0, 'Submitted in time.');
    await review(t, t.peers[1], t.assignment.peer1, 'Too late.', false);
    await ok(t.owner, 'close_cycle', { ws: t.ws.id, cycle_id: t.cycleId });
    for (const [peer, id] of [[t.peers[1], t.assignment.peer1], [t.peers[2], t.assignment.peer2]] as const) {
      await refused(peer, 'save_answers', { ws: t.ws.id, assignment_id: id, answers: '[]', save_counter: 1 }, 'ASSIGNMENT_CYCLE_CLOSED');
      await refused(peer, 'submit_assignment', { ws: t.ws.id, assignment_id: id }, 'ASSIGNMENT_CYCLE_CLOSED');
    }
    const late = await ok(t.peers[1], 'my_assignment', { ws: t.ws.id, assignment_id: t.assignment.peer1 });
    assert.deepEqual([late.status, late.canAnswer, late.answers], ['IN_PROGRESS', false, []]);
    const never = await ok(t.peers[2], 'my_assignment', { ws: t.ws.id, assignment_id: t.assignment.peer2 });
    assert.deepEqual([never.status, never.canAnswer, never.openedAt], ['PENDING', false, null]);
    assert.equal((await one('select answerer_sub from app.assignments where id = $1', [t.assignment.peer2])).answerer_sub, null, 'nothing is bound after close');
    const kept = await ok(t.peers[0], 'my_assignment', { ws: t.ws.id, assignment_id: t.assignment.peer0 });
    assert.equal(kept.answers.find((a: any) => a.textValue)?.textValue, 'Submitted in time.');
    assert.equal((await ok(t.peers[0], 'my_assignments', { ws: t.ws.id })).items[0].cycle.status, 'CLOSED');
  });

  test('a questionnaire with nothing required can be submitted empty', async () => {
    const body = draftBody();
    body.sections[0].questions[0].isRequired = false;
    const t = await scene({ label: 'empty', body });
    await ok(t.peers[0], 'my_assignment', { ws: t.ws.id, assignment_id: t.assignment.peer0 });
    assert.equal((await ok(t.peers[0], 'submit_assignment', { ws: t.ws.id, assignment_id: t.assignment.peer0 })).status, 'SUBMITTED');
  });
});
