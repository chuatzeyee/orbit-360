import { toIsoDateTime, type ReviewSessionEntry } from '@orbit360/contract';
import type { LandedAssignment } from '../landing/landing-entries';
import { positionOf, toReviewSessionSummary } from './review-session.mapper';

/** The caller's assignments, divided for the landing page. */
export interface LandingSplit {
  /** The assignments in no review session: each an entry of its own. */
  readonly individual: readonly LandedAssignment[];
  /** The members of each review session, by its identifier. */
  readonly reviewSessions: ReadonlyMap<string, readonly LandedAssignment[]>;
}

/**
 * Divides the caller's assignments into those that are entries of their own
 * and those that are members, by review session, so that each assignment is
 * offered exactly once: a member only within its review session's entry.
 */
export function splitForLanding(
  assignments: readonly LandedAssignment[],
): LandingSplit {
  const reviewSessions = new Map<string, LandedAssignment[]>();
  for (const assignment of assignments) {
    if (assignment.reviewSessionId !== null) {
      reviewSessions.set(assignment.reviewSessionId, [
        ...(reviewSessions.get(assignment.reviewSessionId) ?? []),
        assignment,
      ]);
    }
  }
  return {
    individual: assignments.filter(
      (assignment) => assignment.reviewSessionId === null,
    ),
    reviewSessions,
  };
}

/**
 * One review session as an entry of the landing page. Its
 * cycle and its survey title are its members' own, which are one cycle and
 * one survey version. The order then places it by the ratee
 * in position 1 and, once complete, by the time of its last submission.
 */
export function toReviewSessionEntry(
  reviewSessionId: string,
  members: readonly LandedAssignment[],
): ReviewSessionEntry {
  const [{ summary }] = members;
  return {
    kind: 'REVIEW_SESSION',
    reviewSession: toReviewSessionSummary({
      id: reviewSessionId,
      cycle: summary.cycle,
      surveyTitle: summary.surveyTitle,
      members: members.map((member) => ({
        summary: member.summary,
        position: positionOf(member.sessionPosition),
        lastSavedAt: member.lastSavedAt && toIsoDateTime(member.lastSavedAt),
      })),
    }),
  };
}
