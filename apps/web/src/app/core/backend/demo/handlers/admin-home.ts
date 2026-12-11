import {
  ANONYMOUS_GROUP_TYPES,
  RATER_GROUP_TYPES,
  type ActiveCycleHome,
  type AdminHome,
  type AdminHomeView,
  type AnonymousGroupType,
  type CycleId,
  type CycleRaterCompletionSummary,
  type CycleStatus,
  type DateOnly,
  type HomeCycle,
  type IsoDateTime,
  type ReportAtRiskSummary,
  type ReportGroupAtRisk,
} from '@orbit360/contract';
import { requestsOf } from '../logic/data-protection';
import {
  adminHomeCycleDays,
  adminHomeCycleInView,
  cycleCompletionFigures,
} from '@orbit360/engine';
import { notFound } from '../../answers';
import { read } from '../context';
import { assignmentsOf, countByStatus } from '../logic/cycles';
import { directoryRefOf, userOf } from '../logic/people';
import { byName, byText, identifier, readQuery } from '../../query';
import type { ModuleRoutes } from '../registry';
import type { AssignmentRow, CycleRow, ReadState, UserRow } from '../state';

/**
 * The administrators' home: the one read that fills the page. Every figure
 * is worked out for this answer from one list of the cycle's assignments, so
 * the parts of the page add up. It is completion data and nothing else: it
 * counts assignments by status and names people who owe feedback, and holds
 * nothing of what anyone answered.
 */

/** How many cycles the control for switching cycle is given. */
const CYCLE_CHOICES_SHOWN = 20;
/** How many of the people who have not started the home lists. */
const NOT_STARTED_SHOWN = 6;
/** How many ratees with a group at risk the home shows. */
const AT_RISK_SHOWN = 4;

/**
 * The cycles that are not archived, in the order the home offers them:
 * active cycles by end date, soonest first, then start date, then name; then
 * drafts, newest first; then closed cycles, most recently closed first. The
 * first is the cycle shown when none is named.
 */
function cyclesForHome(state: ReadState): CycleRow[] {
  const inState = (status: CycleStatus): CycleRow[] =>
    state.cycles.filter((cycle) => cycle.status === status);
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
    ...inState('CLOSED').sort(
      (a, b) =>
        byText(b.closedAt ?? '', a.closedAt ?? '') || byText(a.id, b.id),
    ),
  ].slice(0, CYCLE_CHOICES_SHOWN);
}

const homeCycleOf = (cycle: CycleRow): HomeCycle => ({
  id: cycle.id,
  name: cycle.name,
  startDate: cycle.startDate,
  endDate: cycle.endDate,
});

/** The person an assignment names; a name the directory does not have is a fault, never a figure. */
function named(state: ReadState, id: string): UserRow {
  const person = userOf(state, id);
  if (!person) {
    throw new Error(
      'An assignment names a person the directory does not have.',
    );
  }
  return person;
}

/** Every rater of the cycle with how far they have got, in order of display name. */
function ratersOf(
  state: ReadState,
  assignments: readonly AssignmentRow[],
): CycleRaterCompletionSummary[] {
  const raterIds = [...new Set(assignments.map(({ raterId }) => raterId))];
  return raterIds
    .map((raterId) => {
      const person = named(state, raterId);
      const manager = userOf(state, person.managerId);
      const counts = countByStatus(
        assignments.filter((assignment) => assignment.raterId === raterId),
      );
      const outstandingCount = counts.totalCount - counts.submittedCount;
      return {
        rater: directoryRefOf(state, person),
        email: person.email,
        manager: manager ? directoryRefOf(state, manager) : null,
        assignmentCount: counts.totalCount,
        submittedCount: counts.submittedCount,
        inProgressCount: counts.inProgressCount,
        notStartedCount: counts.notStartedCount,
        outstandingCount,
        progress: cycleCompletionFigures.raterProgress(counts),
        cannotRespond: !person.isActive && outstandingCount > 0,
      };
    })
    .sort(
      (a, b) =>
        byName(a.rater.displayName, b.rater.displayName) ||
        byText(a.rater.id, b.rater.id),
    );
}

/** One anonymous group of one ratee: how it is at risk, or `null` where it is not. */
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
  // The most that can end up submitted, which is what the minimum is held against.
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

/** The anonymous groups a cycle uses, peers before direct reports, each with its minimum. */
function anonymousGroupsOf(
  cycle: CycleRow,
): (readonly [AnonymousGroupType, number])[] {
  return ANONYMOUS_GROUP_TYPES.flatMap((raterGroupType) => {
    const minimum = cycle.raterGroups.find(
      (group) => group.groupType === raterGroupType,
    )?.minResponses;
    return minimum == null ? [] : [[raterGroupType, minimum] as const];
  });
}

/**
 * Every ratee whose report would have a group left out if the cycle closed
 * now: those with most groups at risk first, then by name. Built from
 * numbers of assignments only, and a row names a ratee and never a rater.
 */
function reportsAtRisk(
  state: ReadState,
  cycle: CycleRow,
  assignments: readonly AssignmentRow[],
): ReportAtRiskSummary[] {
  const stillAble = (assignment: AssignmentRow): boolean =>
    assignment.status !== 'SUBMITTED' &&
    userOf(state, assignment.raterId)?.isActive === true;
  const rateeIds = [...new Set(assignments.map(({ rateeId }) => rateeId))];
  return rateeIds
    .flatMap((rateeId) => {
      const groups = anonymousGroupsOf(cycle).flatMap(([group, minimum]) => {
        const about = assignments.filter(
          (assignment) =>
            assignment.rateeId === rateeId &&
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
      return groups.length === 0
        ? []
        : [{ ratee: directoryRefOf(state, named(state, rateeId)), groups }];
    })
    .sort(
      (a, b) =>
        b.groups.length - a.groups.length ||
        byName(a.ratee.displayName, b.ratee.displayName) ||
        byText(a.ratee.id, b.ratee.id),
    );
}

function activeView(
  state: ReadState,
  cycle: CycleRow,
  today: DateOnly,
): ActiveCycleHome {
  const assignments = assignmentsOf(state, cycle.id);
  const completion = cycleCompletionFigures.completionFigures(
    countByStatus(assignments),
  );
  const days = adminHomeCycleDays.cycleDays(
    cycle.startDate,
    cycle.endDate,
    today,
  );
  const raters = ratersOf(state, assignments);
  const inState = (progress: CycleRaterCompletionSummary['progress']) =>
    raters.filter((rater) => rater.progress === progress).length;
  // A deactivated person cannot sign in, so never owes feedback.
  const owing = raters.filter(
    ({ rater, outstandingCount }) => rater.isActive && outstandingCount > 0,
  );
  const owingNotStarted = owing.filter(
    ({ progress }) => progress === 'NOT_STARTED',
  );
  const atRisk = reportsAtRisk(state, cycle, assignments);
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
      cycle.raterGroups.some((group) => group.groupType === raterGroupType),
    ).map((raterGroupType) => ({
      raterGroupType,
      ...cycleCompletionFigures.completionFigures(
        countByStatus(
          assignments.filter(
            (assignment) => assignment.raterGroupType === raterGroupType,
          ),
        ),
      ),
    })),
    raterCount: raters.length,
    rateeCount: new Set(assignments.map(({ rateeId }) => rateeId)).size,
    ratersFinishedCount: inState('FINISHED'),
    ratersPartDoneCount: inState('PART_DONE'),
    ratersNotStartedCount: inState('NOT_STARTED'),
    owingCount: owing.length,
    owingEmailAddresses: owing.map(({ email }) => email),
    owingNotStartedCount: owingNotStarted.length,
    // The sort keeps people with as many assignments in order of name.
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

function viewOf(
  state: ReadState,
  cycle: CycleRow,
  today: DateOnly,
): AdminHomeView | null {
  switch (cycle.status) {
    case 'ACTIVE':
      return activeView(state, cycle, today);
    case 'DRAFT':
      return { status: 'DRAFT', cycle: homeCycleOf(cycle) };
    case 'CLOSED': {
      if (cycle.closedAt === null) {
        throw new Error('A closed cycle holds no moment of closing.');
      }
      const counts = countByStatus(assignmentsOf(state, cycle.id));
      return {
        status: 'CLOSED',
        cycle: homeCycleOf(cycle),
        closedAt: cycle.closedAt,
        totalCount: counts.totalCount,
        submittedCount: counts.submittedCount,
        resultsReleased: cycle.resultsReleased,
      };
    }
    case 'ARCHIVED':
      // Never in view: an archived cycle is passed over.
      return null;
  }
}

/** Whether any questionnaire version can be chosen for a new cycle. */
function anyVersionOnOffer(state: ReadState): boolean {
  return state.surveyVersions.some(
    (version) =>
      version.withdrawnAt === null &&
      state.surveys.find(({ id }) => id === version.surveyId)?.status !==
        'ARCHIVED',
  );
}

export const adminHomeRoutes: ModuleRoutes = {
  'GET /admin-home': read(
    'HR_ADMIN',
    ({ state, query, now, today }): AdminHome => {
      const { cycleId } = readQuery(query, { cycleId: identifier<CycleId>() });
      const asked =
        cycleId === undefined
          ? undefined
          : state.cycles.find(({ id }) => id === cycleId);
      if (cycleId !== undefined && asked === undefined) {
        throw notFound();
      }
      const choices = cyclesForHome(state);
      const { cycle, archivedCycleNamed } = adminHomeCycleInView.cycleInView(
        asked,
        choices[0],
      );
      const inState = (status: CycleStatus): number =>
        state.cycles.filter((each) => each.status === status).length;
      return {
        readAt: now.toISOString() as IsoDateTime,
        today,
        cycleCounts: {
          draftCount: inState('DRAFT'),
          activeCount: inState('ACTIVE'),
          closedCount: inState('CLOSED'),
          archivedCount: inState('ARCHIVED'),
        },
        cycleChoices: choices.map(({ id, name, status }) => ({
          id,
          name,
          status: status as Exclude<CycleStatus, 'ARCHIVED'>,
        })),
        surveyVersionOnOffer: anyVersionOnOffer(state),
        archivedCycleNamed,
        view: cycle === null ? null : viewOf(state, cycle, today),
        openDataRequests: requestsOf(state).filter(
          ({ status }) => status === 'OPEN',
        ).length,
      };
    },
  ),
};
