import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import type {
  Answer,
  AssignmentDetail,
  AssignmentId,
  IsoDateTime,
  QuestionId,
  SaveAnswersRequest,
  SaveAnswersResult,
  SubmitAssignmentRequest,
  SubmitAssignmentResult,
  SurveyDefinition,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import { NoAnswer } from '../../../core/api/api-failure';
import { AssignmentsApi } from '../data/assignments.api';
import { NO_ANSWER, changeOf, comment, rating } from '../form/answers';
import { frameId } from '../form/question/question-frame.component';
import {
  BEN,
  SUBMITTED,
  aDetail,
  aSummary,
  refused,
} from '../testing/assignments.fixture';
import {
  NUMERIC,
  SECTION_ONE,
  SECTION_TWO,
  SEVERAL,
  SINGLE,
  SLIDER,
  STARS,
  STEPPED,
  TEXT,
  VERSION,
} from '../testing/version.fixture';
import { AssignmentFormStore } from './assignment-form.store';

const AT_10_42 = '2026-11-26T02:42:00.000Z' as IsoDateTime;

interface Save {
  readonly request: SaveAnswersRequest;
  readonly answer: Subject<SaveAnswersResult>;
}
interface Submission {
  readonly request: SubmitAssignmentRequest;
  readonly answer: Subject<SubmitAssignmentResult>;
}

function stored(questionId: QuestionId, value: number): Answer {
  return { ...changeOf(questionId, rating(value)) };
}

/** Every required question of the fixture version, answered and stored. */
const ALL_REQUIRED: readonly Answer[] = [
  stored(STARS.id, 4),
  stored(NUMERIC.id, 8),
  { ...changeOf(TEXT.id, comment('Clear and kind.')) },
];

function setUp() {
  const opens: Subject<AssignmentDetail>[] = [];
  const saves: Save[] = [];
  const submissions: Submission[] = [];
  const api = {
    open: vi.fn<(id: AssignmentId) => Subject<AssignmentDetail>>(() => {
      const answer = new Subject<AssignmentDetail>();
      opens.push(answer);
      return answer;
    }),
    save: vi.fn((_id: AssignmentId, request: SaveAnswersRequest) => {
      const answer = new Subject<SaveAnswersResult>();
      saves.push({ request, answer });
      return answer;
    }),
    submit: vi.fn((_id: AssignmentId, request: SubmitAssignmentRequest) => {
      const answer = new Subject<SubmitAssignmentResult>();
      submissions.push({ request, answer });
      return answer;
    }),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      AssignmentFormStore,
      { provide: AssignmentsApi, useValue: api },
    ],
  });
  const store = TestBed.inject(AssignmentFormStore);
  const navigate = vi
    .spyOn(TestBed.inject(Router), 'navigate')
    .mockResolvedValue(true);

  /** The form is opened and the server answers with this assignment. */
  const open = (detail: AssignmentDetail = aDetail()) => {
    store.load(BEN);
    opens[opens.length - 1].next(detail);
  };
  /** The server stores a save and says so. */
  const confirm = (save: Save, extra: Partial<SaveAnswersResult> = {}) => {
    save.answer.next({
      savedAt: AT_10_42,
      status: 'IN_PROGRESS',
      saveCounter: save.request.saveCounter + 1,
      refused: [],
      ...extra,
    });
    save.answer.complete();
  };
  /** The server accepts a submission. */
  const accept = (submission: Submission) => {
    submission.answer.next({
      assignment: aSummary(SUBMITTED),
      wasAlreadySubmitted: false,
    });
    submission.answer.complete();
  };
  /** Lets every promise that is ready settle. */
  const flush = () => vi.advanceTimersByTimeAsync(0);
  return {
    store,
    api,
    opens,
    saves,
    submissions,
    navigate,
    open,
    confirm,
    accept,
    flush,
  };
}

describe('AssignmentFormStore: the form for one ratee', () => {
  beforeEach(() => vi.useFakeTimers({ now: 0 }));
  afterEach(() => vi.useRealTimers());

  describe('opening', () => {
    it('is loading from the moment it is asked, and reads the assignment by the route', () => {
      const { store, api } = setUp();

      store.load(BEN);

      expect(store.mode()).toBe('LOADING');
      expect(api.open).toHaveBeenCalledWith(BEN);
      expect(store.detail()).toBeNull();
    });

    it('an assignment of an active cycle that is not submitted is the form, at its first section, with none of the required answers given', () => {
      const { store, open } = setUp();

      open();

      expect(store.mode()).toBe('EDITABLE');
      expect(store.readonly()).toBe(false);
      expect(store.detail()?.survey).toBe(VERSION);
      expect(store.currentSection()).toBe(SECTION_ONE);
      expect(store.progress()).toMatchObject({ answered: 0, required: 3 });
    });

    it('every saved answer is in place, progress reads seven of twelve, and every other question is not answered', () => {
      const twelve = Array.from({ length: 12 }, (_, index) => ({
        ...STARS,
        id: `b0000000-0000-4000-8000-0000000002${String(index).padStart(2, '0')}` as QuestionId,
      }));
      const survey: SurveyDefinition = {
        ...VERSION,
        sections: [{ ...VERSION.sections[0], questions: twelve }],
      };
      const { store, open } = setUp();

      open(
        aDetail({
          survey,
          answers: twelve.slice(0, 7).map((question) => stored(question.id, 3)),
        }),
      );

      expect(store.progress()).toMatchObject({ answered: 7, required: 12 });
      expect(store.value(twelve[6].id)).toEqual(rating(3));
      expect(
        twelve.slice(7).map((question) => store.value(question.id)),
      ).toEqual(Array.from({ length: 5 }, () => NO_ANSWER));
    });

    it('a submitted assignment is the read-only view, in an active cycle and in a closed one', () => {
      const { store, open } = setUp();

      open(aDetail({ ...SUBMITTED, answers: ALL_REQUIRED }));
      expect(store.mode()).toBe('READ_ONLY');
      expect(store.readonly()).toBe(true);

      open(
        aDetail({
          ...SUBMITTED,
          cycle: { ...aSummary().cycle, status: 'CLOSED' },
        }),
      );
      expect(store.mode()).toBe('READ_ONLY');
    });

    it.each([
      ['NOT_FOUND', 'NOT_FOUND'],
      ['ASSIGNMENT_CYCLE_CLOSED', 'CYCLE_CLOSED'],
      ['SURVEY_VERSION_UNREADABLE', 'CANNOT_BE_SHOWN'],
      ['INTERNAL_ERROR', 'FAILED_TO_LOAD'],
    ] as const)(
      'an opening refused as %s shows the state %s, and never a form',
      (code, mode) => {
        const { store, opens } = setUp();
        const failure = refused(code);
        store.load(BEN);

        opens[0].error(failure);

        expect(store.mode()).toBe(mode);
        expect(store.failure()).toBe(failure);
        expect(store.detail()).toBeNull();
      },
    );

    it('a malformed identifier in the address names no form, and nothing is asked of the server', () => {
      const { store, api } = setUp();

      store.load('not-an-identifier');

      expect(store.mode()).toBe('NOT_FOUND');
      expect(api.open).not.toHaveBeenCalled();
    });

    it('after a failed load, "Try again" loads the form', () => {
      const { store, opens } = setUp();
      store.load(BEN);
      opens[0].error(new NoAnswer());
      expect(store.mode()).toBe('FAILED_TO_LOAD');

      store.tryAgain();
      expect(store.mode()).toBe('LOADING');
      opens[1].next(aDetail());

      expect(store.mode()).toBe('EDITABLE');
    });
  });

  describe('answering and saving', () => {
    it('progress follows an answer as soon as it is given or cleared', () => {
      const { store, open } = setUp();
      open();

      store.answer(STARS.id, rating(5));
      expect(store.progress()).toMatchObject({ answered: 1, required: 3 });

      store.answer(STARS.id, NO_ANSWER);
      expect(store.progress()).toMatchObject({ answered: 0, required: 3 });
    });

    it('an answer is saved by the route without any action by the rater, and the status says so only then', () => {
      const { store, saves, open, confirm } = setUp();
      open();

      store.answer(STARS.id, rating(5));
      expect(store.saveStatus()).toMatchObject({
        state: 'SAVING',
        savedAt: null,
      });
      vi.advanceTimersByTime(2_000);

      expect(saves).toHaveLength(1);
      expect(saves[0].request).toEqual({
        saveCounter: 0,
        answers: [changeOf(STARS.id, rating(5))],
      });
      confirm(saves[0]);
      expect(store.saveStatus()).toMatchObject({
        state: 'SAVED',
        savedAt: AT_10_42,
      });
    });

    it('a form that is opened and looked through sends no save', () => {
      const { store, saves, open } = setUp();
      open();

      store.goTo(SECTION_TWO);
      store.goTo(SECTION_ONE);
      vi.advanceTimersByTime(60_000);

      expect(saves).toHaveLength(0);
    });

    it('a move between sections happens with nothing answered, and changes no answer', () => {
      const { store, open } = setUp();
      open();
      store.answer(SLIDER.id, rating(7));

      store.goTo(SECTION_TWO);

      expect(store.currentSection()).toBe(SECTION_TWO);
      expect(store.value(SLIDER.id)).toEqual(rating(7));
    });

    it('a change not yet sent when the page is left is sent once more as the store goes', () => {
      const { store, saves, open } = setUp();
      open();
      store.answer(STARS.id, rating(5));
      vi.advanceTimersByTime(1_000);

      TestBed.resetTestingModule();

      expect(saves).toHaveLength(1);
      expect(saves[0].request.answers).toEqual([changeOf(STARS.id, rating(5))]);
    });

    it('a failed save leaves everything on the form, and "Try again now" sends it', () => {
      const { store, saves, open, confirm } = setUp();
      open();
      store.answer(STARS.id, rating(5));
      vi.advanceTimersByTime(2_000);

      saves[0].answer.error(new NoAnswer());

      expect(store.saveStatus()).toMatchObject({
        state: 'NOT_SAVED',
        notSaved: 1,
        canTryAgain: true,
      });
      expect(store.value(STARS.id)).toEqual(rating(5));

      store.tryAgainNow();
      confirm(saves[1]);
      expect(store.saveStatus()).toMatchObject({ state: 'SAVED', notSaved: 0 });
    });

    it('an answer the server refused is marked beside its question', () => {
      const { store, saves, open, confirm } = setUp();
      open();
      store.answer(NUMERIC.id, rating(8));
      vi.advanceTimersByTime(2_000);

      confirm(saves[0], {
        savedAt: null,
        refused: [{ questionId: NUMERIC.id, reason: 'RATING_NOT_ON_SCALE' }],
      });

      expect(store.errorOf(NUMERIC.id)).toContain('Not saved.');
      expect(store.errorOf(STARS.id)).toBe('');
    });

    it('when a save is refused because the cycle has closed, the form stops accepting input and keeps what was entered', () => {
      const { store, saves, open } = setUp();
      open();
      store.answer(TEXT.id, comment('Typed before the cycle closed.'));
      vi.advanceTimersByTime(2_000);

      saves[0].answer.error(refused('ASSIGNMENT_CYCLE_CLOSED'));
      vi.advanceTimersByTime(60_000);

      expect(store.mode()).toBe('CLOSED_WHILE_EDITING');
      expect(store.readonly()).toBe(true);
      expect(store.value(TEXT.id)).toEqual(
        comment('Typed before the cycle closed.'),
      );
      expect(saves).toHaveLength(1);
    });

    it('when a save is refused because the assignment is already submitted, the form is read again and shown read-only', () => {
      const { store, saves, opens, open } = setUp();
      open();
      store.answer(STARS.id, rating(1));
      vi.advanceTimersByTime(2_000);

      saves[0].answer.error(refused('ASSIGNMENT_ALREADY_SUBMITTED'));
      expect(store.mode()).toBe('LOADING');
      opens[1].next(aDetail({ ...SUBMITTED, answers: ALL_REQUIRED }));

      expect(store.mode()).toBe('READ_ONLY');
      // What is shown is what was submitted, not what this window had changed.
      expect(store.value(STARS.id)).toEqual(rating(4));
    });

    it('a save refused for any other reason that will not pass is not sent again, and the page says that it cannot save', () => {
      const { store, saves, open } = setUp();
      const outOfDate = refused('ASSIGNMENT_OUT_OF_DATE', {
        assignmentIds: [BEN],
      });
      open();
      store.answer(STARS.id, rating(5));
      vi.advanceTimersByTime(2_000);

      saves[0].answer.error(outOfDate);
      store.answer(STARS.id, rating(4));
      vi.advanceTimersByTime(60_000);

      expect(store.mode()).toBe('EDITABLE');
      expect(store.halted()).toBe(outOfDate);
      expect(store.readonly()).toBe(true);
      expect(saves).toHaveLength(1);
      expect(store.saveStatus()).toMatchObject({
        state: 'NOT_SAVED',
        canTryAgain: false,
      });
    });
  });

  describe('submitting', () => {
    it('with two required answers missing in different sections, nothing is sent, both are marked and the summary names both under their sections', () => {
      const { store, submissions, saves, open } = setUp();
      open(aDetail({ answers: [stored(STARS.id, 4)] }));

      store.pressSubmit();

      expect(store.confirming()).toBe(false);
      expect(submissions).toHaveLength(0);
      expect(saves).toHaveLength(0);
      expect(store.errorOf(NUMERIC.id)).toBe('Answer needed');
      expect(store.errorOf(TEXT.id)).toBe('Answer needed');
      expect(store.errorOf(STARS.id)).toBe('');
      expect(store.errorOf(SLIDER.id)).toBe('');
      expect(store.summary()).toEqual([
        {
          fieldId: frameId(NUMERIC.id),
          message: 'Working with others: question 2, Demanding project',
        },
        {
          fieldId: frameId(TEXT.id),
          message: 'In your words: question 6, One thing',
        },
        // Then the optional questions skipped, which are listed and never marked.
        {
          fieldId: frameId(SLIDER.id),
          message: 'Working with others: question 3, Sharing, optional',
        },
        {
          fieldId: frameId(SINGLE.id),
          message: 'Working with others: question 4, Working pattern, optional',
        },
        {
          fieldId: frameId(SEVERAL.id),
          message: 'In your words: question 5, Strengths, optional',
        },
        {
          fieldId: frameId(STEPPED.id),
          message: 'In your words: question 7, Recommend, optional',
        },
      ]);
      expect(store.summaryHeading()).toBe(
        'Two required answers are still missing. Four optional questions have no answer.',
      );
    });

    it('a question shows no mark before the rater has pressed the submit control', () => {
      const { store, open } = setUp();
      open();

      expect(store.errorOf(STARS.id)).toBe('');
      expect(store.summary()).toEqual([]);
    });

    it('once marked, a question loses its mark as soon as it is answered, and the summary is withdrawn', () => {
      const { store, open } = setUp();
      open(aDetail({ answers: [stored(STARS.id, 4)] }));
      store.pressSubmit();

      store.answer(NUMERIC.id, rating(8));

      expect(store.errorOf(NUMERIC.id)).toBe('');
      expect(store.errorOf(TEXT.id)).toBe('Answer needed');
      expect(store.summary()).toEqual([]);
    });

    it('with every required answer given, the dialog opens, and confirming submits with the counter last received and leads to the confirmation page', async () => {
      const { store, submissions, navigate, open, accept, flush } = setUp();
      open(aDetail({ answers: ALL_REQUIRED, saveCounter: 9 }));

      store.pressSubmit();
      expect(store.confirming()).toBe(true);
      expect(submissions).toHaveLength(0);

      void store.confirmSubmit();
      await flush();
      expect(submissions).toHaveLength(1);
      expect(submissions[0].request).toEqual({ saveCounter: 9 });
      expect(store.submitting()).toBe(true);

      accept(submissions[0]);
      await flush();
      expect(navigate).toHaveBeenCalledWith([
        '/survey',
        'assignments',
        BEN,
        'submitted',
      ]);
    });

    it('taking the way back sends nothing, and the form can still be edited', async () => {
      const { store, submissions, saves, open, flush } = setUp();
      open(aDetail({ answers: ALL_REQUIRED }));
      store.pressSubmit();

      store.confirming.set(false);
      await flush();

      expect(submissions).toHaveLength(0);
      expect(saves).toHaveLength(0);
      expect(store.mode()).toBe('EDITABLE');
      expect(store.readonly()).toBe(false);
    });

    it('a second press while the submission is awaiting its answer sends nothing more', async () => {
      const { store, submissions, open, flush } = setUp();
      open(aDetail({ answers: ALL_REQUIRED }));
      store.pressSubmit();

      void store.confirmSubmit();
      await flush();
      void store.confirmSubmit();
      store.pressSubmit();
      await flush();

      expect(submissions).toHaveLength(1);
      expect(store.submitting()).toBe(true);
    });

    it('an edit made one second before is saved first, and the submission states the counter that save returned', async () => {
      const { store, saves, submissions, open, confirm, flush } = setUp();
      open(aDetail({ answers: ALL_REQUIRED, saveCounter: 3 }));
      store.answer(TEXT.id, comment('The closing comment, edited.'));
      vi.advanceTimersByTime(1_000);
      store.pressSubmit();

      void store.confirmSubmit();
      await flush();

      expect(saves).toHaveLength(1);
      expect(saves[0].request.answers).toEqual([
        changeOf(TEXT.id, comment('The closing comment, edited.')),
      ]);
      expect(submissions).toHaveLength(0);

      confirm(saves[0]);
      await flush();
      expect(submissions[0].request).toEqual({ saveCounter: 4 });
    });

    it('when the save fails nothing is submitted, the rater is told, and the form still holds every answer and can be submitted again', async () => {
      const { store, saves, submissions, open, confirm, flush } = setUp();
      open(aDetail({ answers: ALL_REQUIRED }));
      store.answer(TEXT.id, comment('Unsaved.'));
      store.pressSubmit();

      void store.confirmSubmit();
      await flush();
      saves[0].answer.error(refused('INTERNAL_ERROR'));
      await flush();

      expect(submissions).toHaveLength(0);
      expect(store.submitProblem()).toBe('NOT_SAVED');
      expect(store.confirming()).toBe(false);
      expect(store.submitting()).toBe(false);
      expect(store.value(TEXT.id)).toEqual(comment('Unsaved.'));

      store.pressSubmit();
      void store.confirmSubmit();
      await flush();
      confirm(saves[1]);
      await flush();
      expect(submissions).toHaveLength(1);
    });

    it('a submission refused because answers are needed marks each question named, as the form’s own check does', async () => {
      const { store, submissions, open, flush } = setUp();
      open(aDetail({ answers: ALL_REQUIRED }));
      store.pressSubmit();
      void store.confirmSubmit();
      await flush();

      submissions[0].answer.error(
        refused('ASSIGNMENT_ANSWERS_NEEDED', {
          assignment: { assignmentId: BEN, questionIds: [NUMERIC.id] },
        }),
      );
      await flush();

      expect(store.confirming()).toBe(false);
      expect(store.submitting()).toBe(false);
      expect(store.errorOf(NUMERIC.id)).toBe('Answer needed');
      expect(store.summary()).toEqual([
        {
          fieldId: frameId(NUMERIC.id),
          message: 'Working with others: question 2, Demanding project',
        },
      ]);
      expect(store.mode()).toBe('EDITABLE');
    });

    it('a submission refused because a stored answer does not fit names that question, which can be corrected', async () => {
      const { store, submissions, open, flush } = setUp();
      open(aDetail({ answers: ALL_REQUIRED }));
      store.pressSubmit();
      void store.confirmSubmit();
      await flush();

      submissions[0].answer.error(
        refused('ASSIGNMENT_ANSWERS_NOT_VALID', {
          answers: [
            {
              assignmentId: BEN,
              questionId: STARS.id,
              reason: 'RATING_NOT_ON_SCALE',
            },
          ],
        }),
      );
      await flush();

      expect(store.errorOf(STARS.id)).toContain('does not fit');
      expect(store.summary().map((entry) => entry.fieldId)).toEqual([
        frameId(STARS.id),
      ]);

      store.answer(STARS.id, rating(2));
      expect(store.errorOf(STARS.id)).toBe('');
    });

    it('a submission that fails for a reason that may pass leaves the dialog open with the button free, and is not sent again unasked', async () => {
      const { store, submissions, open, flush } = setUp();
      open(aDetail({ answers: ALL_REQUIRED }));
      store.pressSubmit();
      void store.confirmSubmit();
      await flush();

      submissions[0].answer.error(new NoAnswer());
      await flush();
      vi.advanceTimersByTime(60_000);

      expect(store.confirming()).toBe(true);
      expect(store.submitting()).toBe(false);
      expect(store.submitProblem()).toBe('NOT_SUBMITTED');
      expect(submissions).toHaveLength(1);
    });

    it('a submission refused because the cycle has closed stops the form', async () => {
      const { store, submissions, open, flush } = setUp();
      open(aDetail({ answers: ALL_REQUIRED }));
      store.pressSubmit();
      void store.confirmSubmit();
      await flush();

      submissions[0].answer.error(refused('ASSIGNMENT_CYCLE_CLOSED'));
      await flush();

      expect(store.confirming()).toBe(false);
      expect(store.mode()).toBe('CLOSED_WHILE_EDITING');
    });
  });
});
