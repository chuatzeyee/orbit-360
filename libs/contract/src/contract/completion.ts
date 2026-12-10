/**
 * Orbit 360 wire contract: completion of a cycle (
 * read also by administration).
 *
 * Who has taken part in a cycle, never what they said: assignments counted by
 * status, in all, by rater group, by rater and by ratee. The
 * figures are the and are declared here once: the cycle's
 * completion view and the administrators' home are sent the same
 * types, so the two screens cannot disagree. The routes are the routes.
 *
 * Nothing here holds an answer, a comment, a result, the number of questions
 * a rater has answered, or the time at which a rater saved or submitted. Every type is sent to administrators only.
 */

import type { DirectoryPersonRef, PageRequest, SortRequest } from './common';
import type { RaterGroupType, RaterProgressState } from './enums';

// ─── Completion: who has taken part, never what they said ──

/**
 * Assignments counted by status at one moment, with the completion rate. Submitted, in progress
 * and not started add up to the total. The one shape for completion figures
 * wherever they are shown: the cycle's completion view and the
 * administrators' home.
 */
export interface CompletionFigures {
  readonly totalCount: number;
  readonly submittedCount: number;
  readonly inProgressCount: number;
  /** Assignments on which nothing is saved. */
  readonly notStartedCount: number;
  /** Still to come: `totalCount` minus `submittedCount`. */
  readonly outstandingCount: number;
  /**
   * The completion rate: submitted as a percentage of the total, a whole
   * number worked out by the server by one rule for every screen. It is
   * rounded to the nearest whole number, except that it is 100 only when
   * everything is submitted and 0 only when nothing is.
   * `null` where there are no assignments: there is then no rate.
   */
  readonly percentComplete: number | null;
}

/** The completion figures of one rater group a cycle uses. */
export interface RaterGroupCompletion extends CompletionFigures {
  readonly raterGroupType: RaterGroupType;
}

/** The completion of a cycle: in all and by rater group, read at one moment. */
export interface CycleCompletionSummary {
  /** Every assignment of the cycle. */
  readonly overall: CompletionFigures;
  /** One entry for each rater group the cycle uses, in the fixed order. They add up to `overall`. */
  readonly groups: readonly RaterGroupCompletion[];
  /** The ratees with at least one anonymous group that has raters assigned and fewer submitted assignments than the minimum: the number the closing dialog states. */
  readonly rateesBelowMinimumCount: number;
  /** Whether the cycle is closed or archived, so that the figures are as they stood at closing and can no longer move. */
  readonly isFinal: boolean;
}

/**
 * The fields the list of a cycle's raters may be sorted by. Without `sort`
 * the list is by display name, as the completion view shows it.
 * `sort=outstandingCount&direction=desc` is the order of the list of people
 * who owe feedback: most assignments not submitted first, then display name.
 */
export const CYCLE_RATER_COMPLETION_SORT_FIELDS = [
  'displayName',
  'outstandingCount',
] as const;
export type CycleRaterCompletionSortField =
  (typeof CYCLE_RATER_COMPLETION_SORT_FIELDS)[number];

/**
 * The query of the list of a cycle's raters with how far each has got. One
 * list serves the completion view and the list of the
 * people who owe feedback. The two filters combine.
 */
export interface CycleRaterCompletionListRequest
  extends PageRequest,
    SortRequest<CycleRaterCompletionSortField> {
  /** Only raters in this state; `NOT_STARTED` is "those who have not started". */
  readonly progress?: RaterProgressState;
  /**
   * `true`: only the people who owe feedback, who are active and have at
   * least one assignment in the cycle that is not submitted.
   * A deactivated person never owes feedback. `false`:
   * only the others.
   */
  readonly owing?: boolean;
}

/**
 * One rater of a cycle and how far they have got with their assignments in
 * it. Statuses and counts
 * only: nothing about what was answered, how many questions, or when.
 */
export interface CycleRaterCompletionSummary {
  readonly rater: DirectoryPersonRef;
  /** The rater's e-mail address as stored, for the link that opens the administrator's own mail program. */
  readonly email: string;
  /** The rater's recorded manager at the moment of the request; `null` where none is recorded. */
  readonly manager: DirectoryPersonRef | null;
  /** The rater's assignments in the cycle. The next three add up to it. */
  readonly assignmentCount: number;
  readonly submittedCount: number;
  /** Their assignments saved and not submitted. */
  readonly inProgressCount: number;
  /** Their assignments on which nothing has been saved. */
  readonly notStartedCount: number;
  /** Their assignments not submitted: `assignmentCount` minus `submittedCount`. */
  readonly outstandingCount: number;
  readonly progress: RaterProgressState;
  /** Whether the rater is deactivated and still has an assignment that is not submitted: they cannot respond, and are not among the people who owe feedback. */
  readonly cannotRespond: boolean;
}

/** The completion of one rater group of one ratee. */
export interface CycleRateeGroupCompletion {
  readonly raterGroupType: RaterGroupType;
  readonly assignedCount: number;
  /**
   * The assignments of the group that are submitted. For an anonymous group
   * below its minimum this is the number a report withholds from every
   * reader: it is administrative data for administrators alone.
   */
  readonly submittedCount: number;
  /** Whether this is an anonymous group with at least one rater assigned and fewer submitted than the minimum. Always `false` for an identified group. */
  readonly isBelowMinimum: boolean;
}

/** One ratee of a cycle with, for each rater group, the raters assigned and the assignments submitted. */
export interface CycleRateeCompletionSummary {
  readonly ratee: DirectoryPersonRef;
  /** One entry for each rater group the cycle uses, in the fixed order. */
  readonly groups: readonly CycleRateeGroupCompletion[];
}
