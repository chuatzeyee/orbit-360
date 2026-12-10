import type {
  DateOnly,
  LandingEntry,
  ReviewSessionEntry,
} from '@orbit360/contract';
import { StoredValueFault } from '../../../common/contract/enum-guard';
import { toAssignmentSummary } from '../assignment/assignment.mapper';
import {
  groupIntoEntries,
  type LandedAssignment,
} from '../landing/landing-entries';
import { inLandingOrder } from '../landing/landing-order';
import { assignmentRecord } from '../testing/records';
import {
  splitForLanding,
  toReviewSessionEntry,
} from './review-session.landing';
import {
  MEMBERS,
  SESSION_ID,
  fourMembers,
  memberRecord,
} from './testing/review-session-records';

const TODAY = '2026-11-26' as DateOnly;
const OTHER_SESSION = 'ab000000-0000-4000-8000-000000000002';

type Stored = Parameters<typeof toAssignmentSummary>[0];

/** An assignment as the landing service hands it over. */
const landed = (
  record: Stored,
  given: {
    reviewSessionId?: string | null;
    sessionPosition?: number | null;
    answered?: number;
    lastSavedAt?: string;
  } = {},
): LandedAssignment => ({
  summary: toAssignmentSummary(record, {
    surveyTitle: 'Team 360',
    progress: {
      answered: given.answered ?? 0,
      required: 12,
      answeredCount: given.answered ?? 0,
      questionCount: 14,
      sections: [],
    },
    today: TODAY,
  }),
  reviewSessionId: given.reviewSessionId ?? null,
  sessionPosition: given.sessionPosition ?? null,
  lastSavedAt: given.lastSavedAt ? new Date(given.lastSavedAt) : null,
});

const member = (
  record: ReturnType<typeof memberRecord>,
  given: Parameters<typeof landed>[1] = {},
) =>
  landed(record, {
    reviewSessionId: SESSION_ID,
    sessionPosition: record.sessionPosition,
    ...given,
  });

const self = landed(
  assignmentRecord({
    id: 'f0000000-0000-4000-8000-000000000020',
    raterGroupType: 'SELF',
    ratee: { displayName: 'Kolby Jay Webb' },
  }),
);
const alone = landed(
  assignmentRecord({
    id: 'f0000000-0000-4000-8000-000000000021',
    ratee: { displayName: 'Orla May Linton' },
  }),
);

const idsOf = (entries: readonly LandingEntry[]) =>
  entries.map((entry) =>
    entry.kind === 'ASSIGNMENT' ? entry.assignment.id : entry.reviewSession.id,
  );
const sessionsOf = (entries: readonly LandingEntry[]) =>
  entries.filter(
    (entry): entry is ReviewSessionEntry => entry.kind === 'REVIEW_SESSION',
  );

describe('the caller’s assignments divided for the landing page', () => {
  it('a self-assessment, a review session of four and one individual assignment are three entries, and no member is an entry of its own', () => {
    const four = fourMembers().map((record) => member(record));

    const entries = groupIntoEntries([self, ...four, alone]);

    expect(idsOf(entries).sort()).toEqual(
      [self.summary.id, alone.summary.id, SESSION_ID].sort(),
    );
    const [session] = sessionsOf(entries);
    expect(
      session.reviewSession.members.map((one) => one.assignmentId),
    ).toEqual([MEMBERS.lise, MEMBERS.nurul, MEMBERS.rajesh, MEMBERS.tan]);
  });

  it('every assignment is offered exactly once', () => {
    const four = fourMembers().map((record) => member(record));

    const { individual, reviewSessions } = splitForLanding([
      four[2],
      self,
      four[0],
      alone,
      four[3],
      four[1],
    ]);

    expect(individual).toEqual([self, alone]);
    expect([...reviewSessions.keys()]).toEqual([SESSION_ID]);
    expect(reviewSessions.get(SESSION_ID)).toHaveLength(4);
  });

  it('six assignments in two review sessions of three are two entries, told apart by their ratees', () => {
    const names = ['Adams', 'Bala', 'Chet', 'Devi', 'Eng', 'Foo'];
    const six = names.map((displayName, at) =>
      landed(
        assignmentRecord({
          id: `f0000000-0000-4000-8000-00000000003${at}`,
          ratee: { displayName },
        }),
        {
          reviewSessionId: at < 3 ? SESSION_ID : OTHER_SESSION,
          sessionPosition: (at % 3) + 1,
        },
      ),
    );

    const entries = groupIntoEntries(six);

    expect(idsOf(entries)).toEqual([SESSION_ID, OTHER_SESSION]);
    expect(
      sessionsOf(entries).map(({ reviewSession }) =>
        reviewSession.members.map((one) => one.ratee.displayName),
      ),
    ).toEqual([
      ['Adams', 'Bala', 'Chet'],
      ['Devi', 'Eng', 'Foo'],
    ]);
  });

  it('a self-assessment and one other assignment are two entries of their own, and there is no entry for a review session', () => {
    const entries = groupIntoEntries([self, alone]);

    expect(entries).toEqual([
      { kind: 'ASSIGNMENT', assignment: self.summary },
      { kind: 'ASSIGNMENT', assignment: alone.summary },
    ]);
  });

  it('nothing handed over gives no entry', () => {
    expect(groupIntoEntries([])).toEqual([]);
    expect(splitForLanding([])).toEqual({
      individual: [],
      reviewSessions: new Map(),
    });
  });
});

describe('one review session as an entry of the landing page', () => {
  it('gives each member its count and the review session the sum of them', () => {
    const [lise, nurul, rajesh, tan] = fourMembers();

    const { reviewSession } = toReviewSessionEntry(SESSION_ID, [
      member(tan, { answered: 6 }),
      member(lise, { answered: 12 }),
      member(rajesh, { answered: 3 }),
      member(nurul),
    ]);

    expect(
      reviewSession.members.map(({ progress }) => progress.answered),
    ).toEqual([12, 0, 3, 6]);
    expect(reviewSession.progress).toEqual({
      answered: 21,
      required: 48,
      answeredCount: 21,
      questionCount: 56,
    });
    expect(reviewSession).toMatchObject({
      id: SESSION_ID,
      surveyTitle: 'Team 360',
      cycle: { name: 'Year-end 360 review 2026', dueDate: '2026-12-04' },
    });
  });

  it('lists each ratee with the relationship and how the answers are shown', () => {
    const { reviewSession } = toReviewSessionEntry(
      SESSION_ID,
      fourMembers().map((record) => member(record)),
    );

    expect(
      reviewSession.members.map((one) => [
        one.ratee.displayName,
        one.raterGroupType,
        one.anonymity.isAnonymous,
        one.anonymity.minimum,
      ]),
    ).toEqual([
      ['Lise Jo Hurst', 'MANAGER', false, null],
      ['Nurul Hartley', 'PEER', true, 3],
      ['Rajesh Keswick', 'PEER', true, 3],
      ['Tansy Wynn Lowe', 'PEER', true, 3],
    ]);
  });

  it('carries the state and the time of the last submission; and when answers were last saved', () => {
    const [lise, nurul] = fourMembers({
      lise: {
        status: 'SUBMITTED',
        submittedAt: new Date('2026-11-25T08:00:00.000Z'),
      },
      nurul: { status: 'IN_PROGRESS' },
    });

    const { kind, reviewSession } = toReviewSessionEntry(SESSION_ID, [
      member(lise, { lastSavedAt: '2026-11-25T07:59:00.000Z' }),
      member(nurul, { lastSavedAt: '2026-11-26T02:42:00.000Z' }),
    ]);

    expect(kind).toBe('REVIEW_SESSION');
    expect(reviewSession).toMatchObject({
      state: 'PARTLY_SUBMITTED',
      lastSubmittedAt: '2026-11-25T08:00:00.000Z',
      lastSavedAt: '2026-11-26T02:42:00.000Z',
    });
  });

  it('stands in answering’s order under the display name of its ratee in position 1', () => {
    const before = landed(
      assignmentRecord({
        id: 'f0000000-0000-4000-8000-000000000022',
        ratee: { displayName: 'Abel Rudge' },
      }),
    );
    const four = fourMembers().map((record) => member(record));

    // The self-assessment; then Abel, Lise (the review session), Orla.
    expect(
      idsOf(inLandingOrder(groupIntoEntries([alone, ...four, before, self]))),
    ).toEqual([
      self.summary.id,
      before.summary.id,
      SESSION_ID,
      alone.summary.id,
    ]);
  });

  it('a member without a stored position is a fault that names the column', () => {
    const [lise, nurul] = fourMembers();

    expect(() =>
      toReviewSessionEntry(SESSION_ID, [
        member(lise),
        member(nurul, { sessionPosition: null }),
      ]),
    ).toThrow(new StoredValueFault('assignments.session_position'));
  });
});
