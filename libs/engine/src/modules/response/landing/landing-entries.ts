import type { AssignmentSummary, LandingEntry } from '@orbit360/contract';
import {
  splitForLanding,
  toReviewSessionEntry,
} from '../review-sessions/review-session.landing';

/** One assignment of the caller's, with its place in a review session where it has one. */
export interface LandedAssignment {
  readonly summary: AssignmentSummary;
  readonly reviewSessionId: string | null;
  readonly sessionPosition: number | null;
  /** When the latest of its stored answers was saved: a review session says when answers were last saved. */
  readonly lastSavedAt: Date | null;
}

/**
 * The caller's assignments as entries of the landing page, each assignment
 * offered exactly once: one in no review session as an entry of
 * its own, and the members of a review session gathered into its entry by
 * the review sessions feature. The order of the entries is `inLandingOrder`'s,
 * which places both kinds.
 */
export function groupIntoEntries(
  assignments: readonly LandedAssignment[],
): LandingEntry[] {
  const { individual, reviewSessions } = splitForLanding(assignments);
  return [
    ...individual.map(
      ({ summary }): LandingEntry => ({
        kind: 'ASSIGNMENT',
        assignment: summary,
      }),
    ),
    ...[...reviewSessions].map(([reviewSessionId, members]) =>
      toReviewSessionEntry(reviewSessionId, members),
    ),
  ];
}
