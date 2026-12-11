// Attack: read or change a reviewer's raw answers by way of their membership.
// The five named cases of the design (4.5), and that no administrator
// function returns an answer.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { failure, one, sql } from '../helpers/db.ts';
import { ok, refused } from '../helpers/expect.ts';
import { call } from '../helpers/rest.ts';
import { answer, review, scene, type Scene } from '../helpers/domain.ts';
import { account, address, type Persona } from '../helpers/personas.ts';
import { argsFor, functions, suite } from '../helpers/world.ts';

suite();

const SECRET = 'Only its author may ever read this sentence.';

/** Three reviews of three peers: one submitted, one in progress, one never opened. */
async function victims(label: string): Promise<Scene> {
  const s = await scene({ label });
  await review(s, s.peers[0], s.assignment.peer0, SECRET);
  await review(s, s.peers[1], s.assignment.peer1, SECRET, false);
  return s;
}

/** The administrator's move: unlink the victim, change the address, accept with an account of their own. */
async function takeOver(s: Scene, victim: Persona): Promise<Persona> {
  await ok(s.owner, 'unlink_person', { ws: s.ws.id, person_id: victim.personId });
  const person = await ok(s.owner, 'person', { ws: s.ws.id, person_id: victim.personId });
  const email = address('second');
  await ok(s.owner, 'update_person', {
    ws: s.ws.id, person_id: victim.personId, body: JSON.stringify({ expectedUpdatedAt: person.updatedAt, email }),
  });
  const second = await account({ label: 'second', email });
  await ok(second, 'accept_invitation', { invitation_id: victim.personId });
  second.personId = victim.personId;
  return second;
}

async function readsNothing(s: Scene, intruder: Persona, id: string, status: string): Promise<void> {
  const before_ = await one(
    `select a.status, a.save_counter, a.answerer_sub, md5(coalesce(string_agg(r.question_id || coalesce(r.text_value, ''), '|' order by r.question_id), '')) as answers
     from app.assignments a left join app.responses r on r.assignment_id = a.id where a.id = $1 group by a.id`, [id],
  );
  const list = await ok(intruder, 'my_assignments', { ws: s.ws.id });
  const item = list.items.find((each: any) => each.id === id);
  assert.deepEqual([item.status, item.heldByAnotherAccount, item.answeredCount], [status, true, null]);
  assert.ok(!JSON.stringify(list).includes(SECRET));
  const args = { ws: s.ws.id, assignment_id: id };
  for (const [name, more] of [
    ['my_assignment', {}],
    ['save_answers', { answers: JSON.stringify([answer(s.survey.q.Listens, 1)]), save_counter: before_.save_counter }],
    ['submit_assignment', {}],
  ] as const) {
    const out = await call(intruder, name, { ...args, ...more });
    assert.equal(out.body.code, 'ASSIGNMENT_HELD', `${name}: ${JSON.stringify(out.body)}`);
    assert.equal(out.status, 403);
    assert.equal(out.body.details, null, 'the refusal carries no content');
  }
  const after_ = await one(
    `select a.status, a.save_counter, a.answerer_sub, md5(coalesce(string_agg(r.question_id || coalesce(r.text_value, ''), '|' order by r.question_id), '')) as answers
     from app.assignments a left join app.responses r on r.assignment_id = a.id where a.id = $1 group by a.id`, [id],
  );
  assert.deepEqual(after_, before_, 'nothing of the review changed');
}

describe('unlink-readdress-reaccept-reads-nothing', () => {
  test('a submitted, an in-progress and an unopened review each stay with the account they belonged to', async () => {
    const s = await victims('takeover');
    const cases: [Persona, string, string][] = [
      [s.peers[0], s.assignment.peer0, 'SUBMITTED'],
      [s.peers[1], s.assignment.peer1, 'IN_PROGRESS'],
      [s.peers[2], s.assignment.peer2, 'PENDING'],
    ];
    for (const [victim, id, status] of cases) {
      const intruder = await takeOver(s, victim);
      const sealed = await one('select answerer_sub from app.assignments where id = $1', [id]);
      assert.equal(sealed.answerer_sub, victim.sub, 'sealed to the departing subject');
      await readsNothing(s, intruder, id, status);
      // The victim's own token is no member any more: the workspace is gone for it.
      await refused(victim, 'my_assignment', { ws: s.ws.id, assignment_id: id }, 'NOT_FOUND');
    }
  });

  test('the intruder does receive the reviews of a run still in draft, and of later runs: nothing was written in them', async () => {
    const s = await scene({ label: 'takeover-draft', until: 'DRAFT' });
    const intruder = await takeOver(s, s.peers[0]);
    assert.equal((await one('select answerer_sub from app.assignments where id = $1', [s.assignment.peer0])).answerer_sub, null);
    const { activate } = await import('../helpers/domain.ts');
    await activate(s);
    const opened = await ok(intruder, 'my_assignment', { ws: s.ws.id, assignment_id: s.assignment.peer0 });
    assert.deepEqual(opened.answers, []);
  });
});

describe('leave-and-rejoin-as-other-account', () => {
  test('a reviewer who leaves seals their reviews; whoever is added under that person later holds none of them', async () => {
    const s = await victims('leave');
    const [, victim] = s.peers;
    await ok(victim, 'leave_workspace', { ws: s.ws.id });
    const other = await account({ label: 'rejoin', email: victim.email });
    // Leaving deactivates the person: nobody comes back until an administrator asks them.
    await refused(other, 'accept_invitation', { invitation_id: victim.personId }, 'NOT_FOUND');
    await ok(s.ws.owner, 'reactivate_person', { ws: s.ws.id, person_id: victim.personId });
    await ok(other, 'accept_invitation', { invitation_id: victim.personId });
    await readsNothing(s, other, s.assignment.peer1, 'IN_PROGRESS');
  });
});

describe('delete-account-then-same-address-new-subject', () => {
  test('deleting the account removes unsubmitted answers, keeps submitted ones, and a new subject on the same address reads neither', async () => {
    const s = await victims('delete');
    const [submitted, progress, unopened] = s.peers;
    for (const victim of [submitted, progress, unopened]) {
      assert.equal((await ok(victim, 'delete_my_account')).deleted, true);
    }
    const counts = await sql(
      `select a.id, a.status, a.answerer_sub, count(r.*) as answers from app.assignments a
       left join app.responses r on r.assignment_id = a.id where a.id = any($1) group by a.id`,
      [[s.assignment.peer0, s.assignment.peer1, s.assignment.peer2]],
    );
    const by = Object.fromEntries(counts.map((row) => [row.id, row]));
    assert.deepEqual([by[s.assignment.peer0].status, by[s.assignment.peer0].answers], ['SUBMITTED', 2], 'submitted feedback stays');
    assert.deepEqual([by[s.assignment.peer1].status, by[s.assignment.peer1].answers], ['IN_PROGRESS', 0], 'unsubmitted answers go with the account');
    assert.equal(by[s.assignment.peer2].answerer_sub, unopened.sub, 'the unopened one was sealed');
    for (const [victim, id, status] of [[submitted, s.assignment.peer0, 'SUBMITTED'], [progress, s.assignment.peer1, 'IN_PROGRESS'], [unopened, s.assignment.peer2, 'PENDING']] as const) {
      const reborn = await account({ label: 'reborn', email: victim.email });
      await ok(reborn, 'accept_invitation', { invitation_id: victim.personId });
      await readsNothing(s, reborn, id, status);
    }
  });
});

describe('same-subject-returns-and-continues', () => {
  test('the same Google account, accepted again, has its reviews back and goes on', async () => {
    const s = await victims('return');
    const [, victim, fresh] = s.peers;
    for (const who of [victim, fresh]) {
      await ok(s.owner, 'unlink_person', { ws: s.ws.id, person_id: who.personId });
      await refused(who, 'my_assignments', { ws: s.ws.id }, 'NOT_FOUND');
      await ok(who, 'accept_invitation', { invitation_id: who.personId });
    }
    const back = await ok(victim, 'my_assignment', { ws: s.ws.id, assignment_id: s.assignment.peer1 });
    assert.equal(back.answers.find((a: any) => a.textValue)?.textValue, SECRET);
    await ok(victim, 'submit_assignment', { ws: s.ws.id, assignment_id: s.assignment.peer1 });
    const opened = await ok(fresh, 'my_assignment', { ws: s.ws.id, assignment_id: s.assignment.peer2 });
    assert.equal(opened.canAnswer, true, 'a sealed, unopened review opens for the subject it was sealed to');
    assert.equal((await ok(fresh, 'my_assignments', { ws: s.ws.id })).items[0].heldByAnotherAccount, false);
  });
});

describe('direct-update-of-answerer-refused', () => {
  test('even the owner of the database cannot hand an opened or sealed review to another subject', async () => {
    const s = await victims('direct');
    for (const id of [s.assignment.peer0, s.assignment.peer1]) {
      assert.equal((await failure(`update app.assignments set answerer_sub = 'intruder' where id = $1`, [id]))?.code, 'ORBAS');
      assert.equal((await failure(`update app.assignments set answerer_sub = null where id = $1`, [id]))?.code, 'ORBAS');
    }
    assert.equal((await failure(
      `insert into app.responses (assignment_id, question_id, workspace_id, numeric_value) values ($1, 'x', $2, 1)`, [s.assignment.peer2, s.ws.id],
    ))?.code, 'ORBRS', 'no answer under a review nobody opened');
    assert.equal((await failure(`update app.assignments set status = 'IN_PROGRESS' where id = $1`, [s.assignment.peer2]))?.code, '23514');
    assert.equal((await failure(`update app.people set google_sub = 'intruder' where id = $1`, [s.peers[0].personId]))?.code, 'ORBPB');
  });
});

describe('answers have no door', () => {
  test('no function returns another person\'s answer to any role, during the run or after it', async () => {
    const s = await victims('door');
    const look = async (stage: string) => {
      const reads = functions().filter((rpc) => !['write', 'create', 'answer'].includes(rpc.kind) || rpc.name === 'export_workspace');
      for (const who of [s.owner, s.boss, s.ratee, s.peers[2]]) {
        for (const rpc of reads) {
          for (const assignment_id of [s.assignment.peer0, s.assignment.peer1]) {
            const out = await call(who, rpc.name, argsFor(rpc, {
              ws: s.ws.id, cycle_id: s.cycleId, assignment_id, survey_id: s.survey.surveyId, version_id: s.survey.versionId,
              person_id: s.peers[0].personId,
            }));
            assert.ok(!JSON.stringify(out.body).includes(SECRET), `${rpc.name} as ${who.label} ${stage} shows an answer`);
          }
        }
      }
    };
    await look('during the run');
    await ok(s.owner, 'close_cycle', { ws: s.ws.id, cycle_id: s.cycleId });
    await look('after close');
    const exported = await ok(s.owner, 'export_workspace', { ws: s.ws.id });
    assert.deepEqual(exported.myAnswers, []);
    assert.equal(exported.cycles[0].assignments.length, 5);
  });
});
