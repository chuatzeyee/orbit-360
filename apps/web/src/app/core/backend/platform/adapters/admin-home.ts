import {
  ANONYMOUS_GROUP_TYPES,
  RATER_GROUP_TYPES,
  type ActiveCycleHome,
  type AnonymousGroupType,
  type AssignmentStatus,
  type CycleDetail,
  type CycleRaterCompletionSummary,
  type CycleStatus,
  type CycleSummary,
  type DateOnly,
  type DirectoryPersonRef,
  type HomeCycle,
  type ReportAtRiskSummary,
  type ReportGroupAtRisk,
} from '@orbit360/contract';
import { adminHomeCycleDays, cycleCompletionFigures } from '@orbit360/engine';
import { byName, byText } from '../../query';
import type { WireAssignment } from './cycles';

/**
 * The administrators' home, folded in the browser from what the database
 * lists: the same figures, by the same rules, as the in-browser backend of the test-only build folds from
 * its own records. Counts and names only; never an answer.
 */

/** How many cycles the page may choose between, and the lengths of its two short lists. */
const CYCLE_CHOICES_SHOWN = 20;
const NOT_STARTED_SHOWN = 6;
const AT_RISK_SHOWN = 4;

/** A person as the people list has them: what a reviewer's row needs beyond their name. */
export interface WirePerson {
  readonly id: string;
  readonly email: string;
  readonly isActive: boolean;
  readonly manager: DirectoryPersonRef | null;
}

const countsOf = (statuses: readonly AssignmentStatus[]) =>
  cycleCompletionFigures.countsByStatus({
    PENDING: statuses.filter((status) => status === 'PENDING').length,
    IN_PROGRESS: statuses.filter((status) => status === 'IN_PROGRESS').length,
    SUBMITTED: statuses.filter((status) => status === 'SUBMITTED').length,
  });

/** The cycles the page offers: those in progress first, the one ending soonest leading; then drafts; then closed ones. */
export function cyclesForHome(
  cycles: readonly CycleSummary[],
): CycleSummary[] {
  const inState = (status: CycleStatus): CycleSummary[] =>
    cycles.filter((cycle) => cycle.status === status);
  return [
    ...inState('ACTIVE').sort(
      (a, b) =>
        byText(a.endDate, b.endDate) ||
        byText(a.startDate, b.startDate) ||
        byName(a.name, b.name) ||
        byText(a.id, b.id),
    ),
    ...inState('DRAFT').sort(
      (a, b) => byText(b.createdAt, a.createdAt) || byText(a.id, b.id),
    ),
    // A list row holds no moment of closing; its results are computed at the close.
    ...inState('CLOSED').sort(
      (a, b) =>
        byText(b.resultsComputedAt ?? '', a.resultsComputedAt ?? '') ||
        byText(a.id, b.id),
    ),
  ].slice(0, CYCLE_CHOICES_SHOWN);
}

export const homeCycleOf = (
  cycle: Pick<CycleSummary, 'id' | 'name' | 'startDate' | 'endDate'>,
): HomeCycle => ({
  id: cycle.id,
  name: cycle.name,
  startDate: cycle.startDate,
  endDate: cycle.endDate,
});

function ratersOf(
  assignments: readonly WireAssignment[],
  people: ReadonlyMap<string, WirePerson>,
): CycleRaterCompletionSummary[] {
  const raters = new Map(assignments.map(({ rater }) => [rater.id, rater]));
  return [...raters.values()]
    .map((rater) => {
      const person = people.get(rater.id);
      const counts = countsOf(
        assignments
          .filter((assignment) => assignment.rater.id === rater.id)
          .map(({ status }) => status),
      );
      const outstandingCount = counts.totalCount - counts.submittedCount;
      return {
        rater,
        email: person?.email ?? '',
        manager: person?.manager ?? null,
        assignmentCount: counts.totalCount,
        submittedCount: counts.submittedCount,
        inProgressCount: counts.inProgressCount,
        notStartedCount: counts.notStartedCount,
        outstandingCount,
        progress: cycleCompletionFigures.raterProgress(counts),
        cannotRespond: !rater.isActive && outstandingCount > 0,
      };
    })
    .sort(
      (a, b) =>
        byName(a.rater.displayName, b.rater.displayName) ||
        byText(a.rater.id, b.rater.id),
    );
}

function groupAtRisk(
  raterGroupType: AnonymousGroupType,
  counts: {
    readonly assigned: number;
    readonly submitted: number;
    readonly stillAble: number;
    readonly minimum: number;
  },
): ReportGroupAtRisk | null {
  const { assigned, submitted, stillAble, minimum } = counts;
  if (assigned === 0 || submitted >= minimum) {
    return null;
  }
  const reachableCount = submitted + stillAble;
  const tooFew = assigned < minimum ? 'TOO_FEW_ASKED' : 'TOO_FEW_ABLE';
  return {
    raterGroupType,
    risk: reachableCount >= minimum ? 'AT_RISK' : tooFew,
    assignedCount: assigned,
    submittedCount: submitted,
    reachableCount,
    minimum,
  };
}

function anonymousGroupsOf(
  cycle: Pick<CycleDetail, 'raterGroups'>,
): (readonly [AnonymousGroupType, number])[] {
  return ANONYMOUS_GROUP_TYPES.flatMap((raterGroupType) => {
    const minimum = cycle.raterGroups.find(
      (group) => group.raterGroupType === raterGroupType,
    )?.minimum;
    return minimum == null ? [] : [[raterGroupType, minimum] as const];
  });
}

function reportsAtRisk(
  cycle: Pick<CycleDetail, 'raterGroups'>,
  assignments: readonly WireAssignment[],
): ReportAtRiskSummary[] {
  const stillAble = (assignment: WireAssignment): boolean =>
    assignment.status !== 'SUBMITTED' && assignment.rater.isActive;
  const ratees = new Map(assignments.map(({ ratee }) => [ratee.id, ratee]));
  return [...ratees.values()]
    .flatMap((ratee) => {
      const groups = anonymousGroupsOf(cycle).flatMap(([group, minimum]) => {
        const about = assignments.filter(
          (assignment) =>
            assignment.ratee.id === ratee.id &&
            assignment.raterGroupType === group,
        );
        return (
          groupAtRisk(group, {
            assigned: about.length,
            submitted: about.filter(({ status }) => status === 'SUBMITTED')
              .length,
            stillAble: about.filter(stillAble).length,
            minimum,
          }) ?? []
        );
      });
      return groups.length === 0 ? [] : [{ ratee, groups }];
    })
    .sort(
      (a, b) =>
        b.groups.length - a.groups.length ||
        byName(a.ratee.displayName, b.ratee.displayName) ||
        byText(a.ratee.id, b.ratee.id),
    );
}

/** The view of a cycle in progress: how far it is, who still owes a review, and which reports are at risk. */
export function activeViewOf(
  cycle: CycleDetail,
  assignments: readonly WireAssignment[],
  people: ReadonlyMap<string, WirePerson>,
  today: DateOnly,
): ActiveCycleHome {
  const completion = cycleCompletionFigures.completionFigures(
    countsOf(assignments.map(({ status }) => status)),
  );
  const days = adminHomeCycleDays.cycleDays(
    cycle.startDate,
    cycle.endDate,
    today,
  );
  const raters = ratersOf(assignments, people);
  const inState = (progress: CycleRaterCompletionSummary['progress']) =>
    raters.filter((rater) => rater.progress === progress).length;
  const owing = raters.filter(
    ({ rater, outstandingCount }) => rater.isActive && outstandingCount > 0,
  );
  const owingNotStarted = owing.filter(
    ({ progress }) => progress === 'NOT_STARTED',
  );
  const atRisk = reportsAtRisk(cycle, assignments);
  return {
    status: 'ACTIVE',
    cycle: homeCycleOf(cycle),
    lengthDays: days.lengthDays,
    dayOfCycle: days.dayOfCycle,
    daysLeft: days.daysLeft,
    timeGonePercent: days.timeGonePercent,
    pace: adminHomeCycleDays.paceOf(completion.percentComplete, days),
    completion,
    byRaterGroup: RATER_GROUP_TYPES.filter((raterGroupType) =>
      cycle.raterGroups.some(
        (group) => group.raterGroupType === raterGroupType,
      ),
    ).map((raterGroupType) => ({
      raterGroupType,
      ...cycleCompletionFigures.completionFigures(
        countsOf(
          assignments
            .filter(
              (assignment) => assignment.raterGroupType === raterGroupType,
            )
            .map(({ status }) => status),
        ),
      ),
    })),
    raterCount: raters.length,
    rateeCount: new Set(assignments.map(({ ratee }) => ratee.id)).size,
    ratersFinishedCount: inState('FINISHED'),
    ratersPartDoneCount: inState('PART_DONE'),
    ratersNotStartedCount: inState('NOT_STARTED'),
    owingCount: owing.length,
    owingEmailAddresses: owing.map(({ email }) => email),
    owingNotStartedCount: owingNotStarted.length,
    notStarted: [...owingNotStarted]
      .sort((a, b) => b.assignmentCount - a.assignmentCount)
      .slice(0, NOT_STARTED_SHOWN),
    deactivatedOutstandingCount: raters
      .filter(({ cannotRespond }) => cannotRespond)
      .reduce((total, { outstandingCount }) => total + outstandingCount, 0),
    reportsAtRisk: {
      total: atRisk.length,
      minimum: anonymousGroupsOf(cycle)[0]?.[1] ?? null,
      items: atRisk.slice(0, AT_RISK_SHOWN),
    },
  };
}
