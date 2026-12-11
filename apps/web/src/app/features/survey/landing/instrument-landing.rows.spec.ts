import { formatDate, formatDateTime, formatTime } from '../../../shared/ui';
import { formAddress } from '../addresses';
import { reviewSessionAddress } from '../review-session/review-session.api';
import {
  AT_10_42,
  AT_10_47,
  LISE,
  NURUL,
  RAJESH,
  REPORTS_TO_RATER,
  SESSION,
  TAN,
  aMember,
  firstAnswered,
  submitted,
} from '../review-session/testing/review-session.fixture';
import {
  AS_PEER,
  AS_SELF,
  AT_14_30,
  BEN,
  SUBMITTED,
  aLandingPage,
  aReviewSession,
  anEntry,
  assignmentId,
} from '../testing/assignments.fixture';
import { dialGroupsOf, sentRows, toDoRows } from './instrument-landing.rows';

/** A form of no questions at all: its progress is empty on every count. */
const NO_QUESTIONS = {
  answered: 0,
  required: 0,
  answeredCount: 0,
  questionCount: 0,
  sections: [],
};

/** Six of fourteen questions answered, two of the four required. */
const SIX_OF_FOURTEEN = {
  answered: 2,
  required: 4,
  answeredCount: 6,
  questionCount: 14,
  sections: [],
};

/** "sent 2 Dec 2026 at 14:30": the date and the time in product time, with the spaces the formatter keeps. */
function sentAt(at: string): string {
  return `sent ${formatDate(at)} at ${formatTime(at)}`;
}

/** Three peers in one session: three answers in for Tansy, nothing for Rajesh, Nurul submitted. */
const THREE_PEERS = aReviewSession({
  lastSavedAt: AT_10_42,
  members: [
    aMember(TAN, 1, 'Tansy Wynn Lowe', { answers: firstAnswered(3) }),
    aMember(RAJESH, 2, 'Rajesh Keswick'),
    submitted(NURUL, 3, 'Nurul Hartley'),
  ],
});

describe('toDoRows: the rows of the To do table', () => {
  it('names the cycle of each form only where it is asked to, the list holding more than one', () => {
    const entries = [anEntry(), THREE_PEERS];
    const named = toDoRows(entries, true);

    expect(
      toDoRows(entries).every((row) => row.lead?.cycle === undefined),
    ).toBe(true);
    expect(named[0].lead?.cycle).toBe(anEntry().assignment.cycle.name);
    // A review session says it once, on the row that carries its shared cells.
    expect(named.filter((row) => row.lead?.cycle).length).toBe(2);
    expect(named.at(-1)?.lead).toBeNull();
  });

  it('draws a form of its own as one row that carries its own lead cells, with the action named for the person', () => {
    const [row] = toDoRows(aLandingPage([anEntry()]).items);

    expect(row).toEqual({
      key: BEN,
      name: 'Ben Thorne',
      who: null,
      n: 7,
      on: 0,
      tone: 'manager',
      state: 'Not started',
      stateTone: 'off',
      overdue: false,
      lead: {
        span: 1,
        relationship: 'Reports to you',
        shown: 'Shown with your name',
        saved: '',
        action: {
          visible: 'Start',
          hidden: ' feedback for Ben Thorne',
          address: formAddress(BEN),
          started: false,
        },
      },
    });
  });

  it('names nobody in the action of the self-assessment, and says Continue once it is started', () => {
    const [row] = toDoRows([anEntry({ ...AS_SELF, status: 'IN_PROGRESS' })]);

    expect(row.tone).toBe('self');
    expect(row.lead?.relationship).toBe('Self-assessment');
    expect(row.lead?.action).toEqual({
      visible: 'Continue',
      hidden: ' self-assessment',
      address: formAddress(BEN),
      started: true,
    });
  });

  it('says how far a started form has got as a count of every question, required or not', () => {
    const [row] = toDoRows([
      anEntry({ status: 'IN_PROGRESS', progress: SIX_OF_FOURTEEN }),
    ]);

    expect(row).toMatchObject({
      n: 14,
      on: 6,
      state: '6 of 14',
      stateTone: 'mute',
    });
  });

  it('says of a form with no questions that no answer is required, muted, with no ticks to draw', () => {
    const [row] = toDoRows([anEntry({ progress: NO_QUESTIONS })]);

    expect(row).toMatchObject({
      n: 0,
      on: 0,
      state: 'No answer is required.',
      stateTone: 'mute',
    });
  });

  it('carries the overdue flag of the form, and of the session for each of its rows', () => {
    const rows = toDoRows([
      anEntry({ isOverdue: true }),
      anEntry({ id: assignmentId(2) }),
      aReviewSession({
        isOverdue: true,
        members: [
          aMember(TAN, 1, 'Tansy Wynn Lowe'),
          aMember(RAJESH, 2, 'Rajesh Keswick'),
        ],
      }),
    ]);

    expect(rows.map((row) => row.overdue)).toEqual([true, false, true, true]);
  });

  it('spans a review session over its members: the lead cells on the first row only, each row in its reviewee colour and state', () => {
    const rows = toDoRows([THREE_PEERS]);

    expect(rows.map((row) => row.key)).toEqual([TAN, RAJESH, NURUL]);
    expect(rows.map((row) => row.name)).toEqual([
      'Tansy Wynn Lowe',
      'Rajesh Keswick',
      'Nurul Hartley',
    ]);
    expect(rows.map((row) => row.who)).toEqual([1, 2, 3]);
    expect(rows.map((row) => row.tone)).toEqual(['peer', 'peer', 'peer']);
    expect(rows.map((row) => row.lead)).toEqual([
      {
        span: 3,
        relationship: 'Your peer, one review session',
        shown: 'Combined with other peers’ answers',
        saved: formatDateTime(AT_10_42),
        action: {
          visible: 'Continue',
          hidden:
            ' feedback for Tansy Wynn Lowe, Rajesh Keswick and Nurul Hartley',
          address: reviewSessionAddress(SESSION),
          started: true,
        },
      },
      null,
      null,
    ]);
    expect(
      rows.map(({ n, on, state, stateTone }) => ({ n, on, state, stateTone })),
    ).toEqual([
      { n: 15, on: 3, state: '3 of 15', stateTone: 'mute' },
      { n: 15, on: 0, state: 'Not started', stateTone: 'off' },
      { n: 15, on: 15, state: 'Submitted', stateTone: 'done' },
    ]);
  });

  it('names each relationship of a mixed session once, says nothing of how answers are shown where the members differ, and offers Start while nothing is saved', () => {
    const [first] = toDoRows([
      aReviewSession({
        state: 'NOT_STARTED',
        members: [
          aMember(TAN, 1, 'Tansy Wynn Lowe'),
          aMember(RAJESH, 2, 'Rajesh Keswick'),
          aMember(LISE, 3, 'Lise Jo Hurst', REPORTS_TO_RATER),
        ],
      }),
    ]);

    expect(first.lead).toMatchObject({
      relationship: 'Your peer, Reports to you, one review session',
      shown: '',
      saved: '',
      action: { visible: 'Start', started: false },
    });
  });

  it('keeps the entries in the order given', () => {
    const rows = toDoRows([
      anEntry({ ...AS_PEER, id: assignmentId(4) }),
      THREE_PEERS,
      anEntry(),
    ]);

    expect(rows.map((row) => row.key)).toEqual([
      assignmentId(4),
      TAN,
      RAJESH,
      NURUL,
      BEN,
    ]);
  });
});

describe('sentRows: the rows of the Submitted list', () => {
  it('names the person of a submitted form, with the relationship and when it was sent, and the way to read it', () => {
    const [row] = sentRows([
      anEntry({
        ...SUBMITTED,
        ratee: { displayName: 'Devi Norwood', jobTitle: null, division: null },
      }),
    ]);

    expect(row).toEqual({
      key: BEN,
      names: [{ name: 'Devi Norwood', who: null }],
      title: 'Devi Norwood',
      note: `Reports to you, ${sentAt(AT_14_30)}`,
      action: {
        visible: 'Read what you sent',
        hidden: ' for Devi Norwood',
        address: formAddress(BEN),
        started: true,
      },
    });
  });

  it('names nobody in the action of the self-assessment', () => {
    const [row] = sentRows([anEntry({ ...AS_SELF, ...SUBMITTED })]);

    expect(row.note).toBe(`Self-assessment, ${sentAt(AT_14_30)}`);
    expect(row.action.hidden).toBe('');
  });

  it('names every member of a submitted session in words and in colour, with the latest submission as when it was sent', () => {
    const [row] = sentRows([
      aReviewSession({
        state: 'SUBMITTED',
        lastSubmittedAt: AT_10_47,
        members: [
          submitted(TAN, 1, 'Tansy Wynn Lowe'),
          submitted(RAJESH, 2, 'Rajesh Keswick'),
        ],
      }),
    ]);

    expect(row).toEqual({
      key: SESSION,
      names: [
        { name: 'Tansy Wynn Lowe', who: 1 },
        { name: 'Rajesh Keswick', who: 2 },
      ],
      title: 'Tansy Wynn Lowe and Rajesh Keswick',
      note: `Your peer, ${sentAt(AT_10_47)}`,
      action: {
        visible: 'Read what you sent',
        hidden: ' for Tansy Wynn Lowe and Rajesh Keswick',
        address: reviewSessionAddress(SESSION),
        started: true,
      },
    });
  });

  it('gives the relationship alone where there is no time of sending', () => {
    const [row] = sentRows([
      anEntry({ status: 'SUBMITTED', submittedAt: null }),
    ]);

    expect(row.note).toBe('Reports to you');
  });
});

describe('dialGroupsOf: the groups of the dial', () => {
  it('makes one group per form, a tick per question, the answered ones in', () => {
    const groups = dialGroupsOf([
      anEntry(),
      anEntry({
        id: assignmentId(2),
        status: 'IN_PROGRESS',
        progress: SIX_OF_FOURTEEN,
      }),
      THREE_PEERS,
    ]);

    expect(groups).toEqual([
      { n: 7, done: 0, tone: 'manager' },
      { n: 14, done: 6, tone: 'manager' },
      { n: 15, done: 3, tone: 'peer' },
      { n: 15, done: 0, tone: 'peer' },
      { n: 15, done: 15, tone: 'peer' },
    ]);
  });

  it('counts a submitted form as wholly done whatever its optional answers', () => {
    const [group] = dialGroupsOf([
      anEntry({ ...AS_PEER, ...SUBMITTED, progress: SIX_OF_FOURTEEN }),
    ]);

    expect(group).toEqual({ n: 14, done: 14, tone: 'peer' });
  });

  it('gives a form of no questions a group of no ticks', () => {
    expect(dialGroupsOf([anEntry({ progress: NO_QUESTIONS })])).toEqual([
      { n: 0, done: 0, tone: 'manager' },
    ]);
  });
});
