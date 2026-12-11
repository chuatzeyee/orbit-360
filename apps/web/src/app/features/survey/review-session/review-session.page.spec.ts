import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { ReviewSessionDetail } from '@orbit360/contract';
import { rating } from '../form/answers';
import { refused } from '../testing/assignments.fixture';
import { allSaid, control, said } from '../testing/render';
import { ReviewSessionPage } from './review-session.page';
import { fieldIdOf } from './review-session.state';
import { ReviewSessionStore } from './review-session.store';
import {
  AT_10_47,
  LISE,
  NURUL,
  RAJESH,
  REPORTS_TO_RATER,
  SESSION,
  STATEMENTS,
  TAN,
  TWELVE_ON_ONE_PAGE,
  LIKELY,
  aMember,
  aSession,
  answerTo,
  firstAnswered,
  submitted,
} from './testing/review-session.fixture';
import { draw, stubApi } from './testing/review-session.stub';

/** The page at the address of a review session; `detail` is the server's answer, where it gives one. */
async function page(detail?: ReviewSessionDetail) {
  const api = stubApi();
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), ...(api.providers as [])],
  });
  const fixture = draw(ReviewSessionPage, { reviewSessionId: SESSION });
  const host = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    // Lets the promises of a confirmed submission run, then the page draw what followed.
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    fixture.detectChanges();
  };
  if (detail) {
    api.opened[0].next(detail);
    await settle();
  }
  return {
    api,
    fixture,
    host,
    settle,
    store: fixture.debugElement.injector.get(ReviewSessionStore),
  };
}

const COMPLETE = { answers: firstAnswered(12) };

afterEach(() => {
  document.body.replaceChildren();
  document.documentElement.style.scrollPaddingTop = '';
});

describe('ReviewSessionPage: opening', () => {
  it('shows a loading state until an answer arrives, never an empty form', async () => {
    const { host } = await page();

    expect(host.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(host.querySelector('.sheet')).toBeNull();
    expect(host.querySelector('input, textarea, button')).toBeNull();
  });

  it('says that the review session could not be found, with the way back to My feedback', async () => {
    const { api, host, settle } = await page();

    api.opened[0].error(refused('NOT_FOUND'));
    await settle();

    expect(said(host.querySelector('h1'))).toBe(
      'Review session not found',
    );
    expect(control(host, 'Back to My feedback').getAttribute('href')).toBe(
      '/survey',
    );
    expect(host.querySelector('.sheet')).toBeNull();
  });

  it('says that the form could not be loaded, gives the request identifier and tries again', async () => {
    const { api, host, settle } = await page();

    api.opened[0].error(refused('INTERNAL_ERROR', undefined, 'req-500'));
    await settle();

    expect(allSaid(host, '[role="alert"] p')).toEqual([
      'The form could not be loaded.',
      'Try again. If it keeps happening, quote this reference: req-500.',
    ]);

    control(host, 'Try again').click();
    await settle();
    expect(api.opened).toHaveLength(2);
    expect(host.querySelector('[aria-busy="true"]')).not.toBeNull();

    api.opened[1].next(aSession());
    await settle();
    expect(host.querySelector('.sheet')).not.toBeNull();
  });

  it('says that the form cannot be shown where the survey version cannot be read, with the reference', async () => {
    const { api, host, settle } = await page();

    api.opened[0].error(
      refused('SURVEY_VERSION_UNREADABLE', undefined, 'req-7'),
    );
    await settle();

    expect(said(host.querySelector('h1'))).toBe('This form cannot be shown.');
    expect(said(host)).toContain(
      'If you report it, quote this reference: req-7.',
    );
  });
});

describe('ReviewSessionPage: the form', () => {
  it('says that the feedback is for four reviewees, names the cycle and gives the due date', async () => {
    const { host } = await page(aSession());

    expect(said(host.querySelector('h1'))).toBe('Feedback for four reviewees');
    expect(allSaid(host, '.form-meta p')).toEqual([
      'Year-end 360 review 2026',
      'Due 4 Dec 2026',
    ]);
    expect(control(host, 'Back to My feedback').getAttribute('href')).toBe('/survey');
    expect(allSaid(host, 'app-reviewee-band .head-name')).toEqual([
      'Tansy Wynn Lowe',
      'Rajesh Keswick',
      'Nurul Hartley',
      'Lise Jo Hurst',
    ]);
  });

  it('lays the form out on a sheet that knows how many reviewees it holds, with their relationships at its head', async () => {
    const { host } = await page(aSession());
    const sheet = host.querySelector<HTMLElement>('.sheet');

    expect(sheet?.style.getPropertyValue('--n')).toBe('4');
    expect(sheet?.firstElementChild?.tagName).toBe(
      'APP-REVIEWEE-RELATIONSHIPS',
    );
    // The band stays in view in the session bar, whose title is the page's heading.
    expect(host.querySelector('app-session-bar app-reviewee-band')).not.toBeNull();
    expect(said(host.querySelector('app-session-bar h1'))).toBe(
      'Feedback for four reviewees',
    );
  });

  it('shows one section at a time where the version says so, each question once in the published order', async () => {
    const { host } = await page(aSession());

    expect(allSaid(host, '.sheet h2.headline')).toEqual(['Technical judgement']);
    expect(said(host.querySelector('.sec-head .overline'))).toBe('Section 1 of 2');
    expect(
      host.querySelectorAll(
        'app-instrument-question-block, app-question-block',
      ),
    ).toHaveLength(7);
    expect(
      said(host.querySelector('app-instrument-question-block h3')),
    ).toContain(STATEMENTS[0].text);
    expect(control(host, 'Continue to Working with others')).toBeTruthy();
  });

  it('says at the foot of a section what is still missing in it, and where the first gap is', async () => {
    const { host, store, fixture } = await page(
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe', { answers: firstAnswered(6) }),
        aMember(RAJESH, 2, 'Rajesh Keswick', { answers: firstAnswered(4) }),
      ]),
    );

    expect(said(host.querySelector('.foot-note'))).toBe(
      'Two required answers are missing in this section. The first is question 5, Rajesh Keswick.',
    );

    store.answer(RAJESH, STATEMENTS[4].id, rating(3));
    store.answer(RAJESH, STATEMENTS[5].id, rating(3));
    fixture.detectChanges();
    expect(host.querySelector('.foot-note')).toBeNull();
  });

  it('moving on with answers missing is never refused: the list of them appears, takes focus, and each entry names the question and the reviewee', async () => {
    const { host, store, settle } = await page(
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe', { answers: firstAnswered(6) }),
        aMember(RAJESH, 2, 'Rajesh Keswick', { answers: firstAnswered(5) }),
      ]),
    );

    control(host, 'Continue to Working with others').click();
    await settle();

    expect(allSaid(host, '.sheet h2.headline')).toEqual(['Working with others']);
    const summary = host.querySelector('app-missing-summary');
    expect(said(summary?.querySelector('.alert-title'))).toBe(
      'One required answer is still missing in Technical judgement. One optional question has no answer.',
    );
    expect(document.activeElement).toBe(summary?.querySelector('.alert-title'));
    // Required first; then each optional question skipped, with whom it was skipped for.
    expect(allSaid(host, 'app-missing-summary a')).toEqual([
      'Question 6, Rajesh Keswick',
      'Question 7, optional, no answer for Tansy Wynn Lowe and Rajesh Keswick',
    ]);
    expect(store.currentSection()).not.toBeNull();
  });

  it('an entry of the list leads to that reviewee’s input, in the section that was left, where it is marked "Answer needed"', async () => {
    const { host, settle } = await page(
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe', { answers: firstAnswered(6) }),
        aMember(RAJESH, 2, 'Rajesh Keswick', { answers: firstAnswered(5) }),
      ]),
    );
    control(host, 'Continue to Working with others').click();
    await settle();

    control(host, 'Question 6, Rajesh Keswick').click();
    await settle();

    expect(allSaid(host, '.sheet h2.headline')).toEqual(['Technical judgement']);
    const input = host.querySelector(
      `[id="${fieldIdOf(RAJESH, STATEMENTS[5].id)}"]`,
    );
    expect(input).not.toBeNull();
    expect(document.activeElement).toBe(input);
    expect(
      said(input?.closest('app-tick-scale')?.querySelector('.cap')),
    ).toBe('Rajesh Keswick: Answer needed');
  });

  it('a move with nothing missing puts focus on the new section’s heading', async () => {
    const all = [...firstAnswered(6), answerTo(LIKELY)];
    const { host, settle } = await page(
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe', { answers: all }),
        aMember(RAJESH, 2, 'Rajesh Keswick', { answers: all }),
      ]),
    );

    control(host, 'Continue to Working with others').click();
    await settle();

    expect(host.querySelector('app-missing-summary')).toBeNull();
    expect(said(document.activeElement)).toBe('Working with others');
    expect(control(host, 'Back to Technical judgement')).toBeTruthy();
  });

  describe('bringing the new section into view (bug: the page stayed at the bottom)', () => {
    const original = Element.prototype.scrollIntoView;
    let scrolled: ReturnType<typeof vi.fn>;
    beforeEach(() => {
      scrolled = vi.fn();
      Element.prototype.scrollIntoView = scrolled as never;
    });
    afterEach(() => {
      Element.prototype.scrollIntoView = original;
    });

    it('a move with nothing skipped brings the new section to the top, and its heading takes focus without a second scroll', async () => {
      const all = [...firstAnswered(6), answerTo(LIKELY)];
      const { host, settle } = await page(
        aSession([
          aMember(TAN, 1, 'Tansy Wynn Lowe', { answers: all }),
          aMember(RAJESH, 2, 'Rajesh Keswick', { answers: all }),
        ]),
      );

      control(host, 'Continue to Working with others').click();
      await settle();

      const heading = host.querySelector('.sheet h2.headline');
      expect(scrolled).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' });
      expect(scrolled.mock.contexts.at(-1)).toBe(heading?.closest('section'));
      expect(document.activeElement).toBe(heading);
    });

    it('a move with something skipped brings the list of it to the top', async () => {
      const { host, settle } = await page(
        aSession([
          aMember(TAN, 1, 'Tansy Wynn Lowe', { answers: firstAnswered(6) }),
          aMember(RAJESH, 2, 'Rajesh Keswick', { answers: firstAnswered(6) }),
        ]),
      );

      control(host, 'Continue to Working with others').click();
      await settle();

      const summary = host.querySelector('app-missing-summary');
      expect(said(summary?.querySelector('.alert-title'))).toBe(
        'One optional question in Technical judgement has no answer.',
      );
      expect(scrolled.mock.contexts.at(-1)).toBe(summary);
    });
  });

  it('shows every section on the one page where the version says so, with the band and no "Continue"', async () => {
    const { host } = await page(
      aSession(undefined, { survey: TWELVE_ON_ONE_PAGE }),
    );

    expect(allSaid(host, '.sheet h2.headline')).toEqual([
      'Technical judgement',
      'Working with others',
    ]);
    expect(
      host.querySelectorAll(
        'app-instrument-question-block, app-question-block',
      ),
    ).toHaveLength(15);
    expect(host.querySelector('app-section-foot')).toBeNull();
    expect(host.querySelector('.foot-note')).toBeNull();
    expect(host.querySelector('app-reviewee-band')).not.toBeNull();
  });

  it('carries the save status in the session bar and the submit box in the rail, and no control for saving a draft', async () => {
    const { host } = await page(aSession());

    expect(host.querySelector('app-session-bar app-survey-save-status .note')).toBeNull();
    expect(said(host.querySelector('.submit-box .submit-left'))).toBe(
      '48 required answers to go',
    );
    expect(
      Array.from(host.querySelectorAll('button'), said).filter((words) =>
        /save/i.test(words),
      ),
    ).toEqual([]);
  });

  it('a reviewee submitted earlier is read-only and marked "Submitted", and the others can be edited', async () => {
    const { host } = await page(
      aSession([
        submitted(TAN, 1, 'Tansy Wynn Lowe'),
        aMember(RAJESH, 2, 'Rajesh Keswick'),
      ]),
    );
    const cells = Array.from(
      host
        .querySelectorAll('app-instrument-question-block')[0]
        .querySelectorAll('app-tick-scale'),
    );
    const locked = (cell: Element) =>
      Array.from(cell.querySelectorAll('input')).every(
        (input) => input.disabled,
      );

    expect(locked(cells[0])).toBe(true);
    expect(locked(cells[1])).toBe(false);
    expect(allSaid(host, 'app-reviewee-band .head-n')).toEqual([
      'Submitted',
      '0 of 15',
    ]);
    expect(said(host.querySelector('.submit-box .submit-left'))).toBe(
      '12 required answers to go',
    );
  });

  it('opened once every reviewee is submitted, the whole form is read-only and offers neither saving nor submitting', async () => {
    const { host } = await page(
      aSession([
        submitted(TAN, 1, 'Tansy Wynn Lowe'),
        submitted(RAJESH, 2, 'Rajesh Keswick'),
      ]),
    );

    expect(allSaid(host, '.form-meta p')).toEqual([
      'Year-end 360 review 2026',
      'Submitted 26 Nov 2026, 10:47. It cannot be changed.',
    ]);
    expect(host.querySelector('.save-box')).toBeNull();
    expect(host.querySelector('.submit-box')).toBeNull();
    expect(host.querySelector('dialog')).toBeNull();
    expect(
      Array.from(host.querySelectorAll('.sheet input')).every(
        (i) => (i as HTMLInputElement).disabled,
      ),
    ).toBe(true);
  });

  it('with optional questions skipped, the dialog says how many and offers to list them, each with a link', async () => {
    const { host, store, api, settle } = await page(
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe', COMPLETE),
        aMember(LISE, 2, 'Lise Jo Hurst', { ...REPORTS_TO_RATER, ...COMPLETE }),
      ]),
    );

    store.pressSubmitAll();
    await settle();
    const dialog = host.querySelector('dialog[open]');
    expect(said(dialog)).toContain(
      'Three optional questions have no answer.',
    );

    control(dialog as HTMLElement, 'Show unanswered questions').click();
    await settle();

    expect(host.querySelector('dialog[open]')).toBeNull();
    expect(api.submissions).toHaveLength(0);
    const summary = host.querySelector('app-missing-summary');
    expect(said(summary?.querySelector('.alert-title'))).toBe(
      'Three optional questions have no answer.',
    );
    expect(allSaid(host, 'app-missing-summary a')).toEqual([
      'Question 7, optional, no answer for Tansy Wynn Lowe and Lise Jo Hurst',
      'Question 13, optional, no answer for Tansy Wynn Lowe and Lise Jo Hurst',
      'Question 15, optional, no answer for Tansy Wynn Lowe and Lise Jo Hurst',
    ]);
  });

  it('submitting with required answers missing lists them first, then the optional questions skipped', async () => {
    const { host, store, settle } = await page(
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe', { answers: firstAnswered(11) }),
        aMember(LISE, 2, 'Lise Jo Hurst', { ...REPORTS_TO_RATER, ...COMPLETE }),
      ]),
    );

    store.pressSubmitAll();
    await settle();

    expect(host.querySelector('dialog[open]')).toBeNull();
    expect(said(host.querySelector('app-missing-summary .alert-title'))).toBe(
      'One required answer is still missing. Three optional questions have no answer.',
    );
    expect(allSaid(host, 'app-missing-summary a')[0]).toBe(
      'Question 14, Tansy Wynn Lowe',
    );
    expect(allSaid(host, 'app-missing-summary a')).toHaveLength(4);
  });

  it('once the last reviewees are submitted in this visit, the confirmation takes the form’s place', async () => {
    const { host, store, api, settle } = await page(
      aSession([
        aMember(TAN, 1, 'Tansy Wynn Lowe', COMPLETE),
        aMember(LISE, 2, 'Lise Jo Hurst', { ...REPORTS_TO_RATER, ...COMPLETE }),
      ]),
    );

    store.pressSubmitAll();
    await settle();
    host.querySelector<HTMLButtonElement>('dialog .btn.send')?.click();
    await settle();
    api.submissions[0].answer.next({
      state: 'SUBMITTED',
      submissions: [TAN, LISE].map((assignmentId) => ({
        assignmentId,
        submittedAt: AT_10_47,
        wasAlreadySubmitted: false,
      })),
    });
    await settle();

    expect(said(host.querySelector('h1'))).toBe(
      'Your feedback for two reviewees has been submitted.',
    );
    expect(host.querySelector('.sheet')).toBeNull();
    expect(host.querySelector('app-review-session-done')).not.toBeNull();
  });

  it('says that the review has closed when a save is refused for it, and offers nothing more', async () => {
    const { host, store, api, fixture } = await page(aSession());
    vi.useFakeTimers();
    try {
      store.answer(NURUL, STATEMENTS[0].id, rating(4));
      vi.advanceTimersByTime(2_000);

      api.saves[0].answer.error(refused('ASSIGNMENT_CYCLE_CLOSED'));
      fixture.detectChanges();

      expect(allSaid(host, '.sheet > [role="alert"] p')).toEqual([
        'This review has closed, so nothing more can be submitted.',
        'What you saved was not submitted and will not be counted.',
      ]);
      expect(host.querySelector('.submit-box')).toBeNull();
      expect(
        Array.from(host.querySelectorAll('.sheet input')).every(
          (i) => (i as HTMLInputElement).disabled,
        ),
      ).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('says that the page can save no more, and to reload, when a save was refused for a reason it cannot act on', async () => {
    const { host, store, api, fixture } = await page(aSession());
    vi.useFakeTimers();
    try {
      store.answer(NURUL, STATEMENTS[0].id, rating(4));
      vi.advanceTimersByTime(2_000);

      api.saves[0].answer.error(
        refused('ASSIGNMENT_NOT_IN_REVIEW_SESSION', undefined, 'req-31'),
      );
      fixture.detectChanges();

      expect(allSaid(host, '.sheet > [role="alert"] p')).toEqual([
        'Your latest answers could not be saved.',
        'Reload the page to carry on. If you report it, quote this reference: req-31.',
      ]);
      expect(host.querySelector('.submit-box')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('no rule of the page cuts a name short', () => {
    const styles = (
      ReviewSessionPage as unknown as { ɵcmp: { styles: string[] } }
    ).ɵcmp.styles.join('\n');

    expect(styles).toContain('.sheet');
    expect(styles).not.toMatch(/text-overflow|ellipsis|line-clamp/);
  });
});
