import type {
  LandingPage,
  ReviewSessionDetail,
  SaveReviewSessionAnswersResult,
  SubmitReviewSessionResult,
} from '@orbit360/contract';
import { answersTo } from '../testing/answering';
import {
  CYCLES,
  PEOPLE,
  harness,
  type Harness,
  type PersonKey,
} from '../testing/harness';

const { active, closed } = CYCLES;
type Detail = ReviewSessionDetail;
type Saved = SaveReviewSessionAnswersResult;
type Submitted = SubmitReviewSessionResult;

/** The one review session a person has in the active cycle. */
function sessionOf(demo: Harness, person: PersonKey): string {
  const { items } = demo.as(person).get<LandingPage>('/assignments/mine').data;
  const entry = items.find((each) => each.kind === 'REVIEW_SESSION');
  if (entry?.kind !== 'REVIEW_SESSION')
    throw new Error(`${person} has no review session.`);
  return entry.reviewSession.id;
}

/** Kofi reviews three peers in the active cycle: Rafael is submitted, Sana and Aroha are not started. */
function kofis() {
  const demo = harness();
  const id = sessionOf(demo, 'kofi');
  const at = (rest = '') => `/review-sessions/${id}${rest}`;
  const detail = demo.get<Detail>(at()).data;
  const member = (name: PersonKey) => {
    const found = detail.members.find(
      (each) => each.ratee.displayName === PEOPLE[name].displayName,
    );
    if (!found) throw new Error(`No member about ${name}.`);
    return found;
  };
  return { demo, at, detail, member };
}

const full = (detail: Detail) =>
  answersTo(detail.survey, { level: 1, comment: 'Clear and fair.' });

describe('opening a review session', () => {
  it('gives its rater the questionnaire once and every member with its own answers and counter', () => {
    const { detail, demo } = kofis();
    expect(detail.state).toBe('PARTLY_SUBMITTED');
    expect(detail.survey).toEqual(
      demo.backend.store.read().surveyVersions[0].definition,
    );
    expect(
      detail.members.map(({ ratee, position, status }) => [
        ratee.displayName,
        position,
        status,
      ]),
    ).toEqual([
      [PEOPLE.aroha.displayName, 1, 'PENDING'],
      [PEOPLE.rafael.displayName, 2, 'SUBMITTED'],
      [PEOPLE.sana.displayName, 3, 'PENDING'],
    ]);
    expect(detail.members[0]).toMatchObject({
      saveCounter: 0,
      answers: [],
      raterGroupType: 'PEER',
    });
    expect(detail.members[1].answers.length).toBeGreaterThan(0);
  });

  it('is not found for anyone but its rater, an administrator included', () => {
    const { demo, at } = kofis();
    for (const person of ['mei', 'priya', 'morgan'] as const) {
      expect(demo.as(person).get(at()).error?.code).toBe('NOT_FOUND');
    }
    expect(demo.as(null).get(at()).status).toBe(401);
  });

  it('opens for reading once the cycle is closed, without what was saved and never submitted', () => {
    const demo = harness();
    const id = sessionOf(demo, 'tomasz');
    demo.as('priya').post(`/cycles/${active.id}/close`);
    const { status, data } = demo
      .as('tomasz')
      .get<Detail>(`/review-sessions/${id}`);
    expect(status).toBe(200);
    expect(data.cycle.status).toBe('CLOSED');
    const unfinished = data.members.find(
      ({ status: state }) => state === 'IN_PROGRESS',
    );
    expect(unfinished?.answers).toEqual([]);
    expect(unfinished?.progress.answeredCount).toBeGreaterThan(0);
  });
});

describe('saving a review session', () => {
  it('stores the answers of several members in one request, each with its own counter', () => {
    const { demo, at, detail, member } = kofis();
    const [first, second] = full(detail);
    const saved = demo.patch<Saved>(at('/answers'), {
      members: [
        {
          assignmentId: member('sana').assignmentId,
          saveCounter: 0,
          answers: [first, second],
        },
        {
          assignmentId: member('aroha').assignmentId,
          saveCounter: 0,
          answers: [first],
        },
      ],
    });
    expect(saved.status).toBe(200);
    expect(saved.data).toEqual({
      savedAt: '2026-12-10T02:00:00.000Z',
      members: [
        {
          assignmentId: member('sana').assignmentId,
          status: 'IN_PROGRESS',
          saveCounter: 1,
        },
        {
          assignmentId: member('aroha').assignmentId,
          status: 'IN_PROGRESS',
          saveCounter: 1,
        },
      ],
      refused: [],
    });
    const after = demo.get<Detail>(at()).data;
    expect(after.members.map(({ answers }) => answers.length)).toEqual([
      1,
      detail.members[1].answers.length,
      2,
    ]);
  });

  it('refuses every answer of a member that is submitted or behind, inside the success, and stores the rest', () => {
    const { demo, at, detail, member } = kofis();
    const [first] = full(detail);
    const saved = demo.patch<Saved>(at('/answers'), {
      members: [
        {
          assignmentId: member('rafael').assignmentId,
          saveCounter: 1,
          answers: [first],
        },
        {
          assignmentId: member('sana').assignmentId,
          saveCounter: 7,
          answers: [first],
        },
        {
          assignmentId: member('aroha').assignmentId,
          saveCounter: 0,
          answers: [{ ...first, numericValue: 0 }, full(detail)[1]],
        },
      ],
    }).data;
    expect(saved.refused).toEqual([
      {
        assignmentId: member('rafael').assignmentId,
        questionId: first.questionId,
        reason: 'ASSIGNMENT_ALREADY_SUBMITTED',
      },
      {
        assignmentId: member('sana').assignmentId,
        questionId: first.questionId,
        reason: 'ASSIGNMENT_OUT_OF_DATE',
      },
      {
        assignmentId: member('aroha').assignmentId,
        questionId: first.questionId,
        reason: 'RATING_NOT_ON_SCALE',
      },
    ]);
    expect(
      saved.members.map(({ status, saveCounter }) => [status, saveCounter]),
    ).toEqual([
      ['SUBMITTED', 1],
      ['PENDING', 0],
      ['IN_PROGRESS', 1],
    ]);
  });

  it('refuses a request that names an assignment outside the review session, and stores nothing', () => {
    const { demo, at, detail, member } = kofis();
    const outside = active.assignments.find((each) => each.rater === 'mei')?.id;
    const refused = demo.patch(at('/answers'), {
      members: [
        {
          assignmentId: member('sana').assignmentId,
          saveCounter: 0,
          answers: [full(detail)[0]],
        },
        { assignmentId: outside, saveCounter: 0, answers: [full(detail)[0]] },
      ],
    });
    expect(refused.status).toBe(400);
    expect(refused.error?.code).toBe('ASSIGNMENT_NOT_IN_REVIEW_SESSION');
    expect(demo.get<Detail>(at()).data.members[2].answers).toEqual([]);
  });

  it.each([
    [{ members: [] }, 'members'],
    [{}, 'members'],
    [
      { members: [{ assignmentId: 'x', saveCounter: 0, answers: [] }] },
      'members.0.assignmentId',
    ],
  ])('refuses a save of the wrong shape, naming the field', (body, path) => {
    const { demo, at } = kofis();
    const refused = demo.patch(at('/answers'), body);
    expect(refused.status).toBe(400);
    const { fields } = refused.error?.details as { fields: { path: string }[] };
    expect(fields.map((field) => field.path)).toContain(path);
  });
});

describe('submitting through a review session', () => {
  const filled = () => {
    const scene = kofis();
    const { demo, at, detail, member } = scene;
    demo.patch(at('/answers'), {
      members: [
        {
          assignmentId: member('sana').assignmentId,
          saveCounter: 0,
          answers: full(detail),
        },
      ],
    });
    return scene;
  };

  it('submits one member alone, leaving the others as they are', () => {
    const { demo, at, member } = filled();
    const sana = member('sana').assignmentId;
    const { status, data } = demo.post<Submitted>(
      at(`/members/${sana}/submit`),
      { saveCounter: 1 },
    );
    expect(status).toBe(200);
    expect(data).toEqual({
      state: 'PARTLY_SUBMITTED',
      submissions: [
        {
          assignmentId: sana,
          submittedAt: '2026-12-10T02:00:00.000Z',
          wasAlreadySubmitted: false,
        },
      ],
    });
    const repeat = demo.post<Submitted>(at(`/members/${sana}/submit`), {
      saveCounter: 0,
    }).data;
    expect(repeat.submissions[0].wasAlreadySubmitted).toBe(true);
  });

  it('refuses one member that lacks a required answer with the code of a single form', () => {
    const { demo, at, member } = kofis();
    const refused = demo.post(
      at(`/members/${member('aroha').assignmentId}/submit`),
      { saveCounter: 0 },
    );
    expect(refused.status).toBe(409);
    expect(refused.error?.code).toBe('ASSIGNMENT_ANSWERS_NEEDED');
  });

  it('submits everyone together or nobody: one member incomplete refuses them all', () => {
    const { demo, at, member, detail } = filled();
    const named = [
      { assignmentId: member('sana').assignmentId, saveCounter: 1 },
      { assignmentId: member('aroha').assignmentId, saveCounter: 0 },
    ];
    const refused = demo.post(at('/submit'), { members: named });
    expect(refused.status).toBe(409);
    expect(refused.error?.code).toBe('REVIEW_SESSION_NOT_COMPLETE');
    const { assignments } = refused.error?.details as {
      assignments: { assignmentId: string }[];
    };
    expect(assignments.map(({ assignmentId }) => assignmentId)).toEqual([
      member('aroha').assignmentId,
    ]);
    expect(demo.get<Detail>(at()).data.members[2].status).toBe('IN_PROGRESS');

    demo.patch(at('/answers'), {
      members: [
        {
          assignmentId: member('aroha').assignmentId,
          saveCounter: 0,
          answers: full(detail),
        },
      ],
    });
    const done = demo.post<Submitted>(at('/submit'), {
      members: [named[0], { ...named[1], saveCounter: 1 }],
    });
    expect(done.data.state).toBe('SUBMITTED');
    expect(
      done.data.submissions.map(
        ({ wasAlreadySubmitted }) => wasAlreadySubmitted,
      ),
    ).toEqual([false, false]);
  });

  it('treats a member not named, or named with an old counter, as out of date', () => {
    const { demo, at, member } = filled();
    const refused = demo.post(at('/submit'), {
      members: [{ assignmentId: member('sana').assignmentId, saveCounter: 1 }],
    });
    expect(refused.error).toMatchObject({
      code: 'ASSIGNMENT_OUT_OF_DATE',
      details: { assignmentIds: [member('aroha').assignmentId] },
    });
  });

  it('refuses a save and a submission once the cycle is closed', () => {
    const { demo, at, member, detail } = filled();
    demo.as('priya').post(`/cycles/${active.id}/close`);
    demo.as('kofi');
    const sana = member('sana').assignmentId;
    expect(
      demo.patch(at('/answers'), {
        members: [
          { assignmentId: sana, saveCounter: 1, answers: [full(detail)[0]] },
        ],
      }).error?.code,
    ).toBe('ASSIGNMENT_CYCLE_CLOSED');
    expect(
      demo.post(at(`/members/${sana}/submit`), { saveCounter: 1 }).error?.code,
    ).toBe('ASSIGNMENT_CYCLE_CLOSED');
  });
});

describe('the seeded review sessions', () => {
  it('hold two to five assignments of one rater in one cycle, none of them a self-assessment', () => {
    const state = harness().backend.store.read();
    expect(state.reviewSessions.length).toBeGreaterThan(0);
    for (const session of state.reviewSessions) {
      const members = state.assignments.filter(
        ({ reviewSessionId }) => reviewSessionId === session.id,
      );
      expect(members.length).toBeGreaterThanOrEqual(2);
      expect(members.length).toBeLessThanOrEqual(5);
      expect(
        members.map(({ sessionPosition }) => sessionPosition).sort(),
      ).toEqual(members.map((_, index) => index + 1));
      for (const member of members) {
        expect(member).toMatchObject({
          raterId: session.raterId,
          cycleId: session.cycleId,
        });
        expect(member.raterGroupType).not.toBe('SELF');
      }
    }
    expect(
      state.reviewSessions.some(({ cycleId }) => cycleId === closed.id),
    ).toBe(true);
  });
});
