import type {
  AssignmentId,
  CycleAssignmentSummary,
  CycleCompletionSummary,
  CycleDetail,
  CycleId,
  CycleRateeSummary,
  CycleReadiness,
  CycleSummary,
  DateOnly,
  DirectoryPersonRef,
  IsoDateTime,
  OrgUnitId,
  OrgUnitRef,
  Page,
  RaterGroupType,
  SurveyVersionId,
  UserId,
  OrgLevelId
} from '@orbit360/contract';

// Values typed by the contract, built from the people of the
// What the specs of the cycle screens are answered with, and what the
// browser checks under tmp/verify-cycle answer the API's calls with. Test sources only.
// The file imports nothing at run time, so that a plain script can read it.

export const CYCLE = '10000000-0000-4000-8000-000000000001' as CycleId;
export const OTHER_CYCLE = '10000000-0000-4000-8000-000000000002' as CycleId;
export const VERSION =
  '20000000-0000-4000-8000-000000000001' as SurveyVersionId;

const date = (value: string) => value as DateOnly;
const moment = (value: string) => value as IsoDateTime;

/** The level every entry of these fixtures belongs to: the one written beside a name. */
export const LEVEL = '0f000000-0000-4000-8000-000000000001' as OrgLevelId;

/** Divisions of the organisation list: one whose name is its code, two that differ. */
export const DELIVERY: OrgUnitRef = {
  id: '40000000-0000-4000-8000-000000000001' as OrgUnitId,
  name: 'DELIVERY',
  code: 'DELIVERY',
  isActive: true,
  levelId: LEVEL,
};
export const HRD: OrgUnitRef = {
  id: '40000000-0000-4000-8000-000000000002' as OrgUnitId,
  name: 'Human Resources',
  code: 'HRD',
  isActive: true,
  levelId: LEVEL,
};
export const FINANCE: OrgUnitRef = {
  id: '40000000-0000-4000-8000-000000000003' as OrgUnitId,
  name: 'Finance',
  code: 'FIN',
  isActive: true,
  levelId: LEVEL,
};
/** A retired Division: kept on the people who hold it, offered for no new choice. */
export const PLANNING: OrgUnitRef = {
  id: '40000000-0000-4000-8000-000000000004' as OrgUnitId,
  name: 'Planning',
  code: 'PLN',
  isActive: false,
  levelId: LEVEL,
};

let people = 0;

/** A person as an administrator is sent them. */
export function aPerson(
  displayName: string,
  unit: OrgUnitRef | null = DELIVERY,
  isActive = true,
): DirectoryPersonRef {
  people += 1;
  return {
    id: `30000000-0000-4000-8000-${String(people).padStart(12, '0')}` as UserId,
    displayName,
    username: displayName.toLowerCase().replace(/[^a-z]+/g, '.'),
    unit,
    isActive,
  };
}

export const FARAH = aPerson('Farah Inglis', HRD);
export const AISHA = aPerson('Aisha Redfern');
export const BEN = aPerson('Ben Thorne');
export const CHET = aPerson('Chet Wilder');
export const IMRAN = aPerson('Imran Hartwell', FINANCE);
export const KUMAR = aPerson('Kumar Penhale', FINANCE, false);
export const PRIYA = aPerson('Priya Norwood', HRD);

const ANONYMOUS: readonly RaterGroupType[] = ['PEER', 'DIRECT_REPORT'];

/** A draft cycle with all four rater groups and a minimum of 3, unless told otherwise. */
export function aCycle(changes: Partial<CycleDetail> = {}): CycleDetail {
  return {
    id: CYCLE,
    name: '2026 year-end review',
    description: null,
    surveyVersion: { id: VERSION, title: 'Team 360', versionNumber: 2 },
    status: 'DRAFT',
    startDate: date('2026-12-01'),
    endDate: date('2026-12-18'),
    isPastEndDate: false,
    raterGroups: (['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'] as const).map(
      (raterGroupType) => ({
        raterGroupType,
        isAnonymous: ANONYMOUS.includes(raterGroupType),
        minimum: ANONYMOUS.includes(raterGroupType) ? 3 : null,
        assignmentCount: 0,
      }),
    ),
    minimum: 3,
    rateeCount: 0,
    rateesWithoutAssignmentsCount: 0,
    assignmentCount: 0,
    submittedAssignmentCount: 0,
    createdBy: { id: PRIYA.id, displayName: PRIYA.displayName },
    createdAt: moment('2026-11-20T01:30:00.000Z'),
    activatedBy: null,
    activatedAt: null,
    closedBy: null,
    closedAt: null,
    archivedBy: null,
    archivedAt: null,
    resultsStatus: null,
    resultsComputedAt: null,
    resultsReleased: false,
    resultsReleaseChangedBy: null,
    resultsReleaseChangedAt: null,
    ...changes,
  };
}

const BY_PRIYA = { id: PRIYA.id, displayName: PRIYA.displayName };

export function anActiveCycle(changes: Partial<CycleDetail> = {}): CycleDetail {
  return aCycle({
    status: 'ACTIVE',
    rateeCount: 12,
    assignmentCount: 124,
    submittedAssignmentCount: 88,
    activatedBy: BY_PRIYA,
    activatedAt: moment('2026-12-01T01:30:00.000Z'),
    ...changes,
  });
}

export function aClosedCycle(changes: Partial<CycleDetail> = {}): CycleDetail {
  return anActiveCycle({
    status: 'CLOSED',
    closedBy: BY_PRIYA,
    closedAt: moment('2026-12-22T06:05:00.000Z'),
    resultsStatus: 'COMPUTED',
    resultsComputedAt: moment('2026-12-22T06:07:00.000Z'),
    ...changes,
  });
}

/** The row of the list that a cycle gives. */
export function aSummary(changes: Partial<CycleSummary> = {}): CycleSummary {
  const cycle = aCycle();
  return {
    id: cycle.id,
    name: cycle.name,
    surveyVersion: cycle.surveyVersion,
    status: cycle.status,
    startDate: cycle.startDate,
    endDate: cycle.endDate,
    isPastEndDate: false,
    assignmentCount: 0,
    submittedAssignmentCount: 0,
    resultsStatus: null,
    resultsComputedAt: null,
    resultsReleased: false,
    createdAt: cycle.createdAt,
    ...changes,
  };
}

export function aPage<T>(
  items: readonly T[],
  total = items.length,
  page = 1,
): Page<T> {
  return { items, total, page, pageSize: 20 };
}

let assignments = 0;

export function anAssignment(
  rater: DirectoryPersonRef,
  ratee: DirectoryPersonRef,
  raterGroupType: RaterGroupType,
  changes: Partial<CycleAssignmentSummary> = {},
): CycleAssignmentSummary {
  assignments += 1;
  return {
    id: `40000000-0000-4000-8000-${String(assignments).padStart(12, '0')}` as AssignmentId,
    rater,
    ratee,
    raterGroupType,
    status: 'PENDING',
    reviewSessionId: null,
    ...changes,
  };
}

/** A reviewee's row: how many reviewers each rater group holds, in the fixed order. */
export function aRatee(
  ratee: DirectoryPersonRef,
  manager: DirectoryPersonRef | null,
  counts: readonly [number, number, number, number],
  minimum = 3,
): CycleRateeSummary {
  const groups = ['SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT'] as const;
  return {
    ratee,
    manager: manager && { id: manager.id, displayName: manager.displayName },
    assignmentCount: counts.reduce((sum, count) => sum + count, 0),
    groups: groups.map((raterGroupType, index) => ({
      raterGroupType,
      assignedCount: counts[index],
      cannotReachMinimum:
        ANONYMOUS.includes(raterGroupType) &&
        counts[index] > 0 &&
        counts[index] < minimum,
    })),
  };
}

/** A readiness check in which nothing stands in the way, unless told otherwise. */
export function aReadiness(
  changes: Partial<CycleReadiness> = {},
): CycleReadiness {
  return {
    canActivate: true,
    blockers: {
      hasNoAssignments: false,
      endDateHasPassed: false,
      invalidAssignments: [],
    },
    smallGroups: [],
    warnings: {
      rateesWithoutAssignments: [],
      isBeforeStartDate: false,
      isSurveyArchived: false,
      isSurveyVersionWithdrawn: false,
    },
    raterCount: 7,
    rateeCount: 2,
    assignmentCount: 13,
    ...changes,
  };
}

const figures = (
  totalCount: number,
  submittedCount: number,
  inProgressCount: number,
  percentComplete: number | null,
) => ({
  totalCount,
  submittedCount,
  inProgressCount,
  notStartedCount: totalCount - submittedCount - inProgressCount,
  outstandingCount: totalCount - submittedCount,
  percentComplete,
});

/** 124 assignments, of which 88 are submitted, 20 in progress and 16 not started. */
export function aCompletion(
  changes: Partial<CycleCompletionSummary> = {},
): CycleCompletionSummary {
  return {
    overall: figures(124, 88, 20, 71),
    groups: [
      { raterGroupType: 'SELF', ...figures(12, 10, 1, 83) },
      { raterGroupType: 'MANAGER', ...figures(12, 9, 2, 75) },
      { raterGroupType: 'PEER', ...figures(60, 41, 11, 68) },
      { raterGroupType: 'DIRECT_REPORT', ...figures(40, 28, 6, 70) },
    ],
    rateesBelowMinimumCount: 2,
    isFinal: false,
    ...changes,
  };
}
