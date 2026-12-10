import type {
  Answer,
  AssignmentDetail,
  AssignmentId,
  IsoDateTime,
  SaveAnswersRequest,
  SaveAnswersResult,
  SectionId,
  SubmitAssignmentRequest,
  SubmitAssignmentResult,
  SurveyDefinition,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import { NoAnswer } from '../../../core/api/api-failure';
import { AssignmentsApi } from '../data/assignments.api';
import { changeOf, comment, options, rating } from '../form/answers';
import {
  AS_PEER,
  BEN,
  SUBMITTED,
  aDetail,
  refused,
} from '../testing/assignments.fixture';
import {
  allSaid,
  control,
  found,
  render,
  said,
  settle,
} from '../testing/render';
import {
  NUMERIC,
  SINGLE,
  SLIDER,
  STARS,
  TEXT,
  VERSION,
  VERSION_ON_ONE_PAGE,
} from '../testing/version.fixture';
import { AssignmentPage } from './assignment.page';

const AT_10_42 = '2026-11-26T02:42:00.000Z' as IsoDateTime;

const ALL_REQUIRED: readonly Answer[] = [
  { ...changeOf(STARS.id, rating(4)) },
  { ...changeOf(NUMERIC.id, rating(8)) },
  { ...changeOf(TEXT.id, comment('Clear and kind.')) },
];

/** Every question of the first section answered, optional ones included. */
const FIRST_SECTION_WHOLE: readonly Answer[] = [
  ...ALL_REQUIRED.slice(0, 2),
  { ...changeOf(SLIDER.id, rating(3)) },
  { ...changeOf(SINGLE.id, options([SINGLE.options[0].id])) },
];

function setUp(id: string = BEN) {
  // The unit runner's document has the dialog element without its modal behaviour.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
  const opens: Subject<AssignmentDetail>[] = [];
  const saves: {
    request: SaveAnswersRequest;
    answer: Subject<SaveAnswersResult>;
  }[] = [];
  const submissions: SubmitAssignmentRequest[] = [];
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
      submissions.push(request);
      return new Subject<SubmitAssignmentResult>();
    }),
  };
  const fixture = render(AssignmentPage, { assignmentId: id }, [
    { provide: AssignmentsApi, useValue: api },
  ]);
  const root = fixture.nativeElement as HTMLElement;
  /** The server answers the opening with this assignment. */
  const answerWith = async (detail: AssignmentDetail = aDetail()) => {
    opens[opens.length - 1].next(detail);
    // Drawn without waiting on a timer, so that it also works with the clock held.
    fixture.detectChanges();
    await Promise.resolve();
    fixture.detectChanges();
  };
  return { fixture, root, api, opens, saves, submissions, answerWith };
}

/** The words of every button and link on the page. */
function controls(root: HTMLElement): string[] {
  return allSaid(root, 'button, a');
}

describe('AssignmentPage: the form for one ratee', () => {
  afterEach(() => vi.useRealTimers());

  describe('exactly one of loading, the form, and why there is no form', () => {
    it('while loading, shows a placeholder in a region reported as busy, and no form', () => {
      const { root } = setUp();

      expect(found(root, '[aria-busy="true"]')).toBeTruthy();
      expect(root.querySelector('app-question')).toBeNull();
      expect(root.querySelector('h1')).toBeNull();
    });

    it('a failed load says so and offers "Try again", which loads the form; the page is never blank', async () => {
      const { fixture, root, opens, answerWith } = setUp();
      opens[0].error(new NoAnswer());
      await settle(fixture);

      expect(said(found(root, 'h1'))).toBe('Feedback form');
      expect(allSaid(found(root, '[role="alert"]'), 'p')).toEqual([
        'The form could not be loaded.',
        'Try again. If it keeps happening, check your connection.',
      ]);
      expect(root.querySelector('app-question')).toBeNull();

      control(root, 'Try again').click();
      await answerWith();

      expect(said(found(root, 'h1'))).toBe('Feedback for Ben Thorne');
      expect(root.querySelectorAll('app-question').length).toBeGreaterThan(0);
    });

    it('a failed load gives the reference to quote where the failure has one', async () => {
      const { fixture, root, opens } = setUp();
      opens[0].error(refused('INTERNAL_ERROR'));
      await settle(fixture);

      expect(said(found(root, '[role="alert"]'))).toContain(
        'quote this reference: req-0042',
      );
    });

    it('an assignment that is not the person’s shows "no such form", with a link to My feedback', async () => {
      const { fixture, root, opens } = setUp();
      opens[0].error(refused('NOT_FOUND'));
      await settle(fixture);

      expect(said(found(root, 'h1'))).toBe('Form not found');
      expect(control(root, 'Back to My feedback').getAttribute('href')).toBe(
        '/survey',
      );
      expect(root.querySelector('app-question')).toBeNull();
      expect(controls(root)).not.toContain('Try again');
    });

    it('a malformed identifier in the address shows the same page', async () => {
      const { fixture, root, api } = setUp('not-an-identifier');
      await settle(fixture);

      expect(said(found(root, 'h1'))).toBe('Form not found');
      expect(api.open).not.toHaveBeenCalled();
    });

    it('an unsubmitted assignment of a closed cycle says that the review has closed and that the feedback will not be counted, and offers no form', async () => {
      const { fixture, root, opens } = setUp();
      opens[0].error(refused('ASSIGNMENT_CYCLE_CLOSED'));
      await settle(fixture);

      expect(said(found(root, 'h1'))).toBe('This review has closed.');
      expect(said(root)).toContain(
        'This feedback was not submitted and will not be counted.',
      );
      expect(root.querySelector('app-question, input, textarea')).toBeNull();
    });

    it('a survey version that cannot be read says that the form cannot be shown, with the request identifier, and offers no "Try again"', async () => {
      const { fixture, root, opens } = setUp();
      opens[0].error(refused('SURVEY_VERSION_UNREADABLE'));
      await settle(fixture);

      expect(said(found(root, 'h1'))).toBe('This form cannot be shown.');
      expect(said(root)).toContain('quote this reference: req-0042');
      expect(controls(root)).not.toContain('Try again');
      expect(root.querySelector('app-question')).toBeNull();
    });
  });

  describe('the form', () => {
    it('shows the head before the first question, the first section of the version, "Required." in words, and none of the required answers given', async () => {
      const { root, answerWith } = setUp();
      await answerWith();

      const head = found(root, 'app-assignment-head');
      const first = found(root, 'app-question');
      expect(said(found(root, 'app-session-bar h1'))).toBe(
        'Feedback for Ben Thorne',
      );
      expect(
        found(root, 'app-session-bar [role="progressbar"]').getAttribute(
          'aria-valuetext',
        ),
      ).toBe('0 of 7 questions answered');
      expect(said(head)).toContain('Year-end 360 review 2026');
      expect(said(head)).toContain('Due 4 Dec 2026');
      expect(
        head.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(said(found(root, '.sec-head h2'))).toBe('Working with others');
      expect(said(found(root, '.sec-head'))).toContain('Section 1 of 2');
      expect(
        allSaid(root, 'app-question h3').map((h) => h.slice(0, 1)),
      ).toEqual(['1', '2', '3', '4']);
      expect(said(found(root, 'app-question .q-meta'))).toBe('Required.');
      expect(said(found(root, '.submit-left'))).toBe(
        '3 required answers to go',
      );
    });

    it('says before the first question how this feedback will be shown, with the cycle’s minimum', async () => {
      const { root, answerWith } = setUp();
      await answerWith(aDetail(AS_PEER));

      expect(said(found(root, 'app-assignment-head'))).toContain(
        'Your answers are combined with other peers’, and shown only when three or more of you respond.',
      );
    });

    it('offers no control for saving a draft, and says that answers save as the rater goes', async () => {
      const { root, answerWith } = setUp();
      await answerWith();

      expect(
        controls(root).filter((words) => /draft|save/i.test(words)),
      ).toEqual([]);
      expect(said(found(root, 'app-survey-save-status'))).toContain(
        'Your answers save as you go.',
      );
      expect(said(found(root, 'app-survey-save-status'))).not.toContain(
        'Saved',
      );
    });

    it('moves to the next section, back, and directly to the last from the list, with nothing answered; each control names where it leads', async () => {
      const { fixture, root, answerWith } = setUp();
      await answerWith();

      control(root, 'Continue to In your words').click();
      await settle(fixture);
      expect(said(found(root, '.sec-head h2'))).toBe('In your words');
      // What was skipped is listed above the section, and its title has focus.
      expect(document.activeElement).toBe(
        found(root, 'app-missing-summary .alert-title'),
      );

      control(root, 'Back to Working with others').click();
      await settle(fixture);
      expect(said(found(root, '.sec-head h2'))).toBe('Working with others');

      root.querySelectorAll<HTMLButtonElement>('.sec-list button')[1].click();
      await settle(fixture);
      // No move is refused: a reminder of what was skipped never stands in the way.
      expect(said(found(root, '.sec-head h2'))).toBe('In your words');
    });

    describe('moving on (bug: the page stayed at the bottom; nothing reminded of skipped questions)', () => {
      let scrolled: ReturnType<typeof vi.fn>;
      const original = Element.prototype.scrollIntoView;
      beforeEach(() => {
        scrolled = vi.fn();
        Element.prototype.scrollIntoView = scrolled as never;
      });
      afterEach(() => {
        Element.prototype.scrollIntoView = original;
        vi.unstubAllGlobals();
      });

      it('"Continue" brings the new section to the top of the window and puts focus on its heading without a second scroll', async () => {
        const { fixture, root, answerWith } = setUp();
        await answerWith(aDetail({ answers: FIRST_SECTION_WHOLE }));
        const focus = vi.spyOn(HTMLElement.prototype, 'focus');

        control(root, 'Continue to In your words').click();
        await settle(fixture);

        const heading = found(root, '.sec-head h2');
        expect(said(heading)).toBe('In your words');
        expect(root.querySelector('app-missing-summary')).toBeNull();
        expect(scrolled).toHaveBeenCalledWith({
          block: 'start',
          behavior: 'smooth',
        });
        expect(scrolled.mock.contexts.at(-1)).toBe(heading.closest('section'));
        expect(document.activeElement).toBe(heading);
        expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
        focus.mockRestore();
      });

      it('the scroll is immediate where less motion is asked for', async () => {
        vi.stubGlobal('matchMedia', (query: string) => ({
          matches: query.includes('reduce'),
        }));
        const { fixture, root, answerWith } = setUp();
        await answerWith(aDetail({ answers: ALL_REQUIRED.slice(0, 2) }));

        control(root, 'Continue to In your words').click();
        await settle(fixture);

        expect(scrolled).toHaveBeenCalledWith({
          block: 'start',
          behavior: 'auto',
        });
      });

      it('moving on with questions skipped happens, and a reminder lists them with links, required first, and marks the required ones', async () => {
        const { fixture, root, answerWith } = setUp();
        await answerWith(aDetail({ answers: ALL_REQUIRED.slice(0, 1) }));

        control(root, 'Continue to In your words').click();
        await settle(fixture);

        expect(said(found(root, '.sec-head h2'))).toBe('In your words');
        const reminder = found(root, 'app-missing-summary');
        expect(said(found(reminder, '.alert-title'))).toBe(
          'One required answer is still missing in Working with others. Two optional questions have no answer.',
        );
        expect(allSaid(reminder, 'a')).toEqual([
          'Working with others: question 2, Demanding project',
          'Working with others: question 3, Sharing, optional',
          'Working with others: question 4, Working pattern, optional',
        ]);
        // The reminder is at the top of what is shown, and is what is brought into view.
        expect(scrolled.mock.contexts.at(-1)).toBe(reminder);

        control(
          reminder,
          'Working with others: question 2, Demanding project',
        ).click();
        await settle(fixture);
        expect(said(found(root, '.sec-head h2'))).toBe('Working with others');
        expect(said(found(root, 'app-scale .cap'))).toBe('Answer needed');
        // Following a link of the reminder is not a move on, and lists nothing new.
        expect(allSaid(found(root, 'app-missing-summary'), 'a')).toHaveLength(
          3,
        );
      });

      it('a reminder only for optional questions, when nothing required is missing', async () => {
        const { fixture, root, answerWith } = setUp();
        await answerWith(aDetail({ answers: ALL_REQUIRED.slice(0, 2) }));

        control(root, 'Continue to In your words').click();
        await settle(fixture);

        expect(said(found(root, 'app-missing-summary .alert-title'))).toBe(
          'Two optional questions in Working with others have no answer.',
        );
        // Nothing optional is marked as needing an answer.
        control(root, 'Back to Working with others').click();
        await settle(fixture);
        expect(root.querySelector('app-question .field-error')).toBeNull();
      });

      it('moving back reminds of nothing', async () => {
        const { fixture, root, answerWith } = setUp();
        await answerWith(aDetail({ answers: ALL_REQUIRED.slice(0, 2) }));
        root.querySelectorAll<HTMLButtonElement>('.sec-list button')[1].click();
        await settle(fixture);
        expect(root.querySelector('app-missing-summary')).not.toBeNull();

        control(root, 'Back to Working with others').click();
        await settle(fixture);

        expect(root.querySelector('app-missing-summary')).toBeNull();
      });
    });

    it('an answer given earlier is still in place after moving away and back', async () => {
      const { fixture, root, answerWith } = setUp();
      await answerWith();
      found<HTMLInputElement>(root, 'app-stars input[value="4"]').click();
      await settle(fixture);

      control(root, 'Continue to In your words').click();
      await settle(fixture);
      control(root, 'Back to Working with others').click();
      await settle(fixture);

      expect(
        found<HTMLInputElement>(root, 'app-stars input[value="4"]').checked,
      ).toBe(true);
    });

    it('the list of sections counts every question of each section, optional ones included, whichever section is current', async () => {
      const { fixture, root, answerWith } = setUp();
      await answerWith(aDetail({ answers: ALL_REQUIRED.slice(0, 2) }));

      control(root, 'Continue to In your words').click();
      await settle(fixture);

      expect(allSaid(root, '.sec-list .s')).toEqual(['2 of 4', '0 of 3']);
    });

    it('a version shown all on one page has every section on the page, in order, each under its name, and no moves between them', async () => {
      const third = {
        ...VERSION.sections[1],
        id: 'c0000000-0000-4000-8000-000000000003' as SectionId,
        name: 'Anything else',
        questions: [{ ...SINGLE, id: SLIDER.id }],
      };
      const survey: SurveyDefinition = {
        ...VERSION_ON_ONE_PAGE,
        sections: [
          VERSION.sections[0],
          { ...VERSION.sections[1], questions: [TEXT] },
          third,
        ],
      };
      const { root, answerWith } = setUp();
      await answerWith(aDetail({ survey }));

      expect(allSaid(root, '.sec-head h2')).toEqual([
        'Working with others',
        'In your words',
        'Anything else',
      ]);
      expect(root.querySelector('app-section-foot')).toBeNull();
      expect(root.querySelectorAll('app-question')).toHaveLength(6);
    });

    it('a version with one section shows no list of sections and no moves', async () => {
      const survey: SurveyDefinition = {
        ...VERSION,
        sections: [VERSION.sections[0]],
      };
      const { root, answerWith } = setUp();
      await answerWith(aDetail({ survey }));

      expect(root.querySelector('app-section-nav')).toBeNull();
      expect(root.querySelector('app-section-foot')).toBeNull();
      expect(said(found(root, '.sec-head'))).not.toContain('Section 1 of 1');
    });

    it('an answer is saved as the rater works, and the status says "Saved at" only once the server has confirmed', async () => {
      vi.useFakeTimers({ now: 0 });
      const { fixture, root, saves, answerWith } = setUp();
      await answerWith();
      found<HTMLInputElement>(root, 'app-stars input[value="5"]').click();
      await vi.advanceTimersByTimeAsync(2_000);
      fixture.detectChanges();

      expect(saves).toHaveLength(1);
      expect(said(found(root, 'app-survey-save-status .state'))).toBe('Saving');

      saves[0].answer.next({
        savedAt: AT_10_42,
        status: 'IN_PROGRESS',
        saveCounter: 1,
        refused: [],
      });
      fixture.detectChanges();

      expect(said(found(root, 'app-survey-save-status .state'))).toBe(
        'Saved at 10:42',
      );
      expect(said(found(root, '.submit-left'))).toBe(
        '2 required answers to go',
      );
    });

    it('pressing the submit control with answers missing sends nothing, marks each question, and puts focus on a summary that names both under their sections', async () => {
      const { fixture, root, submissions, answerWith } = setUp();
      await answerWith(aDetail({ answers: ALL_REQUIRED.slice(0, 1) }));

      control(root, 'Submit feedback').click();
      await settle(fixture);

      expect(submissions).toHaveLength(0);
      const summary = found(root, 'app-missing-summary');
      expect(said(found(summary, '.alert-title'))).toBe(
        'Two required answers are still missing. Four optional questions have no answer.',
      );
      expect(document.activeElement).toBe(found(summary, '.alert-title'));
      // Required first, then the optional ones that were skipped.
      expect(allSaid(summary, 'a')).toEqual([
        'Working with others: question 2, Demanding project',
        'In your words: question 6, One thing',
        'Working with others: question 3, Sharing, optional',
        'Working with others: question 4, Working pattern, optional',
        'In your words: question 5, Strengths, optional',
        'In your words: question 7, Recommend, optional',
      ]);
      expect(said(found(root, 'app-scale .cap'))).toBe('Answer needed');
      expect(root.querySelector('dialog[open]')).toBeNull();
    });

    it('a link of the summary shows the section its question is in and moves focus to that question’s control', async () => {
      const { fixture, root, answerWith } = setUp();
      await answerWith(aDetail({ answers: ALL_REQUIRED.slice(0, 1) }));
      control(root, 'Submit feedback').click();
      await settle(fixture);

      control(root, 'In your words: question 6, One thing').click();
      await settle(fixture);

      expect(said(found(root, '.sec-head h2'))).toBe('In your words');
      expect(document.activeElement).toBe(found(root, 'textarea'));
      expect(said(found(root, 'app-comment-answer .field-error'))).toBe(
        'Answer needed',
      );
    });

    it('answering a question the summary led to keeps focus in its control, and the summary is withdrawn', async () => {
      const { fixture, root, answerWith } = setUp();
      await answerWith(aDetail({ answers: ALL_REQUIRED.slice(0, 1) }));
      control(root, 'Submit feedback').click();
      await settle(fixture);
      control(root, 'In your words: question 6, One thing').click();
      await settle(fixture);
      const box = found<HTMLTextAreaElement>(root, 'textarea');

      box.value = 'C';
      box.dispatchEvent(new Event('input'));
      await settle(fixture);

      expect(document.activeElement).toBe(box);
      expect(root.querySelector('app-missing-summary .alert')).toBeNull();
      expect(root.querySelector('app-comment-answer .field-error')).toBeNull();
    });

    it('with every required answer in, the dialog says who the feedback is for, how it will be shown and that it is final', async () => {
      const { fixture, root, submissions, answerWith } = setUp();
      await answerWith(aDetail({ ...AS_PEER, answers: ALL_REQUIRED }));

      control(root, 'Submit feedback').click();
      await settle(fixture);

      const dialog = found(root, 'dialog[open]');
      expect(said(found(dialog, 'h2'))).toBe(
        'Submit feedback for Aisha Redfern?',
      );
      expect(said(dialog)).toContain('combined with other peers’');
      expect(said(dialog)).toContain('cannot be changed');
      expect(submissions).toHaveLength(0);
    });

    it('with optional questions skipped, the dialog says how many, and offers to show them; the list links to each', async () => {
      const { fixture, root, submissions, answerWith } = setUp();
      await answerWith(aDetail({ answers: ALL_REQUIRED }));

      control(root, 'Submit feedback').click();
      await settle(fixture);

      const dialog = found(root, 'dialog[open]');
      expect(said(dialog)).toContain(
        'Four optional questions have no answer. You can still answer them before you submit.',
      );

      control(dialog, 'Show unanswered questions').click();
      await settle(fixture);

      expect(root.querySelector('dialog[open]')).toBeNull();
      expect(submissions).toHaveLength(0);
      const summary = found(root, 'app-missing-summary');
      expect(said(found(summary, '.alert-title'))).toBe(
        'Four optional questions have no answer.',
      );
      expect(document.activeElement).toBe(found(summary, '.alert-title'));
      expect(allSaid(summary, 'a')).toEqual([
        'Working with others: question 3, Sharing, optional',
        'Working with others: question 4, Working pattern, optional',
        'In your words: question 5, Strengths, optional',
        'In your words: question 7, Recommend, optional',
      ]);
      // Nothing optional is marked as needing an answer.
      expect(root.querySelector('app-question .field-error')).toBeNull();
    });

    it('with every question answered the dialog says nothing of unanswered questions', async () => {
      const { fixture, root, answerWith } = setUp();
      const survey: SurveyDefinition = {
        ...VERSION,
        sections: [
          { ...VERSION.sections[0], questions: [STARS, NUMERIC] },
          { ...VERSION.sections[1], questions: [TEXT] },
        ],
      };
      await answerWith(aDetail({ survey, answers: ALL_REQUIRED }));

      control(root, 'Submit feedback').click();
      await settle(fixture);

      const dialog = found(root, 'dialog[open]');
      expect(said(dialog)).not.toContain('no answer');
      expect(() => control(dialog, 'Show unanswered questions')).toThrow();
    });

    it('confirming in the dialog submits the assignment', async () => {
      const { fixture, root, submissions, answerWith } = setUp();
      await answerWith(aDetail({ answers: ALL_REQUIRED, saveCounter: 5 }));
      control(root, 'Submit feedback').click();
      await settle(fixture);

      control(found(root, 'dialog'), 'Submit feedback').click();
      await settle(fixture);

      expect(submissions).toEqual([{ saveCounter: 5 }]);
    });

    it('when the cycle closes while the form is open, the form says so, keeps what was entered and accepts no more input', async () => {
      vi.useFakeTimers({ now: 0 });
      const { fixture, root, saves, answerWith } = setUp();
      await answerWith();
      found<HTMLInputElement>(root, 'app-stars input[value="3"]').click();
      await vi.advanceTimersByTimeAsync(2_000);

      saves[0].answer.error(refused('ASSIGNMENT_CYCLE_CLOSED'));
      fixture.detectChanges();

      expect(allSaid(found(root, 'app-survey-alert'), 'p')).toEqual([
        'This review has closed, so nothing more can be submitted.',
        'What you saved was not submitted and will not be counted.',
      ]);
      const stars = Array.from(
        root.querySelectorAll<HTMLInputElement>('app-stars input'),
      );
      expect(stars.every((star) => star.disabled)).toBe(true);
      expect(stars.find((star) => star.checked)?.value).toBe('3');
      expect(root.querySelector('app-submit-box')).toBeNull();
    });

    it('when a save is refused for good, the page says that it cannot save and how to carry on', async () => {
      vi.useFakeTimers({ now: 0 });
      const { fixture, root, saves, answerWith } = setUp();
      await answerWith();
      found<HTMLInputElement>(root, 'app-stars input[value="3"]').click();
      await vi.advanceTimersByTimeAsync(2_000);

      saves[0].answer.error(refused('ASSIGNMENT_OUT_OF_DATE'));
      fixture.detectChanges();

      expect(allSaid(found(root, 'app-survey-alert'), 'p')).toEqual([
        'Your latest answers could not be saved.',
        'Reload the page to carry on. If you report it, quote this reference: req-0042.',
      ]);
      expect(said(found(root, 'app-survey-save-status .state'))).toBe(
        'Not saved',
      );
      expect(root.querySelector('app-submit-box')).toBeNull();
    });
  });

  describe('the read-only view', () => {
    it('shows every answer as submitted, says when, lets nothing be changed, and says that no answer was given where there is none', async () => {
      const { root, answerWith } = setUp();
      await answerWith(aDetail({ ...SUBMITTED, answers: ALL_REQUIRED }));

      expect(said(found(root, 'app-assignment-head'))).toContain(
        'Submitted 2 Dec 2026, 14:30. It cannot be changed.',
      );
      const inputs = Array.from(
        root.querySelectorAll<HTMLInputElement>('input'),
      );
      expect(inputs.length).toBeGreaterThan(0);
      expect(inputs.every((input) => input.disabled)).toBe(true);
      expect(
        found<HTMLInputElement>(root, 'app-stars input:checked').value,
      ).toBe('4');
      // The optional slider was left unanswered: it does not look like the lowest rating.
      expect(root.querySelector('app-slider')).toBeNull();
      expect(allSaid(root, 'app-question .q-answer')).toContain(
        'No answer was given.',
      );
      expect(root.querySelector('app-submit-box')).toBeNull();
      expect(root.querySelector('app-survey-save-status')).toBeNull();
      expect(controls(root)).not.toContain('Submit feedback');
    });

    it('shows the title of the survey version', async () => {
      const { root, answerWith } = setUp();
      await answerWith(aDetail(SUBMITTED));

      expect(said(found(root, 'app-assignment-head'))).toContain(
        'Team 360',
      );
    });
  });
});
