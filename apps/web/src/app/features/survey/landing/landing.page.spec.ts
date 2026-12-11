import type { DateOnly, LandingPage as LandingAnswer } from '@orbit360/contract';
import { Subject } from 'rxjs';
import { NoAnswer } from '../../../core/api/api-failure';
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

  it('a failed load says that the list could not be loaded and offers "Try again"; it never says that nothing is assigned', async () => {
    const { fixture, root, reads, answerWith } = setUp();
    reads[0].error(new NoAnswer());
    await settle(fixture);

    expect(said(found(root, 'h1'))).toBe('My feedback');
    expect(said(found(root, '[role="alert"] .alert-title'))).toBe(
      'Your forms could not be loaded.',
    );
    expect(said(root)).not.toContain('Nothing needs your feedback');
    expect(root.querySelector('app-instrument-landing')).toBeNull();

    control(root, 'Try again').click();
    await answerWith(SIX);

    expect(root.querySelectorAll('app-instrument-landing')).toHaveLength(1);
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
});

describe('LandingPage: the composition', () => {
  it('draws the one composition from the answer: the title, the rows and the dial', async () => {
    const { root, answerWith } = setUp();
    await answerWith(SIX);

    expect(root.querySelector('app-instrument-landing')).not.toBeNull();
    expect(said(found(root, 'h1'))).toBe('My feedback');
    expect(allSaid(root, 'tbody td.who')).toHaveLength(5);
    expect(said(found(root, 'app-tick-dial'))).toContain('1 of 6');
  });

  it('draws none of it while loading or where the load failed', async () => {
    const { fixture, root, reads } = setUp();
    expect(root.querySelectorAll('[aria-busy="true"]').length).toBeGreaterThan(0);

    reads[0].error(new NoAnswer());
    await settle(fixture);

    expect(said(found(root, '[role="alert"] .alert-title'))).toBe('Your forms could not be loaded.');
    expect(root.querySelector('app-instrument-landing')).toBeNull();
  });
});
