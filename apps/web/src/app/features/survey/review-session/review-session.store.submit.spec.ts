import type { SubmitReviewSessionResult } from '@orbit360/contract';
import { NoAnswer } from '../../../core/api/api-failure';
import { rating } from '../form/answers';
import { refused } from '../testing/assignments.fixture';
import { fieldIdOf } from './review-session.state';
import {
  AT_10_47,
  LISE,
  NURUL,
  ONE_THING,
  PATTERN,
  RAJESH,
  REPORTS_TO_RATER,
  STATEMENTS,
  TAN,
  aMember,
  aSession,
  firstAnswered,
  submitted,
} from './testing/review-session.fixture';
import { confirm, openStore } from './testing/review-session.stub';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const COMPLETE = { answers: firstAnswered(12) };

/** Tansy Wynn Lowe and Rajesh Keswick complete; Nurul Hartley two answers short; Lise Jo Hurst nothing. */
function twoReady() {
  return openStore(
    aSession([
      aMember(TAN, 1, 'Tansy Wynn Lowe', COMPLETE),
      aMember(RAJESH, 2, 'Rajesh Keswick', COMPLETE),
      aMember(NURUL, 3, 'Nurul Hartley', { answers: firstAnswered(10) }),
      aMember(LISE, 4, 'Lise Jo Hurst', REPORTS_TO_RATER),
    ]),
  );
}

function allReady() {
  return openStore(
    aSession([
      aMember(TAN, 1, 'Tansy Wynn Lowe', COMPLETE),
      aMember(RAJESH, 2, 'Rajesh Keswick', COMPLETE),
      aMember(NURUL, 3, 'Nurul Hartley', COMPLETE),
      aMember(LISE, 4, 'Lise Jo Hurst', { ...REPORTS_TO_RATER, ...COMPLETE }),
    ]),
  );
}

function answered(
  state: SubmitReviewSessionResult['state'],
  ...assignmentIds: (typeof TAN)[]
): SubmitReviewSessionResult {
  return {
    state,
    submissions: assignmentIds.map((assignmentId) => ({
      assignmentId,
      submittedAt: AT_10_47,
      wasAlreadySubmitted: false,
    })),
  };
}

/** Lets the promises of a confirmed submission run as far as they can. */
async function settled(): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
}

describe('ReviewSessionStore: submitting for one reviewee', () => {
  it('submits her alone by the route with her counter; she is then read-only and the others are as they were', async () => {
    const { store, api } = twoReady();

    store.pressSubmitOne(TAN);
    expect(store.confirming()).toBe(true);
    expect(store.asking().submitting.map((r) => r.name)).toEqual([
      'Tansy Wynn Lowe',
    ]);
    expect(store.asking().waiting.map((r) => r.name)).toEqual([
      'Rajesh Keswick',
      'Nurul Hartley',
      'Lise Jo Hurst',
    ]);

    void store.confirmSubmit();
    await settled();
    expect(api.submissions).toHaveLength(1);
    expect(api.submissions[0]).toMatchObject({
      one: TAN,
      request: { saveCounter: 12 },
    });
    expect(store.submitting()).toBe(true);

    api.submissions[0].answer.next(answered('PARTLY_SUBMITTED', TAN));
    await settled();

    expect(store.confirming()).toBe(false);
    expect(store.submitting()).toBe(false);
    expect(store.view()).toBe('FORM');
    expect(store.reviewees().map((r) => [r.condition, r.submittedAt])).toEqual([
      ['SUBMITTED', AT_10_47],
      ['EDITABLE', null],
      ['EDITABLE', null],
      ['EDITABLE', null],
    ]);
    expect(store.said()).toBe(
      'Feedback for Tansy Wynn Lowe submitted.',
    );
  });

  it('with two required answers missing nothing is sent, and the two are listed for him', () => {
    const { store, api } = twoReady();

    store.pressSubmitOne(NURUL);

    expect(store.confirming()).toBe(false);
    expect(api.submissions).toHaveLength(0);
    expect(store.summary()?.heading).toBe(
      'Two required answers are still missing for Nurul Hartley. Three optional questions have no answer.',
    );
    // Required first, then the optional questions he has no answer to.
    expect(store.summary()?.errors.slice(0, 2)).toEqual([
      {
        fieldId: fieldIdOf(NURUL, PATTERN.id),
        message: 'Question 12, Nurul Hartley',
      },
      {
        fieldId: fieldIdOf(NURUL, ONE_THING.id),
        message: 'Question 14, Nurul Hartley',
      },
    ]);
    expect(store.summary()?.errors.slice(2).map((e) => e.message)).toEqual([
      'Question 7, optional, no answer for Nurul Hartley',
      'Question 13, optional, no answer for Nurul Hartley',
      'Question 15, optional, no answer for Nurul Hartley',
    ]);
  });

  it('the server’s own refusal becomes the same list, from its details', async () => {
    const { store, api } = twoReady();
    store.pressSubmitOne(TAN);
    void store.confirmSubmit();
    await settled();

    api.submissions[0].answer.error(
      refused('ASSIGNMENT_ANSWERS_NEEDED', {
        assignment: { assignmentId: TAN, questionIds: [STATEMENTS[0].id] },
      }),
    );
    await settled();

    expect(store.confirming()).toBe(false);
    expect(store.reviewees()[0].condition).toBe('EDITABLE');
    expect(store.summary()).toEqual({
      heading: 'One required answer is still missing.',
      errors: [
        {
          fieldId: fieldIdOf(TAN, STATEMENTS[0].id),
          message: 'Question 1, Tansy Wynn Lowe',
        },
      ],
    });
  });
});

describe('ReviewSessionStore: "Submit feedback"', () => {
  it('is not available while a reviewee is incomplete: a press sends nothing and lists what is missing by reviewee', () => {
    const { store, api } = twoReady();

    expect(store.canSubmitAll()).toBe(false);
    store.pressSubmitAll();

    expect(store.confirming()).toBe(false);
    expect(api.submissions).toHaveLength(0);
    expect(store.summary()?.heading).toMatch(
      /^14 required answers are still missing\. /,
    );
    const required = store
      .summary()
      ?.errors.filter((e) => !e.message.includes('optional'));
    expect(required).toHaveLength(14);
    expect(required?.at(-1)).toEqual({
      fieldId: fieldIdOf(LISE, ONE_THING.id),
      message: 'Question 14, Lise Jo Hurst',
    });
  });

  it('submits all four by the route with each one’s counter, and the review session is then complete', async () => {
    const { store, api } = allReady();

    expect(store.canSubmitAll()).toBe(true);
    store.pressSubmitAll();
    expect(store.asking().submitting).toHaveLength(4);
    expect(store.asking().waiting).toEqual([]);

    void store.confirmSubmit();
    await settled();
    expect(api.submissions[0]).toMatchObject({
      one: null,
      request: {
        members: [TAN, RAJESH, NURUL, LISE].map((assignmentId) => ({
          assignmentId,
          saveCounter: 12,
        })),
      },
    });

    api.submissions[0].answer.next(
      answered('SUBMITTED', TAN, RAJESH, NURUL, LISE),
    );
    await settled();

    expect(store.view()).toBe('DONE');
    expect(store.reviewees().every((r) => r.condition === 'SUBMITTED')).toBe(
      true,
    );
    expect(store.canSave()).toBe(false);
  });

  it('waits only for the reviewees not yet submitted, and names only them', async () => {
    const { store, api } = openStore(
      aSession([
        submitted(TAN, 1, 'Tansy Wynn Lowe'),
        aMember(RAJESH, 2, 'Rajesh Keswick', COMPLETE),
        aMember(NURUL, 3, 'Nurul Hartley', COMPLETE),
      ]),
    );

    expect(store.canSubmitAll()).toBe(true);
    store.pressSubmitAll();
    void store.confirmSubmit();
    await settled();

    expect(api.submissions[0].request).toEqual({
      members: [
        { assignmentId: RAJESH, saveCounter: 12 },
        { assignmentId: NURUL, saveCounter: 12 },
      ],
    });
  });

  it('a change of a second ago is saved and confirmed before the submission, which states the new counter', async () => {
    const { store, api } = allReady();
    store.answer(TAN, STATEMENTS[0].id, rating(5));
    store.pressSubmitAll();

    void store.confirmSubmit();
    await settled();

    expect(api.saves).toHaveLength(1);
    expect(api.submissions).toHaveLength(0);

    confirm(api.saves[0]);
    await settled();

    expect(api.submissions).toHaveLength(1);
    expect(api.submissions[0].request).toMatchObject({
      members: expect.arrayContaining([{ assignmentId: TAN, saveCounter: 13 }]),
    });
  });

  it('when that save fails nothing is submitted, and the rater is told why', async () => {
    const { store, api } = allReady();
    store.answer(TAN, STATEMENTS[0].id, rating(5));
    store.pressSubmitAll();
    void store.confirmSubmit();
    await settled();

    api.saves[0].answer.error(new NoAnswer());
    await settled();

    expect(api.submissions).toHaveLength(0);
    expect(store.confirming()).toBe(false);
    expect(store.submitting()).toBe(false);
    expect(store.submitProblem()?.kind).toBe('NOT_SAVED');
    expect(store.reviewees().every((r) => r.condition === 'EDITABLE')).toBe(
      true,
    );
  });

  it('a second press while a submission is out sends nothing', async () => {
    const { store, api } = allReady();
    store.pressSubmitAll();

    void store.confirmSubmit();
    void store.confirmSubmit();
    await settled();
    store.pressSubmitOne(TAN);
    void store.confirmSubmit();
    await settled();

    expect(api.submissions).toHaveLength(1);
  });

  it('a reply that she was already submitted is a success with her original time, and no error', async () => {
    const { store, api } = twoReady();
    store.pressSubmitOne(TAN);
    void store.confirmSubmit();
    await settled();

    api.submissions[0].answer.next({
      state: 'PARTLY_SUBMITTED',
      submissions: [
        { assignmentId: TAN, submittedAt: AT_10_47, wasAlreadySubmitted: true },
      ],
    });
    await settled();

    expect(store.submitProblem()).toBeNull();
    expect(store.halted()).toBeNull();
    expect(store.reviewees()[0]).toMatchObject({
      condition: 'SUBMITTED',
      submittedAt: AT_10_47,
    });
  });

  it('a failure nobody foresaw submits nobody, keeps the dialog and holds the reference to quote', async () => {
    const { store, api } = allReady();
    store.pressSubmitAll();
    void store.confirmSubmit();
    await settled();
    const failure = refused('INTERNAL_ERROR', undefined, 'req-9');

    api.submissions[0].answer.error(failure);
    await settled();

    expect(store.submitProblem()).toEqual({ kind: 'NOT_SUBMITTED', failure });
    expect(store.confirming()).toBe(true);
    expect(store.submitting()).toBe(false);
    expect(store.view()).toBe('FORM');
    expect(store.reviewees().every((r) => r.condition === 'EDITABLE')).toBe(
      true,
    );

    void store.confirmSubmit();
    await settled();
    expect(api.submissions).toHaveLength(2);
  });

  it('a refusal as not complete submits nobody and lists the questions for each reviewee from its details', async () => {
    const { store, api } = allReady();
    store.pressSubmitAll();
    void store.confirmSubmit();
    await settled();

    api.submissions[0].answer.error(
      refused('REVIEW_SESSION_NOT_COMPLETE', {
        assignments: [
          { assignmentId: LISE, questionIds: [STATEMENTS[1].id] },
          {
            assignmentId: NURUL,
            questionIds: [STATEMENTS[0].id, STATEMENTS[1].id],
          },
        ],
      }),
    );
    await settled();

    expect(store.confirming()).toBe(false);
    expect(store.reviewees().every((r) => r.condition === 'EDITABLE')).toBe(
      true,
    );
    expect(store.summary()).toEqual({
      heading: 'Three required answers are still missing.',
      errors: [
        {
          fieldId: fieldIdOf(NURUL, STATEMENTS[0].id),
          message: 'Question 1, Nurul Hartley',
        },
        {
          fieldId: fieldIdOf(NURUL, STATEMENTS[1].id),
          message: 'Question 2, Nurul Hartley',
        },
        {
          fieldId: fieldIdOf(LISE, STATEMENTS[1].id),
          message: 'Question 2, Lise Jo Hurst',
        },
      ],
    });
  });

  it('a stored answer the server finds not valid is listed, and nobody is submitted', async () => {
    const { store, api } = allReady();
    store.pressSubmitAll();
    void store.confirmSubmit();
    await settled();

    api.submissions[0].answer.error(
      refused('ASSIGNMENT_ANSWERS_NOT_VALID', {
        answers: [
          {
            assignmentId: RAJESH,
            questionId: PATTERN.id,
            reason: 'OPTION_NOT_IN_QUESTION',
          },
        ],
      }),
    );
    await settled();

    expect(store.summary()).toEqual({
      heading:
        'Some answers do not fit their questions, so nothing was submitted.',
      errors: [
        {
          fieldId: fieldIdOf(RAJESH, PATTERN.id),
          message: 'Question 12, Rajesh Keswick',
        },
      ],
    });
  });

  it('a submission refused because the cycle has closed makes the form read-only', async () => {
    const { store, api } = allReady();
    store.pressSubmitAll();
    void store.confirmSubmit();
    await settled();

    api.submissions[0].answer.error(refused('ASSIGNMENT_CYCLE_CLOSED'));
    await settled();

    expect(store.confirming()).toBe(false);
    expect(store.closedWhileOpen()).toBe(true);
    expect(store.canSave()).toBe(false);
  });

  it('a submission refused as out of date is never sent again by the form itself', async () => {
    const { store, api } = allReady();
    store.pressSubmitAll();
    void store.confirmSubmit();
    await settled();
    const failure = refused('ASSIGNMENT_OUT_OF_DATE', { assignmentIds: [TAN] });

    api.submissions[0].answer.error(failure);
    await vi.advanceTimersByTimeAsync(60_000);

    expect(api.submissions).toHaveLength(1);
    expect(store.confirming()).toBe(false);
    expect(store.halted()).toBe(failure);
  });
});
