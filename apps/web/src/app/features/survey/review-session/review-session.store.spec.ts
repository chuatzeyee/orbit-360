import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NoAnswer } from '../../../core/api/api-failure';
import { NO_ANSWER, changeOf, comment, rating } from '../form/answers';
import { refused } from '../testing/assignments.fixture';
import { fieldIdOf } from './review-session.state';
import { ReviewSessionStore } from './review-session.store';
import {
  ANYTHING_ELSE,
  AT_10_42,
  LIKELY,
  LISE,
  NURUL,
  ONE_THING,
  RAJESH,
  REPORTS_TO_RATER,
  REQUIRED,
  SECTION_A,
  SECTION_B,
  SESSION,
  STATEMENTS,
  TAN,
  aMember,
  aSession,
  answerTo,
  firstAnswered,
  submitted,
} from './testing/review-session.fixture';
import { confirm, openStore, stubApi } from './testing/review-session.stub';

const QUIET = 2_000;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function closedStore() {
  const api = stubApi();
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      ReviewSessionStore,
      ...(api.providers as []),
    ],
  });
  return { store: TestBed.inject(ReviewSessionStore), api };
}

describe('ReviewSessionStore: opening', () => {
  it('shows loading until an answer arrives, never an empty form', () => {
    const { store, api } = closedStore();

    store.load(SESSION);

    expect(store.status()).toBe('LOADING');
    expect(store.detail()).toBeNull();

    api.opened[0].next(aSession());
    expect(store.status()).toBe('READY');
  });

  it('holds the reviewees in the order of their positions, each known by its assignment', () => {
    const { store } = openStore();

    expect(
      store.reviewees().map((r) => [r.position, r.name, r.assignmentId]),
    ).toEqual([
      [1, 'Tansy Wynn Lowe', TAN],
      [2, 'Rajesh Keswick', RAJESH],
      [3, 'Nurul Hartley', NURUL],
      [4, 'Lise Jo Hurst', LISE],
    ]);
    expect(store.currentSection()).toBe(SECTION_A);
  });

  it('shows every stored answer for the reviewee it was given for', () => {
    const { store } = openStore(
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe', { answers: firstAnswered(6) }),
        aMember(RAJESH, 2, 'Rajesh Keswick'),
      ]),
    );

    expect(store.value(TAN, STATEMENTS[0].id)).toEqual(rating(4));
    expect(store.value(RAJESH, STATEMENTS[0].id)).toEqual(NO_ANSWER);
    expect(store.count(TAN)).toMatchObject({ answered: 6, required: 12 });
  });

  it('is not found for a refusal as NOT_FOUND, and for an address that names nothing without asking', () => {
    const { store, api } = closedStore();

    store.load(SESSION);
    api.opened[0].error(refused('NOT_FOUND'));
    expect(store.status()).toBe('NOT_FOUND');

    store.load('not-an-identifier');
    expect(store.status()).toBe('NOT_FOUND');
    expect(api.opened).toHaveLength(1);
  });

  it('a failure keeps its request identifier, and "Try again" reads again', () => {
    const { store, api } = closedStore();
    store.load(SESSION);
    const failure = refused('INTERNAL_ERROR', undefined, 'req-500');

    api.opened[0].error(failure);

    expect(store.status()).toBe('FAILED');
    expect(store.failure()).toBe(failure);

    store.tryAgain();
    expect(store.status()).toBe('LOADING');
    api.opened[1].next(aSession());
    expect(store.status()).toBe('READY');
  });

  it('a survey version that cannot be read is its own state, with the reference', () => {
    const { store, api } = closedStore();
    store.load(SESSION);
    const failure = refused('SURVEY_VERSION_UNREADABLE');

    api.opened[0].error(failure);

    expect(store.status()).toBe('CANNOT_BE_SHOWN');
    expect(store.failure()).toBe(failure);
  });

  it('a reviewee already submitted is read-only and takes no answer, while the others are editable', () => {
    const { store, api } = openStore(
      aSession([
        submitted(TAN, 1, 'Tansy Wynn Lowe'),
        aMember(RAJESH, 2, 'Rajesh Keswick'),
      ]),
    );

    store.answer(TAN, STATEMENTS[0].id, rating(1));
    store.answer(RAJESH, STATEMENTS[0].id, rating(5));
    vi.advanceTimersByTime(QUIET);

    expect(store.reviewees().map((r) => r.condition)).toEqual([
      'SUBMITTED',
      'EDITABLE',
    ]);
    expect(store.value(TAN, STATEMENTS[0].id)).toEqual(rating(4));
    expect(api.saves[0].request.members.map((m) => m.assignmentId)).toEqual([
      RAJESH,
    ]);
  });

  it('in a closed cycle nothing can be changed and nothing is saved', () => {
    const { store, api } = openStore(
      aSession(
        [submitted(TAN, 1, 'Tansy Wynn Lowe'), aMember(RAJESH, 2, 'Rajesh Keswick')],
        { cycle: { ...aSession().cycle, status: 'CLOSED' } },
      ),
    );

    store.answer(RAJESH, STATEMENTS[0].id, rating(5));
    vi.advanceTimersByTime(10_000);

    expect(store.reviewees().map((r) => r.condition)).toEqual([
      'SUBMITTED',
      'CLOSED_NOT_SUBMITTED',
    ]);
    expect(api.saves).toHaveLength(0);
    expect(store.canSave()).toBe(false);
  });
});

describe('ReviewSessionStore: counting', () => {
  it('a count changes as soon as an answer is given, and an optional answer changes none', () => {
    const { store } = openStore(
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe', { answers: firstAnswered(6) }),
        aMember(RAJESH, 2, 'Rajesh Keswick'),
        aMember(NURUL, 3, 'Nurul Hartley'),
        aMember(LISE, 4, 'Lise Jo Hurst', REPORTS_TO_RATER),
      ]),
    );
    const left = () => store.toGo().required - store.toGo().answered;

    expect(store.count(TAN)).toMatchObject({ answered: 6, required: 12 });
    expect(store.count(RAJESH)).toMatchObject({ answered: 0, required: 12 });
    expect(left()).toBe(42);

    store.answer(TAN, REQUIRED[6].id, rating(3));
    expect(store.count(TAN).answered).toBe(7);
    expect(left()).toBe(41);

    store.answer(TAN, LIKELY.id, rating(8));
    store.answer(RAJESH, ANYTHING_ELSE.id, comment('Thank you.'));
    expect(store.count(TAN).answered).toBe(7);
    expect(left()).toBe(41);
  });

  it('an answer for one reviewee changes nobody else’s, and no other question’s', () => {
    const { store } = openStore();

    store.answer(TAN, STATEMENTS[3].id, rating(4));

    expect(store.value(TAN, STATEMENTS[3].id)).toEqual(rating(4));
    expect(store.value(TAN, STATEMENTS[4].id)).toEqual(NO_ANSWER);
    for (const other of [RAJESH, NURUL, LISE]) {
      expect(store.value(other, STATEMENTS[3].id)).toEqual(NO_ANSWER);
    }
  });
});

describe('ReviewSessionStore: saving', () => {
  it('one save carries the changes of three reviewees, and "Saved at" is said only once the server confirms', () => {
    const { store, api } = openStore();

    store.answer(TAN, STATEMENTS[0].id, rating(4));
    store.answer(RAJESH, STATEMENTS[0].id, rating(3));
    store.answer(NURUL, STATEMENTS[1].id, rating(5));
    expect(api.saves).toHaveLength(0);
    expect(store.saveStatus()).toMatchObject({
      state: 'SAVING',
      savedAt: null,
    });

    vi.advanceTimersByTime(QUIET);

    expect(api.saves).toHaveLength(1);
    expect(
      api.saves[0].request.members.map((m) => [
        m.assignmentId,
        m.saveCounter,
        m.answers,
      ]),
    ).toEqual([
      [TAN, 0, [changeOf(STATEMENTS[0].id, rating(4))]],
      [RAJESH, 0, [changeOf(STATEMENTS[0].id, rating(3))]],
      [NURUL, 0, [changeOf(STATEMENTS[1].id, rating(5))]],
    ]);
    expect(store.saveStatus()).toMatchObject({
      state: 'SAVING',
      savedAt: null,
    });

    confirm(api.saves[0]);
    expect(store.saveStatus()).toMatchObject({
      state: 'SAVED',
      savedAt: AT_10_42,
      notSaved: 0,
    });
  });

  it('a change made while a save is out is still unsaved after it, and goes in the next save', () => {
    const { store, api } = openStore();
    store.answer(TAN, STATEMENTS[0].id, rating(4));
    vi.advanceTimersByTime(QUIET);

    store.answer(TAN, STATEMENTS[1].id, rating(2));
    confirm(api.saves[0]);

    expect(store.saveStatus()).toMatchObject({ state: 'SAVING' });
    vi.advanceTimersByTime(QUIET);
    expect(api.saves[1].request.members).toEqual([
      {
        assignmentId: TAN,
        saveCounter: 1,
        answers: [changeOf(STATEMENTS[1].id, rating(2))],
      },
    ]);
  });

  it('with thirty answers saved, one change sends that one answer and no other', () => {
    const { store, api } = openStore(
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe', { answers: firstAnswered(10) }),
        aMember(RAJESH, 2, 'Rajesh Keswick', { answers: firstAnswered(10) }),
        aMember(NURUL, 3, 'Nurul Hartley', { answers: firstAnswered(10) }),
      ]),
    );

    store.answer(RAJESH, STATEMENTS[2].id, rating(1));
    vi.advanceTimersByTime(QUIET);

    expect(api.saves[0].request.members).toEqual([
      {
        assignmentId: RAJESH,
        saveCounter: 10,
        answers: [changeOf(STATEMENTS[2].id, rating(1))],
      },
    ]);
  });

  it('no answer from the server is "not saved" with the count, and the next attempt carries everything', () => {
    const { store, api } = openStore();
    store.answer(TAN, STATEMENTS[0].id, rating(4));
    store.answer(LISE, STATEMENTS[0].id, rating(2));
    vi.advanceTimersByTime(QUIET);

    api.saves[0].answer.error(new NoAnswer());

    expect(store.saveStatus()).toMatchObject({
      state: 'NOT_SAVED',
      notSaved: 2,
      canTryAgain: true,
    });
    expect(store.value(TAN, STATEMENTS[0].id)).toEqual(rating(4));

    store.tryAgainNow();
    expect(api.saves[1].request).toEqual(api.saves[0].request);
    api.saves[1].answer.error(new NoAnswer());

    // The rater goes on answering, and the next save carries everything not yet saved.
    store.answer(TAN, STATEMENTS[1].id, rating(5));
    vi.advanceTimersByTime(QUIET);

    expect(
      api.saves[2].request.members.map((m) => [
        m.assignmentId,
        m.answers.length,
      ]),
    ).toEqual([
      [TAN, 2],
      [LISE, 1],
    ]);
    confirm(api.saves[2]);
    expect(store.saveStatus()).toMatchObject({ state: 'SAVED', notSaved: 0 });
  });

  it('with a change every second, a save has gone within five seconds of the first', () => {
    const { store, api } = openStore();
    const started = Date.now();

    for (let second = 0; second < 6; second += 1) {
      store.answer(TAN, ONE_THING.id, comment('x'.repeat(second + 1)));
      vi.advanceTimersByTime(1_000);
    }

    expect(api.saves.length).toBeGreaterThan(0);
    expect(api.saves[0].at - started).toBeLessThanOrEqual(5_000);
  });

  it('a cleared answer is saved as no answer, with all three values null', () => {
    const { store, api } = openStore(
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe'),
        aMember(RAJESH, 2, 'Rajesh Keswick', {
          answers: [{ ...changeOf(LIKELY.id, rating(7)) }],
        }),
      ]),
    );

    store.answer(RAJESH, LIKELY.id, NO_ANSWER);
    vi.advanceTimersByTime(QUIET);

    expect(api.saves[0].request.members).toEqual([
      {
        assignmentId: RAJESH,
        saveCounter: 1,
        answers: [
          {
            questionId: LIKELY.id,
            numericValue: null,
            textValue: null,
            selectedOptionIds: null,
          },
        ],
      },
    ]);
  });

  it('an answer the reply refuses is counted as not saved, and the others are saved by the same request', () => {
    const { store, api } = openStore();
    store.answer(TAN, STATEMENTS[0].id, rating(4));
    store.answer(RAJESH, STATEMENTS[0].id, rating(9));
    vi.advanceTimersByTime(QUIET);

    api.saves[0].answer.next({
      savedAt: AT_10_42,
      members: [
        { assignmentId: TAN, status: 'IN_PROGRESS', saveCounter: 1 },
        { assignmentId: RAJESH, status: 'PENDING', saveCounter: 0 },
      ],
      refused: [
        {
          assignmentId: RAJESH,
          questionId: STATEMENTS[0].id,
          reason: 'RATING_NOT_ON_SCALE',
        },
      ],
    });
    vi.advanceTimersByTime(10_000);

    expect(store.saveStatus()).toMatchObject({
      state: 'NOT_SAVED',
      notSaved: 1,
    });
    expect(store.value(RAJESH, STATEMENTS[0].id)).toEqual(rating(9));
    expect(api.saves).toHaveLength(1);
  });

  it('a save refused because the cycle has closed makes every reviewee read-only and sends nothing more', () => {
    const { store, api } = openStore(
      aSession([
        submitted(TAN, 1, 'Tansy Wynn Lowe'),
        aMember(RAJESH, 2, 'Rajesh Keswick'),
      ]),
    );
    store.answer(RAJESH, STATEMENTS[0].id, rating(4));
    vi.advanceTimersByTime(QUIET);

    api.saves[0].answer.error(refused('ASSIGNMENT_CYCLE_CLOSED'));
    store.answer(RAJESH, STATEMENTS[1].id, rating(4));
    vi.advanceTimersByTime(10_000);

    expect(store.closedWhileOpen()).toBe(true);
    expect(store.reviewees().map((r) => r.condition)).toEqual([
      'SUBMITTED',
      'CLOSED_NOT_SUBMITTED',
    ]);
    expect(store.value(RAJESH, STATEMENTS[0].id)).toEqual(rating(4));
    expect(api.saves).toHaveLength(1);
  });

  it.each(['ASSIGNMENT_ALREADY_SUBMITTED', 'ASSIGNMENT_OUT_OF_DATE'] as const)(
    'a save that refuses one reviewee as %s stores the other’s answers, and the page then saves no more',
    (reason) => {
      const { store, api } = openStore();
      store.answer(TAN, STATEMENTS[0].id, rating(4));
      store.answer(RAJESH, STATEMENTS[0].id, rating(3));
      vi.advanceTimersByTime(QUIET);

      api.saves[0].answer.next({
        savedAt: AT_10_42,
        members: [
          { assignmentId: TAN, status: 'IN_PROGRESS', saveCounter: 5 },
          { assignmentId: RAJESH, status: 'IN_PROGRESS', saveCounter: 1 },
        ],
        refused: [{ assignmentId: TAN, questionId: STATEMENTS[0].id, reason }],
      });
      store.answer(RAJESH, STATEMENTS[1].id, rating(5));
      vi.advanceTimersByTime(10_000);

      expect(store.cannotSave()).toBe(true);
      expect(store.canSave()).toBe(false);
      expect(store.saveStatus()).toMatchObject({ notSaved: 1 });
      // What was typed stays on screen; nothing more is sent from a page that is out of step.
      expect(store.value(TAN, STATEMENTS[0].id)).toEqual(rating(4));
      expect(store.value(RAJESH, STATEMENTS[1].id)).toEqual(NO_ANSWER);
      expect(api.saves).toHaveLength(1);
    },
  );

  it('a save refused for a reason a correct form never causes stops saving and keeps the answers on screen', () => {
    const { store, api } = openStore();
    store.answer(TAN, STATEMENTS[0].id, rating(4));
    vi.advanceTimersByTime(QUIET);
    const failure = refused('ASSIGNMENT_NOT_IN_REVIEW_SESSION');

    api.saves[0].answer.error(failure);

    expect(store.halted()).toBe(failure);
    expect(store.canSave()).toBe(false);
    expect(store.value(TAN, STATEMENTS[0].id)).toEqual(rating(4));
  });
});

describe('ReviewSessionStore: moving through the form', () => {
  it('moving on with three answers missing is never refused, and lists them by question and reviewee', () => {
    const allButOne = firstAnswered(6).slice(1);
    const { store } = openStore(
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe', { answers: firstAnswered(6) }),
        aMember(RAJESH, 2, 'Rajesh Keswick', { answers: allButOne }),
        aMember(NURUL, 3, 'Nurul Hartley', { answers: allButOne.slice(1) }),
      ]),
    );

    store.goTo(SECTION_B);

    expect(store.currentSection()).toBe(SECTION_B);
    expect(store.summary()).toEqual({
      heading:
        'Three required answers are still missing in Technical judgement. One optional question has no answer.',
      errors: [
        {
          fieldId: fieldIdOf(RAJESH, STATEMENTS[0].id),
          message: 'Question 1, Rajesh Keswick',
        },
        {
          fieldId: fieldIdOf(NURUL, STATEMENTS[0].id),
          message: 'Question 1, Nurul Hartley',
        },
        {
          fieldId: fieldIdOf(NURUL, STATEMENTS[1].id),
          message: 'Question 2, Nurul Hartley',
        },
        // Then the optional question skipped, for whom; it is never marked.
        {
          fieldId: fieldIdOf(TAN, LIKELY.id),
          message:
            'Question 7, optional, no answer for Tansy Wynn Lowe, Rajesh Keswick and Nurul Hartley',
        },
      ],
    });
    expect(store.needs(TAN, LIKELY.id)).toBe(false);
    expect(store.needs(NURUL, STATEMENTS[1].id)).toBe(true);
    expect(store.needs(TAN, STATEMENTS[1].id)).toBe(false);
  });

  it('marks nothing as needed before the rater has tried to move on or to submit', () => {
    const { store } = openStore();

    expect(store.summary()).toBeNull();
    expect(store.needs(TAN, STATEMENTS[0].id)).toBe(false);
  });

  it('lists nothing when a complete section is left, or when the rater moves back', () => {
    const whole = [...firstAnswered(6), answerTo(LIKELY)];
    const { store } = openStore(
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe', { answers: whole }),
        aMember(RAJESH, 2, 'Rajesh Keswick', { answers: whole }),
      ]),
    );

    store.goTo(SECTION_B);
    expect(store.summary()).toBeNull();

    store.goTo(SECTION_A);
    expect(store.summary()).toBeNull();
  });

  it('an answer given clears the list, and the answered cell is no longer marked', () => {
    const { store } = openStore();
    store.goTo(SECTION_B);

    store.answer(TAN, STATEMENTS[0].id, rating(4));

    expect(store.summary()).toBeNull();
    expect(store.needs(TAN, STATEMENTS[0].id)).toBe(false);
    expect(store.needs(TAN, STATEMENTS[1].id)).toBe(true);
  });

  it('a reviewee’s entry leads to their first unanswered required question, in another section too', () => {
    const { store } = openStore(
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe'),
        aMember(NURUL, 2, 'Nurul Hartley', { answers: firstAnswered(8) }),
      ]),
    );

    store.goToGapOf(NURUL);

    expect(store.currentSection()).toBe(SECTION_B);
    expect(store.toFocus()?.fieldId).toBe(fieldIdOf(NURUL, REQUIRED[8].id));
    expect(store.said()).toBe('');
  });

  it('with nothing missing for them the form stays where it is and says so', () => {
    const { store } = openStore(
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe'),
        aMember(NURUL, 2, 'Nurul Hartley', { answers: firstAnswered(12) }),
      ]),
    );

    store.goToGapOf(NURUL);

    expect(store.currentSection()).toBe(SECTION_A);
    expect(store.toFocus()).toBeNull();
    expect(store.said()).toBe('Every required answer for Nurul Hartley is in.');
  });

  it('a link to a missing comment shows its section and that reviewee’s comment box', () => {
    const { store } = openStore();

    store.showAnswer(fieldIdOf(RAJESH, ONE_THING.id));

    expect(store.currentSection()).toBe(SECTION_B);
    expect(store.commentFor(ONE_THING.id)).toBe(RAJESH);
    expect(store.commentFor(ANYTHING_ELSE.id)).toBe(TAN);
  });
});
