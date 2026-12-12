// Attack: reach another workspace's questionnaires, templates, runs,
// assignments and answers from inside one's own. An identifier of workspace B
// named in workspace A is as unknown as one that names nothing, word for word,
// and nothing of B changes.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ok, refused } from '../helpers/expect.ts';
import { call } from '../helpers/rest.ts';
import { design, publishedTemplate, type PublishedTemplate } from '../helpers/designs.ts';
import { answer, cycleBody, review, scene, type Scene } from '../helpers/domain.ts';
import { newId } from '../helpers/tokens.ts';
import { argsFor, functions, snapshot, suite, type Rpc } from '../helpers/world.ts';

suite();

let a: Scene;
let b: Scene;
let bTemplate: PublishedTemplate;
let designText: string;
const ID_ARGS = ['survey_id', 'version_id', 'template_id', 'cycle_id', 'assignment_id', 'ratee_id'];

before(async () => {
  a = await scene({ label: 'ten-a' });
  b = await scene({ label: 'ten-b' });
  await review(b, b.peers[0], b.assignment.peer0, 'Workspace B only.', false);
  designText = await design();
  bTemplate = await publishedTemplate(b.ws, 'B house', designText);
});

const theirs = () => ({
  survey_id: b.survey.surveyId, version_id: b.survey.versionId, template_id: bTemplate.id,
  cycle_id: b.cycleId, assignment_id: b.assignment.peer0, ratee_id: b.ratee.personId,
});

describe('a row of workspace B named inside workspace A', () => {
  test('every function that takes an identifier of the domain answers as for one that names nothing', async () => {
    const digest = await snapshot(b.ws.id);
    // coach_status is the one function that answers a run that is not the caller's with 200: its
    // answer is `offered: false` for every reason, a row of B and no row alike.
    for (const cycle_id of [b.cycleId, newId()]) {
      assert.deepEqual((await ok(a.owner, 'coach_status', { ws: a.ws.id, cycle_id })).offered, false);
    }
    const byId = functions().filter((rpc: Rpc) => rpc.name !== 'coach_status' && rpc.args.some((arg) => ID_ARGS.includes(arg.name)));
    assert.equal(byId.length, 39, byId.map((rpc) => rpc.name).join(', '));
    let attempts = 0;
    for (const who of [a.owner, a.peers[0]]) {
      for (const rpc of byId) {
        // Each identifier of B alone, with the others naming rows of A, so that
        // no earlier lookup hides the one under test.
        for (const name of rpc.args.map((arg) => arg.name).filter((each) => ID_ARGS.includes(each))) {
          const ours: Record<string, any> = {
            ws: a.ws.id, survey_id: a.survey.surveyId, version_id: a.survey.versionId, cycle_id: a.cycleId,
            assignment_id: a.assignment.peer0, ratee_id: a.ratee.personId, confirm_name: 'x',
            definition: designText,
            assignment_rows: JSON.stringify([{ raterId: a.boss.personId, rateeId: a.ratee.personId, raterGroupType: 'PEER' }]),
            body: JSON.stringify({ title: 'x', description: null, displayMode: 'SEQUENTIAL', sections: [] }),
          };
          const real = await call(who, rpc.name, argsFor(rpc, { ...ours, [name]: (theirs() as any)[name] }));
          const nowhere = await call(who, rpc.name, argsFor(rpc, { ...ours, [name]: newId() }));
          attempts += 1;
          assert.deepEqual(real.body, nowhere.body, `${rpc.name}(${name}) as ${who.label} tells a row of B from none`);
          assert.ok(real.status >= 400 && real.status < 500, `${rpc.name}(${name}): HTTP ${real.status} ${JSON.stringify(real.body)}`);
          assert.ok(!JSON.stringify(real.body).includes('Workspace B only'));
        }
      }
    }
    assert.equal(attempts, 88);
    assert.equal(await snapshot(b.ws.id), digest, 'workspace B is as it was');
  });

  test('a body that points at workspace B is refused as if B did not exist', async () => {
    const digest = await snapshot(b.ws.id);
    const version = await refused(a.owner, 'create_cycle', { ws: a.ws.id, body: JSON.stringify(cycleBody(b.survey.versionId)) }, 'CYCLE_SURVEY_VERSION_NOT_AVAILABLE');
    assert.deepEqual(version, { reason: 'NOT_FOUND' });
    const draft = await scene({ label: 'ten-draft', until: 'DRAFT' });
    const at = { ws: draft.ws.id, cycle_id: draft.cycleId };
    const people = await refused(draft.owner, 'set_cycle_ratees', { ...at, people: JSON.stringify([draft.ratee.personId, b.ratee.personId]) }, 'CYCLE_PERSON_NOT_AVAILABLE');
    assert.deepEqual(people.notFoundUserIds, [b.ratee.personId]);
    const row = (raterId: string, rateeId: string) => JSON.stringify([{ raterId, rateeId, raterGroupType: 'PEER' }]);
    await refused(draft.owner, 'add_assignments', { ...at, assignment_rows: row(b.peers[0].personId!, draft.ratee.personId!) }, 'CYCLE_PERSON_NOT_AVAILABLE');
    await refused(draft.owner, 'add_assignments', { ...at, assignment_rows: row(draft.peers[0].personId!, b.ratee.personId!) }, 'ASSIGNMENT_RATEE_NOT_IN_CYCLE');
    await refused(draft.owner, 'bind_template', { ...at, version_id: bTemplate.versionId }, 'NOT_FOUND');
    const filtered = await ok(a.owner, 'cycle_assignments', { ws: a.ws.id, cycle_id: a.cycleId, filter: JSON.stringify({ raterId: b.peers[0].personId }) });
    assert.deepEqual(filtered.items, []);
    // An answer to a question of B's questionnaire is not one of A's.
    await ok(a.peers[0], 'my_assignment', { ws: a.ws.id, assignment_id: a.assignment.peer0 });
    const foreign = await refused(
      a.peers[0], 'save_answers',
      { ws: a.ws.id, assignment_id: a.assignment.peer0, save_counter: 0, answers: JSON.stringify([answer(b.survey.q.Listens, 3)]) },
      'ASSIGNMENT_ANSWERS_NOT_VALID',
    );
    assert.equal(foreign.answers[0].reason, 'QUESTION_NOT_IN_SURVEY');
    assert.equal(await snapshot(b.ws.id), digest);
  });

  test('names and titles taken in B are free in A; lists of A show nothing of B', async () => {
    const title = b.survey.definition.title;
    await ok(a.owner, 'create_survey', { ws: a.ws.id, body: JSON.stringify({ title }) });
    const titles = (await ok(a.owner, 'surveys', { ws: a.ws.id })).items.map((item: any) => item.title);
    assert.ok(titles.includes(title));
    const marks = [b.ws.id, b.cycleId, b.survey.versionId, b.survey.surveyId, bTemplate.id, b.assignment.peer0, 'B house', b.ratee.personId!];
    for (const who of [a.owner, a.boss, a.peers[0]]) {
      for (const rpc of functions().filter((each) => !['write', 'create', 'answer'].includes(each.kind))) {
        const out = await call(who, rpc.name, argsFor(rpc, {
          ws: a.ws.id, cycle_id: a.cycleId, survey_id: a.survey.surveyId, version_id: a.survey.versionId,
          assignment_id: a.assignment.peer0, person_id: a.ratee.personId,
        }));
        const text = JSON.stringify(out.body);
        for (const mark of marks) {
          assert.ok(!text.includes(mark), `${rpc.name} as ${who.label} shows ${mark}`);
        }
      }
    }
  });
});
