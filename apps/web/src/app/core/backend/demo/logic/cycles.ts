import type { AssignmentStatus } from '@orbit360/contract';
import { cycleCompletionFigures } from '@orbit360/engine';
import type { AssignmentRow, ReadState } from '../state';

/** What several handlers read of a cycle's assignments. Nothing here reads an answer. */

/** The assignments of one cycle. */
export function assignmentsOf(
  state: ReadState,
  cycleId: string,
): readonly AssignmentRow[] {
  return state.assignments.filter(
    (assignment) => assignment.cycleId === cycleId,
  );
}

/** A list of assignments counted by status, as the engine's completion figures take it. */
export function countByStatus(
  assignments: readonly { readonly status: AssignmentStatus }[],
): cycleCompletionFigures.StatusCounts {
  const withStatus = (status: AssignmentStatus): number =>
    assignments.filter((assignment) => assignment.status === status).length;
  return cycleCompletionFigures.countsByStatus({
    SUBMITTED: withStatus('SUBMITTED'),
    IN_PROGRESS: withStatus('IN_PROGRESS'),
    PENDING: withStatus('PENDING'),
  });
}
