import {
  ANONYMOUS_GROUP_TYPES,
  type CycleReadiness,
  type DateOnly,
  type SmallGroupFinding,
} from '@orbit360/contract';
import {
  cycleAssignmentRules,
  cycleDates,
  cycleMapper,
  cycleSmallGroups,
} from '@orbit360/engine';
import type { CycleRow, ReadState } from '../state';
import { invalidFindingsOf, peopleForRules, rateesOf } from './cycle-reads';
import { assignmentsOf } from './cycles';
import { directoryRefOf } from './people';

/**
 * The one set of tests that the readiness check reports and activation
 * applies: what stops activation, which groups can never be shown and must
 * be confirmed, and what is only a warning. It changes nothing.
 */
export function readinessOf(
  state: ReadState,
  cycle: CycleRow,
  today: DateOnly,
): CycleReadiness {
  const ratees = rateesOf(state, cycle.id);
  const assignments = assignmentsOf(state, cycle.id);
  const people = peopleForRules(state);
  const version = state.surveyVersions.find(
    ({ id }) => id === cycle.surveyVersionId,
  );
  const survey = state.surveys.find(({ id }) => id === version?.surveyId);

  const assignedIn = (rateeId: string, group: string): number =>
    assignments.filter(
      (each) => each.rateeId === rateeId && each.raterGroupType === group,
    ).length;
  const smallGroups = ratees.flatMap((ratee) =>
    ANONYMOUS_GROUP_TYPES.flatMap((raterGroupType): SmallGroupFinding[] => {
      const minimum =
        cycle.raterGroups.find(({ groupType }) => groupType === raterGroupType)
          ?.minResponses ?? null;
      const assignedCount = assignedIn(ratee.id, raterGroupType);
      return minimum !== null &&
        cycleSmallGroups.cannotReachMinimum(assignedCount, minimum)
        ? [
            {
              ratee: directoryRefOf(state, ratee),
              raterGroupType,
              assignedCount,
              minimum,
            },
          ]
        : [];
    }),
  );
  const asked = new Set(assignments.map(({ rateeId }) => rateeId));

  return cycleMapper.toCycleReadiness({
    assignmentCount: assignments.length,
    raterCount: new Set(assignments.map(({ raterId }) => raterId)).size,
    rateeCount: ratees.length,
    endDateHasPassed: cycleDates.hasPassed(cycle.endDate, today),
    isBeforeStartDate: cycleDates.isLater(cycle.startDate, today),
    invalidAssignments: invalidFindingsOf(
      state,
      assignments
        .map((assignment) => ({
          assignment,
          reasons: cycleAssignmentRules.stillValid(assignment, people),
        }))
        .filter(({ reasons }) => reasons.length > 0),
    ),
    smallGroups,
    rateesWithoutAssignments: ratees
      .filter(({ id }) => !asked.has(id))
      .map((ratee) => directoryRefOf(state, ratee)),
    isSurveyArchived: survey?.status === 'ARCHIVED',
    isSurveyVersionWithdrawn: (version?.withdrawnAt ?? null) !== null,
  });
}
