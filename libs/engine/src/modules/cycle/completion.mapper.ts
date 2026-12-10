import {
  ASSIGNMENT_STATUSES,
  type AssignmentStatus,
  type CompletionFigures,
  type CycleCompletionSummary,
  type CycleStatus,
  type RaterGroupType,
} from '@orbit360/contract';
import { completionFigures, countsByStatus } from './completion-figures';
import { inFixedOrder, type GroupInUse } from './cycle-configuration';
import { isBelowMinimum } from './small-groups';

/**
 * From counts of assignments to the contract's completion types. Statuses and counts go in and nothing else can come
 * out: no time of saving or submitting, no counter and nothing of an answer
 * has a place here.
 */

/** How many assignments one ratee has in one rater group and one status. */
export interface CountedAssignments {
  readonly rateeId: string;
  readonly raterGroupType: RaterGroupType;
  readonly status: AssignmentStatus;
  readonly count: number;
}

function figuresOf(counted: readonly CountedAssignments[]): CompletionFigures {
  const sumOf = (status: AssignmentStatus) =>
    counted
      .filter((each) => each.status === status)
      .reduce((sum, each) => sum + each.count, 0);
  return completionFigures(
    countsByStatus(
      Object.fromEntries(
        ASSIGNMENT_STATUSES.map((status) => [status, sumOf(status)]),
      ),
    ),
  );
}

/** The ratees with an anonymous group that has raters assigned and fewer submitted than the minimum. */
function rateesBelowMinimum(
  groups: readonly GroupInUse[],
  counted: readonly CountedAssignments[],
): number {
  const below = new Set<string>();
  for (const { raterGroupType, minimum } of groups) {
    const ofGroup = counted.filter(
      (each) => each.raterGroupType === raterGroupType,
    );
    for (const rateeId of new Set(ofGroup.map((each) => each.rateeId))) {
      const figures = figuresOf(
        ofGroup.filter((each) => each.rateeId === rateeId),
      );
      if (isBelowMinimum(figures.totalCount, figures.submittedCount, minimum)) {
        below.add(rateeId);
      }
    }
  }
  return below.size;
}

/** The completion of a cycle, in all and by rater group, from counts read at one moment. */
export function toCycleCompletionSummary(
  status: CycleStatus,
  groups: readonly GroupInUse[],
  counted: readonly CountedAssignments[],
): CycleCompletionSummary {
  return {
    overall: figuresOf(counted),
    groups: inFixedOrder(groups, (group) => group.raterGroupType).map(
      ({ raterGroupType }) => ({
        ...figuresOf(
          counted.filter((each) => each.raterGroupType === raterGroupType),
        ),
        raterGroupType,
      }),
    ),
    rateesBelowMinimumCount: rateesBelowMinimum(groups, counted),
    isFinal: status === 'CLOSED' || status === 'ARCHIVED',
  };
}
