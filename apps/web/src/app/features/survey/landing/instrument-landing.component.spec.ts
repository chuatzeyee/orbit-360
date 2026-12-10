import type {
  LandingPage as Answer,
  RaterCycle,
  ReviewSessionMemberSummary,
} from '@orbit360/contract';
import { formAddress } from '../addresses';
import { reviewSessionAddress } from '../review-session/review-session.api';
import {
  AT_10_42,
  RAJESH,
  SESSION,
  TAN,
  aMember,
  firstAnswered,
} from '../review-session/testing/review-session.fixture';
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
} from '../testing/assignments.fixture';
import { allSaid, found, render, said } from '../testing/render';
import {
  InstrumentLandingComponent,
  type NextAction,
} from './instrument-landing.component';
import { landingFigures } from './landing-figures';

/** A member as the landing page is sent it: the summary, without the answers and the counter. */
function summaryOf(
  member: ReturnType<typeof aMember>,
): ReviewSessionMemberSummary {
  return Object.fromEntries(
    Object.entries(member).filter(
      ([field]) => field !== 'answers' && field !== 'saveCounter',
    ),
  ) as unknown as ReviewSessionMemberSummary;
}

/** Aisha's six assignments in one active cycle, in the server's order. */
const SIX = aLandingPage([
  anEntry({ ...AS_SELF, id: assignmentId(1), status: 'IN_PROGRESS' }),
  anEntry({ id: assignmentId(2) }),
  anEntry({
    id: assignmentId(3),
    ratee: { displayName: 'Chet Wilder', jobTitle: null, division: null },
  }),
  anEntry({
    ...AS_PEER,
    id: assignmentId(4),
    ratee: { displayName: 'Imran Yardley', jobTitle: null, division: null },
  }),
  anEntry({
    ...AS_DIRECT_REPORT,
    id: assignmentId(5),
    ratee: { displayName: 'Farah Lund', jobTitle: null, division: null },
  }),
  anEntry({
    ...SUBMITTED,
    id: assignmentId(6),
    ratee: { displayName: 'Devi Norwood', jobTitle: null, division: null },
  }),
]);

const CONTINUE_SELF: NextAction = {
  words: 'Continue self-assessment',
  address: formAddress(assignmentId(1)),
  started: true,
};

/** A review session of two peers, three answers in for Tansy, saved at 10:42. */
const WITH_SESSION = aLandingPage([
  aReviewSession({
    lastSavedAt: AT_10_42,
    members: [
      summaryOf(aMember(TAN, 1, 'Tansy Wynn Lowe', { answers: firstAnswered(3) })),
      summaryOf(aMember(RAJESH, 2, 'Rajesh Keswick')),
    ],
  }),
  anEntry({ id: assignmentId(2) }),
]);

/** The first line of a cell or a row: its own text, before the sub line. */
function leadOf(element: Element): string {
  return Array.from(element.childNodes)
    .filter((node) => node.nodeType === Node.TEXT_NODE)
    .map((node) => node.textContent ?? '')
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

function draw(
  page: Answer,
  next: NextAction | null = CONTINUE_SELF,
  cycle: RaterCycle | null = YEAR_END,
) {
  const fixture = render(InstrumentLandingComponent, {
    page,
    figures: landingFigures(page),
    cycle,
    next,
  });
  return { fixture, root: fixture.nativeElement as HTMLElement };
}

describe('InstrumentLandingComponent: My feedback in the Instrument look', () => {
  it('heads the page with its one title, the cycle as live, the due date with the days left, and the one action', () => {
    const { root } = draw(SIX);

    expect(said(found(root, 'h1'))).toBe('My feedback');
    expect(allSaid(root, 'app-instrument-head .sub span')).toEqual([
      'Year-end 360 review 2026',
      'Due 4 Dec 2026, 8 days left',
    ]);
    expect(found(root, 'app-instrument-head .sub .live').textContent).toContain(
      'Year-end',
    );
    const go = found<HTMLAnchorElement>(
      root,
      'app-instrument-head .btn.primary',
    );
    expect(said(go)).toBe('Continue self-assessment');
    expect(go.getAttribute('href')).toBe(
      `/survey/assignments/${assignmentId(1)}`,
    );
  });

  it('names no cycle where the entries are of several, and no action where nothing is to do', () => {
    const { root } = draw(aLandingPage([anEntry(SUBMITTED)]), null, null);

    expect(root.querySelectorAll('app-instrument-head .sub span')).toHaveLength(
      0,
    );
    expect(root.querySelector('app-instrument-head a')).toBeNull();
  });

  it('draws the dial as the forms done of the total, beside three facts in the words of the cycle’s minimum', () => {
    const { root } = draw(SIX);

    const dial = found(root, 'app-tick-dial');
    expect(dial.getAttribute('aria-label')).toBe('1 of 6 forms submitted');
    expect(said(dial)).toContain('1 of 6');
    expect(said(dial)).toContain('submitted');
    expect(allSaid(root, '.facts dt')).toEqual([
      'Peer and direct report answers are combined',
      'Manager and self answers are named',
      'Every answer saves as you go',
    ]);
    expect(said(found(root, '.facts dd'))).toContain(
      'three or more of you respond',
    );
  });

  it('lists what is to do as a table: who, the relationship with how answers are shown, the progress as ticks, and an action named for the person', () => {
    const { root } = draw(SIX);

    expect(said(found(root, '.to-do h2'))).toBe('To do');
    expect(said(found(root, '.to-do header p'))).toBe('5 forms');
    expect(allSaid(root, 'tbody td.who .name')).toEqual([
      'Aisha Redfern',
      'Ben Thorne',
      'Chet Wilder',
      'Imran Yardley',
      'Farah Lund',
    ]);
    const ben = found(root, 'tbody tr:nth-child(2)');
    expect(leadOf(found(ben, 'td.lead'))).toBe('Reports to you');
    expect(said(found(ben, '.sub'))).toBe('Shown with your name');
    expect(said(found(ben, '.state'))).toBe('Not started');
    expect(said(found(root, 'tbody tr:nth-child(4) .sub'))).toBe(
      'Combined with other peers’ answers',
    );
    expect(root.querySelectorAll('tbody app-tick-strip')).toHaveLength(5);
    expect(allSaid(root, 'tbody a')).toEqual([
      'Continue self-assessment',
      'Start feedback for Ben Thorne',
      'Start feedback for Chet Wilder',
      'Start feedback for Imran Yardley',
      'Start feedback for Farah Lund',
    ]);
    expect(found(root, 'tbody tr:nth-child(1) a').className).toContain(
      'primary',
    );
    expect(found(root, 'tbody tr:nth-child(2) a').className).not.toContain(
      'primary',
    );
    expect(root.querySelector('th:nth-child(4)')?.textContent).not.toContain(
      'Last saved',
    );
  });

  it('a review session spans its reviewees as rows: the relationship, when it was last saved and the one action sit on the first row', () => {
    const { root } = draw(WITH_SESSION, null);

    expect(allSaid(root, 'tbody td.who .name')).toEqual([
      'Tansy Wynn Lowe',
      'Rajesh Keswick',
      'Ben Thorne',
    ]);
    expect(allSaid(root, 'thead th')).toEqual([
      'Who',
      'Your relationship',
      'Progress',
      'Last saved',
      'Action',
    ]);
    const spanning = root.querySelectorAll(
      'tbody tr:nth-child(1) td[rowspan="2"]',
    );
    expect(spanning).toHaveLength(3);
    expect(leadOf(spanning[0])).toBe('Your peer, one review session');
    expect(said(found(spanning[0], '.sub'))).toBe(
      'Combined with other peers’ answers',
    );
    expect(said(spanning[1])).toBe('26 Nov 2026, 10:42');
    expect(said(spanning[2])).toBe(
      'Continue feedback for Tansy Wynn Lowe and Rajesh Keswick',
    );
    expect(root.querySelectorAll('tbody tr:nth-child(2) td')).toHaveLength(2);
    expect(allSaid(root, 'tbody .state')).toEqual([
      '3 of 15',
      'Not started',
      'Not started',
    ]);
    expect(found<HTMLAnchorElement>(root, 'tbody a').getAttribute('href')).toBe(
      reviewSessionAddress(SESSION).join('/'),
    );
  });

  it('lists what was submitted with the relationship and when it was sent, and the way to read it', () => {
    const { root } = draw(SIX);

    expect(said(found(root, '.submitted h2'))).toBe('Submitted');
    expect(said(found(root, '.submitted header p'))).toBe('1 form');
    const row = found(root, '.submitted .list li .t');
    expect(leadOf(row)).toBe('Devi Norwood');
    expect(said(found(row, 'small'))).toBe(
      'Reports to you, sent 2 Dec 2026 at 14:30',
    );
    expect(said(found(root, '.submitted .list li a'))).toBe(
      'Read what you sent for Devi Norwood',
    );
  });

  it('gives the three habits of useful feedback, their leads without a full stop', () => {
    const { root } = draw(SIX);

    expect(said(found(root, '.tips h2'))).toBe('Useful feedback');
    expect(
      Array.from(root.querySelectorAll('.tips .list li .t'), leadOf),
    ).toEqual([
      'Be specific',
      'Say what to keep and what to try',
      'Rate what you have seen',
    ]);
    expect(allSaid(root, '.tips .list li small')).toEqual([
      'Name a moment: “in the October design review” beats “always”.',
      'One of each is plenty.',
      'Where you have not seen it, say so in a comment.',
    ]);
  });

  it('with everything submitted, keeps the caught-up state in the To do panel', () => {
    const { root } = draw(aLandingPage([anEntry(SUBMITTED)]), null);

    const note = found(root, '.to-do .caught-up .t');
    expect(leadOf(note)).toBe('Nothing to answer');
    expect(said(found(note, 'small'))).toBe(
      'New forms appear here when a review starts.',
    );
    expect(root.querySelector('table')).toBeNull();
    expect(root.querySelectorAll('.submitted .list li')).toHaveLength(1);
  });

  it('with nothing assigned, draws no dial, no submitted panel and no link', () => {
    const { root } = draw(aLandingPage([]), null, null);

    expect(root.querySelector('app-tick-dial')).toBeNull();
    expect(root.querySelector('.submitted')).toBeNull();
    expect(said(found(root, '.caught-up'))).toContain('Nothing to answer');
    expect(root.querySelectorAll('a, button')).toHaveLength(0);
  });

  it('labels in sentence case, and carries no dash or middle dot', () => {
    const { root } = draw(WITH_SESSION);

    expect(said(root)).not.toMatch(/[—–·]/);
    for (const label of allSaid(root, 'th, h2, dt, .sub, .state')) {
      expect(label).not.toMatch(/\b[A-Z]{2,}\b/);
    }
  });
});
