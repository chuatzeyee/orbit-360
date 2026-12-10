/**
 * Orbit 360 wire contract: enumerations of giving feedback and review sessions. Re-exported by enums.ts, whose comment gives the rules every
 * enumeration follows.
 */

/**
 * Kind of entry on a rater's landing page. `ASSIGNMENT`: one
 * assignment that is in no review session. `REVIEW_SESSION`: one review
 * session, which stands for all its member assignments, so that each
 * assignment is offered exactly once. Derived.
 */
export const LANDING_ENTRY_KINDS = ['ASSIGNMENT', 'REVIEW_SESSION'] as const;
export type LandingEntryKind = (typeof LANDING_ENTRY_KINDS)[number];
export function isLandingEntryKind(value: unknown): value is LandingEntryKind {
  return (
    typeof value === 'string' &&
    (LANDING_ENTRY_KINDS as readonly string[]).includes(value)
  );
}

/**
 * State of a review session, worked out from its members' assignment statuses
 * whenever it is shown. `NOT_STARTED`: all are `PENDING`.
 * `IN_PROGRESS`: none is `SUBMITTED` and at least one is `IN_PROGRESS`.
 * `PARTLY_SUBMITTED`: at least one is `SUBMITTED` and at least one is not.
 * `SUBMITTED`: all are, and the review session is complete. Derived.
 */
export const REVIEW_SESSION_STATES = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'PARTLY_SUBMITTED',
  'SUBMITTED',
] as const;
export type ReviewSessionState = (typeof REVIEW_SESSION_STATES)[number];
export function isReviewSessionState(
  value: unknown,
): value is ReviewSessionState {
  return (
    typeof value === 'string' &&
    (REVIEW_SESSION_STATES as readonly string[]).includes(value)
  );
}
