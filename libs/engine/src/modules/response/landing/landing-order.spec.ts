import type {
  AssignmentEntry,
  AssignmentId,
  AssignmentSummary,
  CycleId,
  DateOnly,
  IsoDateTime,
  LandingEntry,
  RaterGroupType,
  ReviewSessionEntry,
  ReviewSessionId,
  ReviewSessionState,
} from '@orbit360/contract';
import { inLandingOrder } from './landing-order';

let made = 0;
const nextId = <T extends string>(): T =>
  `f1000000-0000-4000-8000-${String((made += 1)).padStart(12, '0')}` as T;

const NO_PROGRESS = {
  answered: 0,
  required: 2,
  answeredCount: 0,
  questionCount: 3,
  sections: [],
};

interface Given {
  readonly name: string;
  readonly group?: RaterGroupType;
  readonly due?: string;
  readonly cycle?: string;
  readonly submittedAt?: string;
  readonly id?: string;
}

function summary(given: Given): AssignmentSummary {
  return {
    id: (given.id ?? nextId()) as AssignmentId,
    cycle: {
      id: 'e1000000-0000-4000-8000-000000000001' as CycleId,
      name: given.cycle ?? 'Year-end 360 review 2026',
      dueDate: (given.due ?? '2026-12-04') as DateOnly,
      status: 'ACTIVE',
    },
    surveyTitle: 'Team 360',
    ratee: { displayName: given.name, jobTitle: null, division: null },
    raterGroupType: given.group ?? 'PEER',
    anonymity: { isAnonymous: true, minimum: 3 },
    status: given.submittedAt ? 'SUBMITTED' : 'PENDING',
    submittedAt: (given.submittedAt ?? null) as IsoDateTime | null,
    isOverdue: false,
    progress: NO_PROGRESS,
  };
}

const assignment = (given: Given): AssignmentEntry => ({
  kind: 'ASSIGNMENT',
  assignment: summary(given),
});

function reviewSession(
  state: ReviewSessionState,
  members: readonly string[],
  given: Omit<Given, 'name'> & { lastSubmittedAt?: string } = {},
): ReviewSessionEntry {
  const first = summary({ ...given, name: members[0] });
  return {
    kind: 'REVIEW_SESSION',
    reviewSession: {
      id: (given.id ?? nextId()) as ReviewSessionId,
      cycle: first.cycle,
      surveyTitle: first.surveyTitle,
      state,
      isOverdue: false,
      progress: {
        answered: 0,
        required: 4,
        answeredCount: 0,
        questionCount: 6,
      },
      lastSubmittedAt: (given.lastSubmittedAt ?? null) as IsoDateTime | null,
      lastSavedAt: null,
      members: members.map((name, index) => ({
        assignmentId: nextId<AssignmentId>(),
        position: index + 1,
        ratee: { displayName: name, jobTitle: null, division: null },
        raterGroupType: 'MANAGER',
        anonymity: { isAnonymous: false, minimum: null },
        status: state === 'SUBMITTED' ? 'SUBMITTED' : 'PENDING',
        submittedAt: null,
        progress: NO_PROGRESS,
      })),
    },
  };
}

/** Who each entry is for, in the order given: the first-position ratee for a review session. */
const names = (entries: readonly LandingEntry[]): string[] =>
  entries.map((entry) =>
    entry.kind === 'ASSIGNMENT'
      ? entry.assignment.ratee.displayName
      : `session of ${entry.reviewSession.members[0].ratee.displayName}`,
  );

describe('the order of the landing page', () => {
  it('entries still to do come first, the one due soonest first, and the submitted ones after them, most recently submitted first', () => {
    const ordered = inLandingOrder([
      assignment({ name: 'Dev', submittedAt: '2026-11-20T03:00:00.000Z' }),
      assignment({ name: 'Farah', due: '2026-12-11' }),
      assignment({ name: 'Ben', submittedAt: '2026-11-24T03:00:00.000Z' }),
      assignment({ name: 'Imran', due: '2026-12-04' }),
      assignment({ name: 'Chen', due: '2026-11-30' }),
    ]);

    expect(names(ordered)).toEqual(['Chen', 'Imran', 'Farah', 'Ben', 'Dev']);
  });

  it('among entries due on one day: the cycle’s name, then the self-assessment, then the ratee’s display name, then the identifier', () => {
    const ordered = inLandingOrder([
      assignment({ name: 'Imran', cycle: 'Year-end 360 review 2026' }),
      assignment({ name: 'Zoe', cycle: 'Mid-year 360 review 2026' }),
      assignment({ name: 'Ben', id: 'f2000000-0000-4000-8000-000000000002' }),
      assignment({ name: 'Ben', id: 'f2000000-0000-4000-8000-000000000001' }),
      assignment({ name: 'Yusuf', group: 'SELF' }),
    ]);

    expect(names(ordered)).toEqual(['Zoe', 'Yusuf', 'Ben', 'Ben', 'Imran']);
    expect(
      ordered
        .filter(
          (entry): entry is AssignmentEntry =>
            entry.kind === 'ASSIGNMENT' &&
            entry.assignment.ratee.displayName === 'Ben',
        )
        .map((entry) => entry.assignment.id.slice(-1)),
    ).toEqual(['1', '2']);
  });

  it('two submitted at the same moment stand in the order of their identifiers', () => {
    const at = '2026-11-24T03:00:00.000Z';
    const ordered = inLandingOrder([
      assignment({
        name: 'Second',
        submittedAt: at,
        id: 'f3000000-0000-4000-8000-000000000002',
      }),
      assignment({
        name: 'First',
        submittedAt: at,
        id: 'f3000000-0000-4000-8000-000000000001',
      }),
    ]);

    expect(names(ordered)).toEqual(['First', 'Second']);
  });

  it('gives a new list and leaves the one it was given as it was', () => {
    const given = [
      assignment({ name: 'Imran', due: '2026-12-11' }),
      assignment({ name: 'Chen', due: '2026-11-30' }),
    ];

    const ordered = inLandingOrder(given);

    expect(names(given)).toEqual(['Imran', 'Chen']);
    expect(names(ordered)).toEqual(['Chen', 'Imran']);
  });
});

describe('review sessions have their place in the order', () => {
  it('a list holding both kinds comes out in the order of the rule, a review session standing under the ratee in its first position', () => {
    const ordered = inLandingOrder([
      assignment({ name: 'Farah' }),
      reviewSession('IN_PROGRESS', ['Dev', 'Aisha', 'Zoe']),
      assignment({ name: 'Aisha', group: 'SELF' }),
      assignment({ name: 'Chen' }),
      reviewSession('NOT_STARTED', ['Yusuf', 'Ben'], { due: '2026-11-30' }),
    ]);

    expect(names(ordered)).toEqual([
      'session of Yusuf',
      'Aisha',
      'Chen',
      'session of Dev',
      'Farah',
    ]);
  });

  it('a review session is still to do until every member is submitted, and then stands by the time of its last submission', () => {
    const ordered = inLandingOrder([
      reviewSession('SUBMITTED', ['Ben', 'Chen'], {
        lastSubmittedAt: '2026-11-22T03:00:00.000Z',
      }),
      assignment({ name: 'Imran', submittedAt: '2026-11-24T03:00:00.000Z' }),
      reviewSession('PARTLY_SUBMITTED', ['Zoe', 'Dev'], {
        lastSubmittedAt: '2026-11-25T03:00:00.000Z',
      }),
      assignment({ name: 'Farah', submittedAt: '2026-11-20T03:00:00.000Z' }),
    ]);

    expect(names(ordered)).toEqual([
      'session of Zoe',
      'Imran',
      'session of Ben',
      'Farah',
    ]);
  });
});
