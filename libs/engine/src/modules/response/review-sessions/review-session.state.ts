import type {
  AssignmentStatus,
  IsoDateTime,
  ReviewSessionState,
} from '@orbit360/contract';

/**
 * The state of a review session: never stored,
 * worked out from its members' statuses whenever an answer is built.
 * It moves only because a member's status moves.
 */
export function stateOf(
  statuses: readonly AssignmentStatus[],
): ReviewSessionState {
  const submitted = statuses.filter((status) => status === 'SUBMITTED').length;
  if (submitted === statuses.length) {
    return 'SUBMITTED';
  }
  if (submitted > 0) {
    return 'PARTLY_SUBMITTED';
  }
  return statuses.includes('IN_PROGRESS') ? 'IN_PROGRESS' : 'NOT_STARTED';
}

/**
 * The latest of the members' moments, or `null` where none has one: the
 * time of the last submission and of the last save. Moments in their wire
 * form compare correctly as text.
 */
export function lastOf(
  moments: readonly (IsoDateTime | null)[],
): IsoDateTime | null {
  return moments.reduce<IsoDateTime | null>(
    (latest, moment) =>
      moment !== null && (latest === null || moment > latest) ? moment : latest,
    null,
  );
}
