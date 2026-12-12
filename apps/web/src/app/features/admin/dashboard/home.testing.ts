import type {
  ActiveCycleHome,
  AdminHome,
  AdminHomeView,
  ClosedCycleHome,
  CompletionFigures,
  CycleId,
  CycleRaterCompletionSummary,
  DateOnly,
  DirectoryPersonRef,
  DraftCycleHome,
  IsoDateTime,
  OrgUnitId,
  OrgUnitRef,
  RaterGroupCompletion,
  RaterGroupType,
  UserId,
  OrgLevelId
} from '@orbit360/contract';

// What the specs of the dashboard share, and what its browser captures are answered
// with: the reference cycle of the administration feature (section 4), as the contract sends
// it. Test sources only. It imports types alone, so a script can load it as it stands.

export const YEAR_END = '0a000000-0000-4000-8000-000000000001' as CycleId;
export const MID_YEAR = '0a000000-0000-4000-8000-000000000002' as CycleId;
export const NEXT_YEAR = '0a000000-0000-4000-8000-000000000003' as CycleId;

const userId = (n: number): UserId =>
  `0b000000-0000-4000-8000-${String(n).padStart(12, '0')}` as UserId;

const orgUnitId = (n: number): OrgUnitId =>
  `0d000000-0000-4000-8000-${String(n).padStart(12, '0')}` as OrgUnitId;

/** A Division of the organisation list. */
function division(n: number, name: string, code: string): OrgUnitRef {
  return {
    id: orgUnitId(n),
    name,
    code,
    isActive: true,
    levelId: '0f000000-0000-4000-8000-000000000001' as OrgLevelId,
  };
}

export const DELIVERY = division(1, 'DELIVERY', 'DELIVERY');
export const HRD = division(2, 'Human Resources', 'HRD');
export const FINANCE = division(3, 'Finance', 'FIN');
export const ENGINEERING = division(4, 'Engineering', 'ENG');

function person(
  n: number,
  displayName: string,
  unit: OrgUnitRef | null,
  isActive = true,
): DirectoryPersonRef {
  return {
    id: userId(n),
    displayName,
    username: displayName.toLowerCase().replace(/[^a-z]+/g, '.'),
    unit,
    isActive,
  };
}

function figures(
  submittedCount: number,
  inProgressCount: number,
  notStartedCount: number,
  percentComplete: number | null,
): CompletionFigures {
  return {
    totalCount: submittedCount + inProgressCount + notStartedCount,
    submittedCount,
    inProgressCount,
    notStartedCount,
    outstandingCount: inProgressCount + notStartedCount,
    percentComplete,
  };
}

function group(
  raterGroupType: RaterGroupType,
  ...counts: [number, number, number, number]
): RaterGroupCompletion {
  return { raterGroupType, ...figures(...counts) };
}

function notStarted(
  n: number,
  displayName: string,
  division: OrgUnitRef,
  manager: string | null,
  assignmentCount: number,
): CycleRaterCompletionSummary {
  const rater = person(n, displayName, division);
  return {
    rater,
    email: `${rater.username}@example.org`,
    manager: manager === null ? null : person(100 + n, manager, division),
    assignmentCount,
    submittedCount: 0,
    inProgressCount: 0,
    notStartedCount: assignmentCount,
    outstandingCount: assignmentCount,
    progress: 'NOT_STARTED',
    cannotRespond: false,
  };
}

const THE_SIX: readonly CycleRaterCompletionSummary[] = [
  notStarted(1, 'Victor Marlow', DELIVERY, 'Dr Lev Hale Sorrel', 6),
  notStarted(2, 'Gil Kade Xavier', HRD, 'Dr Oda Bea Linden', 5),
  notStarted(3, 'Dana Kestrel', HRD, 'Dr Oda Bea Linden', 5),
  notStarted(4, 'Sable Amity Rowan', FINANCE, 'Tam Bram Keel', 4),
  notStarted(5, 'Ada Yarrow', ENGINEERING, 'Dr Farah Inglis', 4),
  notStarted(6, 'Cleo Mae Finch', DELIVERY, 'Marcus Tobias Jude Wren', 3),
];

/** As many addresses as people who owe feedback, each once. */
export function addresses(count: number): readonly string[] {
  return Array.from({ length: count }, (_, i) => `person.${i + 1}@example.org`);
}

/** The example cycle: day 18 of 26, 604 of 956 responses in. */
export function anActiveView(
  extra: Partial<ActiveCycleHome> = {},
): ActiveCycleHome {
  return {
    status: 'ACTIVE',
    cycle: {
      id: YEAR_END,
      name: 'Year-end 360 review 2026',
      startDate: '2026-11-09' as DateOnly,
      endDate: '2026-12-04' as DateOnly,
    },
    lengthDays: 26,
    dayOfCycle: 18,
    daysLeft: 8,
    timeGonePercent: 69,
    pace: 'A_LITTLE_BEHIND',
    completion: figures(604, 125, 227, 63),
    byRaterGroup: [
      group('SELF', 97, 9, 18, 78),
      group('MANAGER', 88, 12, 24, 71),
      group('PEER', 301, 71, 124, 61),
      group('DIRECT_REPORT', 118, 33, 61, 56),
    ],
    raterCount: 412,
    rateeCount: 124,
    ratersFinishedCount: 258,
    ratersPartDoneCount: 96,
    ratersNotStartedCount: 58,
    owingCount: 154,
    owingEmailAddresses: addresses(154),
    owingNotStartedCount: 58,
    notStarted: THE_SIX,
    deactivatedOutstandingCount: 0,
    reportsAtRisk: { total: 0, minimum: 3, items: [] },
    ...extra,
  };
}

/** The same cycle with every response in. */
export function everythingIn(): ActiveCycleHome {
  return anActiveView({
    completion: figures(956, 0, 0, 100),
    byRaterGroup: [
      group('SELF', 124, 0, 0, 100),
      group('MANAGER', 124, 0, 0, 100),
      group('PEER', 496, 0, 0, 100),
      group('DIRECT_REPORT', 212, 0, 0, 100),
    ],
    pace: 'KEEPING_PACE',
    ratersFinishedCount: 412,
    ratersPartDoneCount: 0,
    ratersNotStartedCount: 0,
    owingCount: 0,
    owingEmailAddresses: [],
    owingNotStartedCount: 0,
    notStarted: [],
  });
}

export function aDraftView(): DraftCycleHome {
  return {
    status: 'DRAFT',
    cycle: {
      id: NEXT_YEAR,
      name: 'Year-end 360 review 2026',
      startDate: '2026-11-09' as DateOnly,
      endDate: '2026-12-04' as DateOnly,
    },
  };
}

export function aClosedView(
  extra: Partial<ClosedCycleHome> = {},
): ClosedCycleHome {
  return {
    status: 'CLOSED',
    cycle: {
      id: MID_YEAR,
      name: 'Mid-year 360 review 2026',
      startDate: '2026-06-01' as DateOnly,
      endDate: '2026-06-26' as DateOnly,
    },
    // 20:30 on 26 Jun 2026 in product time, which is still 26 Jun in UTC.
    closedAt: '2026-06-26T12:30:00.000Z' as IsoDateTime,
    totalCount: 956,
    submittedCount: 801,
    resultsReleased: false,
    ...extra,
  };
}

/** The answer of the route for a view; with none, an environment that has never had a cycle. */
export function aHome(
  view: AdminHomeView | null = anActiveView(),
  extra: Partial<AdminHome> = {},
): AdminHome {
  return {
    readAt: '2026-11-26T02:15:00.000Z' as IsoDateTime,
    today: '2026-11-26' as DateOnly,
    cycleCounts: {
      draftCount: view?.status === 'DRAFT' ? 1 : 0,
      activeCount: view?.status === 'ACTIVE' ? 1 : 0,
      closedCount: view?.status === 'CLOSED' ? 1 : 0,
      archivedCount: 0,
    },
    cycleChoices: view
      ? [{ id: view.cycle.id, name: view.cycle.name, status: view.status }]
      : [],
    surveyVersionOnOffer: false,
    archivedCycleNamed: null,
    view,
    ...extra,
  };
}
