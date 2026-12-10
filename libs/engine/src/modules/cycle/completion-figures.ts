import type {
  AssignmentStatus,
  CompletionFigures,
  RaterProgressState,
} from '@orbit360/contract';

/**
 * The completion figures of the rule, as pure functions:
 * no database and no clock. The administrators' home of the administration feature uses the
 * same functions, so the two screens cannot disagree.
 */

/** Assignments counted by status. Submitted, in progress and not started add up to the total. */
export interface StatusCounts {
  readonly totalCount: number;
  readonly submittedCount: number;
  readonly inProgressCount: number;
  readonly notStartedCount: number;
}

/** The four counts from a count for each status; a status that is absent counts nought. */
export function countsByStatus(
  counted: Readonly<Partial<Record<AssignmentStatus, number>>>,
): StatusCounts {
  const submittedCount = counted.SUBMITTED ?? 0;
  const inProgressCount = counted.IN_PROGRESS ?? 0;
  const notStartedCount = counted.PENDING ?? 0;
  return {
    totalCount: submittedCount + inProgressCount + notStartedCount,
    submittedCount,
    inProgressCount,
    notStartedCount,
  };
}

/**
 * The one rule for the completion rate:
 * submitted as a percentage of the total, to the nearest whole number, but
 * 100 only when everything is submitted and 0 only when nothing is. There is
 * no rate where there is no assignment.
 */
export function completionFigures(counts: StatusCounts): CompletionFigures {
  const { totalCount, submittedCount, inProgressCount, notStartedCount } =
    counts;
  return {
    totalCount,
    submittedCount,
    inProgressCount,
    notStartedCount,
    outstandingCount: totalCount - submittedCount,
    percentComplete: percentComplete(submittedCount, totalCount),
  };
}

function percentComplete(submitted: number, total: number): number | null {
  if (total === 0) {
    return null;
  }
  if (submitted === total) {
    return 100;
  }
  if (submitted === 0) {
    return 0;
  }
  return Math.min(99, Math.max(1, Math.round((submitted / total) * 100)));
}

/**
 * How far one rater has got: finished when every one of their assignments is
 * submitted, not started when nothing is saved on any, part done otherwise.
 */
export function raterProgress(counts: StatusCounts): RaterProgressState {
  if (counts.submittedCount === counts.totalCount) {
    return 'FINISHED';
  }
  return counts.notStartedCount === counts.totalCount
    ? 'NOT_STARTED'
    : 'PART_DONE';
}
