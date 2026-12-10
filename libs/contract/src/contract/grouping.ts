/**
 * Orbit 360 wire contract: review sessions as an administrator groups them
 * (error-code prefix `MRV`).
 *
 * Generating a cycle's review sessions afresh, listing each rater's grouping
 * and changing one rater's grouping while the cycle is a draft. The routes are the routes; every one is for administrators
 * only. The rater's own operations on a review session are
 * in response.ts.
 *
 * A grouping is membership and position and nothing else: no type here has an
 * answer, a status or a count of answers.
 */

import type {
  AssignmentId,
  DirectoryPersonRef,
  ErrorBodies,
  PageRequest,
  ReviewSessionId,
  SearchRequest,
} from './common';
import type { RaterGroupType } from './enums';

// ─── Limits both applications state ─────────────────────────

/** The fewest members a review session holds. A grouping that would leave one dissolves it. */
export const REVIEW_SESSION_MIN_MEMBERS = 2;
/** The most members a review session holds. */
export const REVIEW_SESSION_MAX_MEMBERS = 5;

// ─── Review sessions, as an administrator groups them ────

/** A non-self assignment of one rater, as the grouping screen names it: by its assignment, with the ratee and the rater group. */
export interface GroupingAssignment {
  readonly assignmentId: AssignmentId;
  readonly ratee: DirectoryPersonRef;
  readonly raterGroupType: RaterGroupType;
}

/** A member of a review session, with its stored position. */
export interface GroupingMember extends GroupingAssignment {
  /** 1 to 5. It fixes the member's column and reviewee colour, and follows the order of the rule. */
  readonly position: number;
}

/** One review session of a rater, with its members in order of position. It has no answer, no status and no name. */
export interface GroupedReviewSession {
  readonly id: ReviewSessionId;
  /** Two to five members. */
  readonly members: readonly GroupingMember[];
}

/**
 * One rater's grouping in a cycle: their review sessions, and their
 * non-self assignments in none. It is the item of
 * the grouping list and the answer to every change of one rater's grouping.
 */
export interface RaterGrouping {
  readonly rater: DirectoryPersonRef;
  /** Whether any of the rater's review sessions was arranged by hand. */
  readonly isAdjustedByHand: boolean;
  readonly reviewSessions: readonly GroupedReviewSession[];
  /** The rater's non-self assignments that are in no review session, in the order of the rule. */
  readonly ungroupedAssignments: readonly GroupingAssignment[];
  /**
   * An opaque value that changes whenever this rater's grouping or non-self
   * assignments change. It is sent back with a change, which is refused as
   * out of date where it no longer matches.
   */
  readonly groupingVersion: string;
}

/** The query of a cycle's grouping list. `search` is matched against the rater's display name. */
export interface RaterGroupingListRequest extends PageRequest, SearchRequest {}

/** One review session as a change proposes it: the assignments it is to hold. */
export interface ProposedReviewSession {
  /** One to `REVIEW_SESSION_MAX_MEMBERS` assignments of the rater, none of them a self-assessment. Their order is not read: positions follow the rule. One alone is kept in no review session. */
  readonly assignmentIds: readonly AssignmentId[];
}

/** Replaces one rater's whole grouping in a draft cycle, as one change or not at all. */
export interface SaveRaterGroupingRequest {
  /** The `groupingVersion` of the grouping the change was made from. */
  readonly groupingVersion: string;
  /** Every review session the rater is to have. An assignment named in none becomes an individual assignment; an empty list dissolves them all. */
  readonly reviewSessions: readonly ProposedReviewSession[];
}

/** What generating review sessions afresh for a whole cycle did. */
export interface ReviewSessionRegenerationResult {
  readonly createdCount: number;
  readonly removedCount: number;
  readonly unchangedCount: number;
}

// ─── Error codes of the administrator's side of review sessions ─

/**
 * The refusals of a change to a rater's grouping that the platform's codes
 * do not tell apart. The set is closed. It holds the
 * administrator's reasons of the rule only. The rater's are
 * `MRV_RATER_ERROR_CODES` in response.ts, and "cycle not a draft" is the cycles feature's
 * `CYCLE_NOT_DRAFT` in cycle.ts. The two halves share no code;
 * `ERROR_CODES_BY_FEATURE.MRV` in index.ts joins them.
 */
export const MRV_ADMIN_ERROR_CODES = [
  /** A review session would hold more than five members. */
  'REVIEW_SESSION_TOO_LARGE',
  /** An assignment named belongs to another rater. */
  'REVIEW_SESSION_RATER_MISMATCH',
  /** An assignment named is a self-assessment, which is always filled in alone. */
  'REVIEW_SESSION_SELF_ASSESSMENT',
  /** An assignment is named in more than one review session. */
  'REVIEW_SESSION_ASSIGNMENT_DUPLICATED',
  /** An assignment named does not exist or belongs to another cycle. */
  'REVIEW_SESSION_ASSIGNMENT_NOT_FOUND',
  /** The change was made from a view of the rater's grouping that someone has since changed; nothing of it is applied. */
  'REVIEW_SESSION_GROUPING_OUT_OF_DATE',
] as const;
export type MrvAdminErrorCode = (typeof MRV_ADMIN_ERROR_CODES)[number];
export function isMrvAdminErrorCode(
  value: unknown,
): value is MrvAdminErrorCode {
  return (
    typeof value === 'string' &&
    (MRV_ADMIN_ERROR_CODES as readonly string[]).includes(value)
  );
}

/** The one HTTP status each of these codes is answered with. */
export const MRV_ADMIN_ERROR_STATUS: Readonly<
  Record<MrvAdminErrorCode, number>
> = {
  REVIEW_SESSION_TOO_LARGE: 400,
  REVIEW_SESSION_RATER_MISMATCH: 400,
  REVIEW_SESSION_SELF_ASSESSMENT: 400,
  REVIEW_SESSION_ASSIGNMENT_DUPLICATED: 400,
  REVIEW_SESSION_ASSIGNMENT_NOT_FOUND: 404,
  REVIEW_SESSION_GROUPING_OUT_OF_DATE: 409,
};

/** Details of `REVIEW_SESSION_RATER_MISMATCH`: the assignments named that belong to another rater. Always present. */
export interface ReviewSessionRaterMismatchDetails {
  readonly assignmentIds: readonly AssignmentId[];
}

/** Details of `REVIEW_SESSION_SELF_ASSESSMENT`: the self-assessments named. Always present. */
export interface ReviewSessionSelfAssessmentDetails {
  readonly assignmentIds: readonly AssignmentId[];
}

/** Details of `REVIEW_SESSION_ASSIGNMENT_DUPLICATED`: the assignments named more than once. Always present. */
export interface ReviewSessionAssignmentDuplicatedDetails {
  readonly assignmentIds: readonly AssignmentId[];
}

/** Details of `REVIEW_SESSION_ASSIGNMENT_NOT_FOUND`: the identifiers that match no assignment of the cycle. Always present. */
export interface ReviewSessionAssignmentNotFoundDetails {
  readonly assignmentIds: readonly AssignmentId[];
}

/** Details of `REVIEW_SESSION_GROUPING_OUT_OF_DATE`: the rater's grouping as it now is, for the screen to show. Always present. */
export interface ReviewSessionGroupingOutOfDateDetails {
  readonly current: RaterGrouping;
}

/** The details each of these codes carries; `undefined` where it carries none. */
export interface MrvAdminErrorDetails {
  readonly REVIEW_SESSION_TOO_LARGE: undefined;
  readonly REVIEW_SESSION_RATER_MISMATCH: ReviewSessionRaterMismatchDetails;
  readonly REVIEW_SESSION_SELF_ASSESSMENT: ReviewSessionSelfAssessmentDetails;
  readonly REVIEW_SESSION_ASSIGNMENT_DUPLICATED: ReviewSessionAssignmentDuplicatedDetails;
  readonly REVIEW_SESSION_ASSIGNMENT_NOT_FOUND: ReviewSessionAssignmentNotFoundDetails;
  readonly REVIEW_SESSION_GROUPING_OUT_OF_DATE: ReviewSessionGroupingOutOfDateDetails;
}

/** The error of any refusal of a change to a grouping. Such an operation's failures are `FailureEnvelope<PlatformError | CycError | MrvAdminError>`. */
export type MrvAdminError = ErrorBodies<
  MrvAdminErrorCode,
  MrvAdminErrorDetails
>;
