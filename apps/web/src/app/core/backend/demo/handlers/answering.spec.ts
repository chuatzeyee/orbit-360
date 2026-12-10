import type {
  AssignmentDetail as Detail,
  LandingPage,
  SaveAnswersResult as Saved,
  SubmitAssignmentResult as Submitted,
} from '@orbit360/contract';
import { CYCLES, PEOPLE, harness } from '../testing/harness';

const { active } = CYCLES;

const landing = (person: Parameters<ReturnType<typeof harness>['as']>[0]) =>
  harness().as(person).get<LandingPage>('/assignments/mine');

describe('my feedback: what is asked of the signed-in person', () => {
  it('asks for a signed-in person', () => {
    expect(harness().get('/assignments/mine').status).toBe(401);
  });

  it('lists a person’s own assignments in the active cycle, those still to do first', () => {
    const { status, data } = landing('rafael');
    expect(status).toBe(200);
    expect(data.today).toBe('2026-12-10');
    // His self-assessment and the one colleague he reviews: each a form of its own.
    const statuses = data.items.map((entry) =>
      entry.kind === 'ASSIGNMENT' ? entry.assignment.status : 'SESSION',
    );
    expect(statuses).toEqual(['PENDING', 'SUBMITTED']);
  });

  it('gathers the people one rater reviews into one review session, each assignment offered once', () => {
    const { data } = landing('kofi');
    const mine = active.assignments.filter((each) => each.rater === 'kofi');
    expect(data.items).toHaveLength(1);
    const [entry] = data.items;
    if (entry.kind !== 'REVIEW_SESSION') throw new Error('Not a session.');
    expect(entry.reviewSession.state).toBe('PARTLY_SUBMITTED');
    expect(
      entry.reviewSession.members.map((member) => member.assignmentId).sort(),
    ).toEqual(mine.map((each) => each.id).sort());
    expect(entry.reviewSession.members.map(({ position }) => position)).toEqual(
      [1, 2, 3],
    );
  });

  it('describes each assignment to its rater: the ratee by name, the group, its anonymity and progress', () => {
    const { data } = landing('tomasz');
    const [entry] = data.items;
    if (entry.kind !== 'REVIEW_SESSION') throw new Error('Not a session.');
    expect(entry.reviewSession).toMatchObject({
      cycle: {
        id: active.id,
        name: 'Autumn feedback round',
        dueDate: '2026-12-28',
        status: 'ACTIVE',
      },
      surveyTitle: 'Working together',
      isOverdue: false,
    });
    const aboutHelena = entry.reviewSession.members.find(
      (each) => each.ratee.displayName === 'Helena Brook',
    );
    expect(aboutHelena).toMatchObject({
      raterGroupType: 'DIRECT_REPORT',
      anonymity: { isAnonymous: true, minimum: 3 },
      status: 'IN_PROGRESS',
      submittedAt: null,
    });
    expect(aboutHelena?.progress).toMatchObject({
      questionCount: 21,
      required: 16,
      answered: 8,
    });
    expect(aboutHelena?.progress.sections).toHaveLength(4);
  });

  it('never tells a rater who a ratee is beyond their name', () => {
    const text = JSON.stringify(landing('tomasz').data);
    expect(text).not.toContain(PEOPLE.helena.id);
    expect(text).not.toContain(PEOPLE.helena.email);
  });

  it('marks what is not submitted as overdue once the due date has passed', () => {
    const late = new Date('2026-12-29T02:00:00.000Z');
    const own = harness().as('rafael').at(late);
    const overdue = own
      .get<LandingPage>('/assignments/mine')
      .data.items.map((entry) =>
        entry.kind === 'ASSIGNMENT' ? entry.assignment.isOverdue : null,
      );
    expect(overdue).toEqual([true, false]);
    const together = harness().as('kofi').at(late);
    const [entry] = together.get<LandingPage>('/assignments/mine').data.items;
    expect(
      entry.kind === 'REVIEW_SESSION' && entry.reviewSession.isOverdue,
    ).toBe(true);
  });

  it('lists nothing from a cycle that is not active', () => {
    const demo = harness().as('kofi');
    demo.backend.store.apply((state) => {
      state.cycles = state.cycles.map((cycle) =>
        cycle.id === active.id ? { ...cycle, status: 'DRAFT' } : cycle,
      );
    });
    expect(demo.get<LandingPage>('/assignments/mine').data.items).toEqual([]);
  });
});

// ─── One assignment: opening, saving, submitting ────────────────────────────

const idOf = (rater: string, ratee: string, cycle = active): string => {
  const found = cycle.assignments.find(
    (each) => each.rater === rater && each.ratee === ratee,
  );
  if (!found) throw new Error(`No assignment of ${rater} about ${ratee}.`);
  return found.id;
};

/** Rafael's own self-assessment in the active cycle: pending, with nothing stored. */
const rafaelSelf = idOf('rafael', 'rafael');
const address = (id: string, rest = '') => `/assignments/${id}${rest}`;

const blank = { numericValue: null, textValue: null, selectedOptionIds: null };

/** An answer that fits each required question of the form. */
function completeAnswers(detail: Detail) {
  return detail.survey.sections
    .flatMap((section) => section.questions)
    .filter((question) => question.isRequired)
    .map((question) =>
      question.type === 'RATING'
        ? {
            ...blank,
            questionId: question.id,
            numericValue: question.scale.min,
          }
        : question.type === 'MCQ'
          ? {
              ...blank,
              questionId: question.id,
              selectedOptionIds: [question.options[0].id],
            }
          : { ...blank, questionId: question.id, textValue: 'Steady work.' },
    );
}

describe('opening one assignment', () => {
  it('gives its rater the frozen questionnaire version, the stored answers and the save counter', () => {
    const demo = harness().as('rafael');
    const { status, data } = demo.get<Detail>(address(rafaelSelf));
    expect(status).toBe(200);
    expect(data).toMatchObject({
      id: rafaelSelf,
      raterGroupType: 'SELF',
      status: 'PENDING',
      saveCounter: 0,
      answers: [],
      surveyTitle: 'Working together',
      anonymity: { isAnonymous: false, minimum: null },
    });
    const version = demo.backend.store.read().surveyVersions[0];
    expect(data.survey).toEqual(version.definition);
  });

  it('is not found for anyone but its rater, an administrator included', () => {
    for (const person of ['kofi', 'priya', 'morgan', 'tomasz'] as const) {
      const answered = harness().as(person).get(address(rafaelSelf));
      expect(answered.status).toBe(404);
      expect(answered.error?.code).toBe('NOT_FOUND');
    }
    expect(harness().get(address(rafaelSelf)).status).toBe(401);
  });

  it('opens what was submitted in a closed cycle, and refuses what was not', () => {
    const { closed } = CYCLES;
    const submitted = idOf('kofi', 'kofi', closed);
    const read = harness().as('kofi').get<Detail>(address(submitted));
    expect(read.status).toBe(200);
    expect(read.data.status).toBe('SUBMITTED');
    expect(read.data.answers.length).toBeGreaterThan(0);

    const unfinished = idOf('sana', 'mei', closed);
    const refused = harness().as('sana').get(address(unfinished));
    expect(refused.status).toBe(409);
    expect(refused.error?.code).toBe('ASSIGNMENT_CYCLE_CLOSED');
  });
});

describe('saving answers to one assignment', () => {
  const open = () => {
    const demo = harness().as('rafael');
    return { demo, detail: demo.get<Detail>(address(rafaelSelf)).data };
  };

  it('stores what fits, moves the counter by one and the status to in progress', () => {
    const { demo, detail } = open();
    const [first, second] = completeAnswers(detail);
    const saved = demo.patch<Saved>(address(rafaelSelf, '/answers'), {
      saveCounter: 0,
      answers: [first, second],
    });
    expect(saved.status).toBe(200);
    expect(saved.data).toEqual({
      savedAt: '2026-12-10T02:00:00.000Z',
      status: 'IN_PROGRESS',
      saveCounter: 1,
      refused: [],
    });
    const again = demo.get<Detail>(address(rafaelSelf)).data;
    expect(again.saveCounter).toBe(1);
    expect(again.answers).toHaveLength(2);
    expect(again.progress.answered).toBe(2);
  });

  it('refuses one answer by the engine’s rule, inside the success, and stores the rest', () => {
    const { demo, detail } = open();
    const [first, second] = completeAnswers(detail);
    const saved = demo.patch<Saved>(address(rafaelSelf, '/answers'), {
      saveCounter: 0,
      answers: [{ ...first, numericValue: 99 }, second],
    });
    expect(saved.data.refused).toEqual([
      { questionId: first.questionId, reason: 'RATING_NOT_ON_SCALE' },
    ]);
    expect(saved.data.saveCounter).toBe(1);
    expect(demo.get<Detail>(address(rafaelSelf)).data.answers).toHaveLength(1);
  });

  it('stores nothing and gives no time where every answer is refused', () => {
    const { demo, detail } = open();
    const [first] = completeAnswers(detail);
    const saved = demo.patch<Saved>(address(rafaelSelf, '/answers'), {
      saveCounter: 0,
      answers: [{ ...first, numericValue: 2.5 }],
    });
    expect(saved.data).toMatchObject({
      savedAt: null,
      status: 'PENDING',
      saveCounter: 0,
    });
  });

  it('removes an answer that is cleared, without moving the status back', () => {
    const { demo, detail } = open();
    const [first] = completeAnswers(detail);
    demo.patch(address(rafaelSelf, '/answers'), {
      saveCounter: 0,
      answers: [first],
    });
    const cleared = demo.patch<Saved>(address(rafaelSelf, '/answers'), {
      saveCounter: 1,
      answers: [{ ...blank, questionId: first.questionId }],
    });
    expect(cleared.data).toMatchObject({
      status: 'IN_PROGRESS',
      saveCounter: 2,
    });
    expect(demo.get<Detail>(address(rafaelSelf)).data.answers).toEqual([]);
  });

  it('refuses a save that states a counter that is not the stored one', () => {
    const { demo, detail } = open();
    const [first] = completeAnswers(detail);
    const stale = demo.patch(address(rafaelSelf, '/answers'), {
      saveCounter: 3,
      answers: [first],
    });
    expect(stale.status).toBe(409);
    expect(stale.error).toMatchObject({
      code: 'ASSIGNMENT_OUT_OF_DATE',
      details: { assignmentIds: [rafaelSelf] },
    });
    expect(demo.get<Detail>(address(rafaelSelf)).data.answers).toEqual([]);
  });

  it.each([
    [{ saveCounter: 0, answers: [] }, 'answers'],
    [
      { saveCounter: -1, answers: [{ ...blank, questionId: rafaelSelf }] },
      'saveCounter',
    ],
    [
      { saveCounter: 0, answers: [{ questionId: rafaelSelf }] },
      'answers.0.numericValue',
    ],
    [
      {
        saveCounter: 0,
        answers: [{ ...blank, questionId: rafaelSelf }],
        raterId: rafaelSelf,
      },
      'raterId',
    ],
    [
      {
        saveCounter: 0,
        answers: [
          { ...blank, questionId: rafaelSelf },
          { ...blank, questionId: rafaelSelf },
        ],
      },
      'answers',
    ],
  ])('refuses a save of the wrong shape, naming the field', (body, path) => {
    const refused = harness()
      .as('rafael')
      .patch(address(rafaelSelf, '/answers'), body);
    expect(refused.status).toBe(400);
    const { fields } = refused.error?.details as { fields: { path: string }[] };
    expect(fields.map((field) => field.path)).toContain(path);
  });
});

describe('submitting one assignment', () => {
  const filled = () => {
    const demo = harness().as('rafael');
    const detail = demo.get<Detail>(address(rafaelSelf)).data;
    demo.patch(address(rafaelSelf, '/answers'), {
      saveCounter: 0,
      answers: completeAnswers(detail),
    });
    return demo;
  };

  it('refuses while a required question has no answer, naming the questions', () => {
    const demo = harness().as('rafael');
    const refused = demo.post(address(rafaelSelf, '/submit'), {
      saveCounter: 0,
    });
    expect(refused.status).toBe(409);
    expect(refused.error?.code).toBe('ASSIGNMENT_ANSWERS_NEEDED');
    const details = refused.error?.details as {
      assignment: { assignmentId: string; questionIds: string[] };
    };
    expect(details.assignment.assignmentId).toBe(rafaelSelf);
    expect(details.assignment.questionIds).toHaveLength(16);
  });

  it('submits once what is stored, and a repeat is a success that changes nothing', () => {
    const demo = filled();
    const first = demo.post<Submitted>(address(rafaelSelf, '/submit'), {
      saveCounter: 1,
    });
    expect(first.status).toBe(200);
    expect(first.data.wasAlreadySubmitted).toBe(false);
    expect(first.data.assignment).toMatchObject({
      id: rafaelSelf,
      status: 'SUBMITTED',
      submittedAt: '2026-12-10T02:00:00.000Z',
    });

    demo.at(new Date('2026-12-11T02:00:00.000Z'));
    const repeat = demo.post<Submitted>(address(rafaelSelf, '/submit'), {
      saveCounter: 0,
    });
    expect(repeat.data.wasAlreadySubmitted).toBe(true);
    expect(repeat.data.assignment.submittedAt).toBe('2026-12-10T02:00:00.000Z');
  });

  it('refuses a submission whose counter is behind, and a save after submission', () => {
    const demo = filled();
    const behind = demo.post(address(rafaelSelf, '/submit'), {
      saveCounter: 0,
    });
    expect(behind.error?.code).toBe('ASSIGNMENT_OUT_OF_DATE');

    demo.post(address(rafaelSelf, '/submit'), { saveCounter: 1 });
    const detail = demo.get<Detail>(address(rafaelSelf)).data;
    const late = demo.patch(address(rafaelSelf, '/answers'), {
      saveCounter: 1,
      answers: [completeAnswers(detail)[0]],
    });
    expect(late.status).toBe(409);
    expect(late.error?.code).toBe('ASSIGNMENT_ALREADY_SUBMITTED');
  });

  it('refuses a save and a submission once the cycle is closed', () => {
    const demo = filled();
    demo.as('priya').post(`/cycles/${active.id}/close`);
    demo.as('rafael');
    const detail = harness().as('rafael').get<Detail>(address(rafaelSelf)).data;
    expect(
      demo.patch(address(rafaelSelf, '/answers'), {
        saveCounter: 1,
        answers: [completeAnswers(detail)[0]],
      }).error?.code,
    ).toBe('ASSIGNMENT_CYCLE_CLOSED');
    expect(
      demo.post(address(rafaelSelf, '/submit'), { saveCounter: 1 }).error?.code,
    ).toBe('ASSIGNMENT_CYCLE_CLOSED');
  });

  it('writes no audit entry for a save or a submission', () => {
    const demo = filled();
    demo.post(address(rafaelSelf, '/submit'), { saveCounter: 1 });
    const actions = demo.backend.store
      .read()
      .auditEntries.map(({ action }) => action);
    expect(actions.every((action) => action === 'SIGN_IN_SUCCEEDED')).toBe(
      true,
    );
  });
});
