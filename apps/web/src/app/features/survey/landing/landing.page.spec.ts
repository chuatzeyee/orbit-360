import type { DateOnly, LandingPage as LandingAnswer } from '@orbit360/contract';
import { Subject } from 'rxjs';
import { NoAnswer } from '../../../core/api/api-failure';
import { LOOK_KEY } from '../../../core/theme/look.service';
import { AssignmentsApi } from '../data/assignments.api';
import {
  AS_DIRECT_REPORT,
  AS_PEER,
  AS_SELF,
  SUBMITTED,
  YEAR_END,
  aLandingPage,
  aReviewSession,
  anEntry,
  assignmentId,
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
import { LandingPage } from './landing.page';

function setUp() {
  const reads: Subject<LandingAnswer>[] = [];
  const api = {
    landing: vi.fn(() => {
      const answer = new Subject<LandingAnswer>();
      reads.push(answer);
      return answer;
    }),
  };
  const fixture = render(LandingPage, {}, [
    { provide: AssignmentsApi, useValue: api },
  ]);
  const root = fixture.nativeElement as HTMLElement;
  /** The server answers with this list. */
  const answerWith = async (page: LandingAnswer) => {
    reads[reads.length - 1].next(page);
    await settle(fixture);
  };
  return { fixture, root, api, reads, answerWith };
}

/** Aisha's six assignments in one active cycle, none in a review session, in the server's order. */
const SIX = aLandingPage([
  anEntry({ ...AS_SELF, id: assignmentId(1), status: 'IN_PROGRESS' }),
  anEntry({ id: assignmentId(2) }),
  anEntry({
    id: assignmentId(3),
    ratee: { displayName: 'Chet Wilder', jobTitle: null, division: null },
  }),
  anEntry({ ...AS_PEER, id: assignmentId(4), ratee: { displayName: 'Imran Yardley', jobTitle: null, division: null } }),
  anEntry({ ...AS_DIRECT_REPORT, id: assignmentId(5), ratee: { displayName: 'Farah Lund', jobTitle: null, division: null } }),
  anEntry({ ...SUBMITTED, id: assignmentId(6), ratee: { displayName: 'Devi Norwood', jobTitle: null, division: null } }),
]);

describe('LandingPage: My feedback', () => {
  it('while loading, stands a placeholder for the opening sentence and for the rows, and says nothing about what is assigned', () => {
    const { root } = setUp();

    expect(root.querySelector('h1')).toBeNull();
    expect(root.querySelectorAll('[aria-busy="true"]').length).toBeGreaterThan(0);
    expect(said(root)).not.toContain('Nothing needs');
  });

  it('lists six entries in the server’s order, each with what an entry says', async () => {
    const { root, answerWith } = setUp();
    await answerWith(SIX);

    expect(allSaid(root, 'app-assignment-row h2')).toEqual([
      'Self-assessment',
      'Feedback for Ben Thorne',
      'Feedback for Chet Wilder',
      'Feedback for Imran Yardley',
      'Feedback for Farah Lund',
      'Feedback for Devi Norwood',
    ]);
    expect(allSaid(root, 'app-assignment-row app-status')).toEqual([
      'In progress',
      'Not started',
      'Not started',
      'Not started',
      'Not started',
      'Submitted',
    ]);
    expect(said(found(root, '.hero-sentence'))).toBe(
      'Five things need your feedback by 4 Dec 2026.',
    );
  });

  it('greets the person in a heading of its own, by the time of day, and the opening sentence follows it', async () => {
    const { root, answerWith } = setUp();
    await answerWith(SIX);

    expect(said(found(root, 'h1'))).toMatch(
      /^Good (morning|afternoon|evening)$/,
    );
    expect(found(root, 'h1').nextElementSibling).toBe(
      found(root, '.hero-sentence'),
    );
  });

  it('counts its figures from the same list: five to do, the share answered, one of six forms done, and the days to the due date', async () => {
    const { root, answerWith } = setUp();
    await answerWith(
      aLandingPage([
        ...SIX.items.slice(0, 5),
        anEntry({
          ...SUBMITTED,
          id: assignmentId(6),
          progress: {
            answered: 3,
            required: 3,
            answeredCount: 3,
            questionCount: 3,
            sections: [],
          },
        }),
      ]),
    );

    // Every question counts, optional ones included: 3 of 38.
    expect(allSaid(root, '.kpi-trio dd')).toEqual(['5 forms', '8%']);
    expect(
      found(root, 'app-progress-ring').getAttribute('aria-label'),
    ).toBe('1 of 6 forms submitted');
  });

  it('the figure in the opening sentence equals the entries still to do in the list beneath', async () => {
    const { root, answerWith } = setUp();
    await answerWith(SIX);

    const toDo = allSaid(root, 'app-assignment-row app-status').filter(
      (status) => status !== 'Submitted',
    );
    expect(toDo).toHaveLength(5);
    expect(said(found(root, '.hero-sentence'))).toContain('Five things');
  });

  it('names the cycle, and the due date of what is still to do, where every entry is of one cycle', async () => {
    const { root, answerWith } = setUp();
    await answerWith(SIX);

    expect(said(found(root, '.cycle-pill'))).toBe('Year-end 360 review 2026');
    expect(said(found(root, '.due-pill'))).toBe('8 days left');
  });

  it('names no one cycle where the entries are of several', async () => {
    const { root, answerWith } = setUp();
    await answerWith(
      aLandingPage([
        anEntry(),
        anEntry({
          id: assignmentId(2),
          cycle: {
            ...YEAR_END,
            id: YEAR_END.id.replace('1', '2') as typeof YEAR_END.id,
            name: 'Team review',
            dueDate: '2026-12-11' as DateOnly,
          },
        }),
      ]),
    );

    expect(root.querySelector('.cycle-pill')).toBeNull();
    expect(said(found(root, '.hero-sentence'))).toBe(
      'Two things need your feedback. The first is due 4 Dec 2026.',
    );
  });

  it('only the hero carries the go button, to the first thing still to do; the cards are secondary and what was sent is read from its row', async () => {
    const { root, answerWith } = setUp();
    await answerWith(SIX);

    const go = root.querySelectorAll<HTMLAnchorElement>('.btn.go');
    expect(go).toHaveLength(1);
    expect(said(go[0])).toBe('Continue self-assessment');
    expect(go[0].getAttribute('href')).toBe(`/survey/assignments/${assignmentId(1)}`);
    expect(
      Array.from(root.querySelectorAll('app-assignment-row .a a'), (a) =>
        a.className.replace('row-action', '').trim(),
      ),
    ).toEqual([
      'btn secondary',
      'btn secondary',
      'btn secondary',
      'btn secondary',
      'btn secondary',
      'btn ghost sm',
    ]);
    expect(found(root, '.sent-card app-assignment-row h2').textContent).toContain(
      'Devi Norwood',
    );
  });

  it('with entries, carries no general statement on how answers are shown: that is said at the start of the form and before submitting', async () => {
    const { root, answerWith } = setUp();
    await answerWith(SIX);

    expect(root.querySelector('section.promises, app-promise-strip')).toBeNull();
    expect(said(root)).not.toContain('How your answers are shown');
    expect(said(root)).not.toContain('combined');
    expect(said(root)).not.toContain('word for word');
  });

  it('with no assignment in any active cycle, says that nothing needs feedback and when requests will appear, and nothing else', async () => {
    const { root, answerWith } = setUp();
    await answerWith(aLandingPage([]));

    expect(said(found(root, '.hero-sentence'))).toBe(
      'Nothing needs your feedback right now.',
    );
    expect(root.querySelector('.hero-note')).toBeNull();
    expect(said(found(root, 'app-empty-state'))).toContain(
      'Nothing to answer',
    );
    expect(root.querySelector('app-assignment-row')).toBeNull();
    expect(root.querySelector('.kpi-trio')).toBeNull();
    expect(root.querySelectorAll('button, a')).toHaveLength(0);
  });

  it('a failed load says that the list could not be loaded and offers "Try again"; it never says that nothing is assigned', async () => {
    const { fixture, root, reads, answerWith } = setUp();
    reads[0].error(new NoAnswer());
    await settle(fixture);

    expect(said(found(root, 'h1'))).toBe('My feedback');
    expect(said(found(root, '[role="alert"] .alert-title'))).toBe(
      'Your forms could not be loaded.',
    );
    expect(said(root)).not.toContain('Nothing needs your feedback');
    expect(root.querySelector('app-assignment-row')).toBeNull();

    control(root, 'Try again').click();
    await answerWith(SIX);

    expect(root.querySelectorAll('app-assignment-row')).toHaveLength(6);
    expect(root.querySelector('[role="alert"]')).toBeNull();
  });

  it('an unexpected failure gives the reference to quote', async () => {
    const { fixture, root, reads } = setUp();
    reads[0].error(refused('INTERNAL_ERROR'));
    await settle(fixture);

    expect(said(found(root, '[role="alert"]'))).toContain(
      'quote this reference: req-0042',
    );
  });

  it('a survey version that cannot be read is the failed state with the reference, and "Try again" is not offered as a cure', async () => {
    const { fixture, root, reads } = setUp();
    reads[0].error(refused('SURVEY_VERSION_UNREADABLE'));
    await settle(fixture);

    expect(said(found(root, '[role="alert"]'))).toContain(
      'quote this reference: req-0042',
    );
    expect(root.querySelectorAll('button')).toHaveLength(0);
    expect(said(root)).not.toContain('Nothing needs your feedback');
  });

  it('a review session among the entries is counted once in the opening sentence, and has its place in the list', async () => {
    const { root, answerWith } = setUp();
    await answerWith(aLandingPage([aReviewSession(), anEntry()]));

    expect(said(found(root, '.hero-sentence'))).toBe(
      'Two things need your feedback by 4 Dec 2026.',
    );
    // Its row is the review sessions feature's; the assignment beside it is listed as usual.
    expect(root.querySelectorAll('app-assignment-row')).toHaveLength(1);
  });

  it('with everything submitted, says so', async () => {
    const { root, answerWith } = setUp();
    await answerWith(aLandingPage([anEntry(SUBMITTED)]));

    expect(said(found(root, '.hero-sentence'))).toBe(
      'You have submitted everything asked of you.',
    );
    expect(said(found(root, '.to-do app-empty-state'))).toContain(
      'Nothing to answer',
    );
    expect(said(found(root, '.sent-card app-assignment-row .a a .words'))).toBe(
      'Read what you sent',
    );
    expect(root.querySelector('.btn.go')).toBeNull();
  });
});

describe('LandingPage: the two looks', () => {
  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-look');
  });

  it('under Luminous, draws the hero and the task cards, and nothing of the Instrument composition', async () => {
    const { root, answerWith } = setUp();
    await answerWith(SIX);

    expect(root.querySelector('app-hero-band')).not.toBeNull();
    expect(root.querySelector('app-instrument-landing')).toBeNull();
  });

  it('under Instrument, draws the Instrument composition from the same answer, and nothing of the Luminous one', async () => {
    localStorage.setItem(LOOK_KEY, 'instrument');
    const { root, answerWith } = setUp();
    await answerWith(SIX);

    expect(root.querySelector('app-instrument-landing')).not.toBeNull();
    expect(root.querySelector('app-hero-band')).toBeNull();
    expect(root.querySelector('app-assignment-row')).toBeNull();
    expect(said(found(root, 'h1'))).toBe('My feedback');
    expect(allSaid(root, 'tbody td.who')).toHaveLength(5);
    expect(said(found(root, 'app-tick-dial'))).toContain('1 of 6');
  });

  it('under Instrument, the loading and failed states are the shared ones', async () => {
    localStorage.setItem(LOOK_KEY, 'instrument');
    const { fixture, root, reads } = setUp();
    expect(root.querySelectorAll('[aria-busy="true"]').length).toBeGreaterThan(0);

    reads[0].error(new NoAnswer());
    await settle(fixture);

    expect(said(found(root, '[role="alert"] .alert-title'))).toBe('Your forms could not be loaded.');
    expect(root.querySelector('app-instrument-landing')).toBeNull();
  });
});
