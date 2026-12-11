/**
 * Orbit wire contract: the administrators' home.
 *
 * The one read that fills the home page, the e-mail addresses of the people
 * who owe feedback, and the list of reports at risk. The routes are the routes; every one is
 * for administrators only. The refusals of these routes are the platform's;
 * this file declares no error code.
 */

import type {
  CycleId,
  DateOnly,
  DirectoryPersonRef,
  IsoDateTime,
  PageRequest,
} from './common';
import type {
  CompletionFigures,
  CycleRaterCompletionSummary,
  RaterGroupCompletion,
} from './completion';
import type { CycleRef } from './cycle';
import type {
  AnonymousGroupType,
  CyclePace,
  CycleStatus,
  RaterProgressState,
  ReportGroupRisk,
} from './enums';

// ─── What the home reads ────────────────────────────────────────────────────
//
// Everything here is completion data: counts of assignments by status and
// the names of people who owe feedback. No type has a field for
// an answer, a score, a comment, a figure worked out from an answer, the
// number of questions a rater has answered, or the time at which a rater
// saved or submitted.
//
// The completion figures themselves are the and are imported from
// completion.ts: `CompletionFigures`, `RaterGroupCompletion` and
// `CycleRaterCompletionSummary`. The full list of the people who owe
// feedback is the list of a cycle's raters, narrowed with `owing=true`;
// this file adds what only administration asks for: the home itself, the
// e-mail addresses to copy, and the reports at risk.

/** Query of `GET /admin-home`. */
export interface AdminHomeRequest {
  /** The cycle to show. Without it the cycle in view is chosen by the rule. */
  readonly cycleId?: CycleId;
}

/** How many cycles are in each state. */
export interface CycleCountsByStatus {
  readonly draftCount: number;
  readonly activeCount: number;
  readonly closedCount: number;
  readonly archivedCount: number;
}

/** A cycle offered by the control for switching cycle. */
export interface HomeCycleChoice extends CycleRef {
  readonly status: Exclude<CycleStatus, 'ARCHIVED'>;
}

/** The cycle in view: its name and its two dates. */
export interface HomeCycle extends CycleRef {
  readonly startDate: DateOnly;
  readonly endDate: DateOnly;
}

/**
 * Query of the e-mail addresses of the people who owe feedback in a cycle:
 * the same narrowing as the list they are copied from.
 */
export interface OwingFeedbackAddressesRequest {
  /** Only the people in this state; `NOT_STARTED` is those who have saved nothing on any assignment in the cycle. */
  readonly progress?: RaterProgressState;
}

/** The e-mail addresses of everyone a list of people who owe feedback holds, on every page. */
export interface OwingFeedbackAddresses {
  /** As stored, each once, in order of display name. Never the address of a deactivated person. */
  readonly addresses: readonly string[];
}

/**
 * One anonymous rater group of one ratee that would be left out of the
 * report if the cycle closed now. Counts of assignments only; no rater is
 * named. A true warning and no promise: a report counts a
 * submitted assignment towards the minimum only if it holds an answer, which this list, reading no answer, cannot test.
 */
export interface ReportGroupAtRisk {
  /** Identified groups are never listed. */
  readonly raterGroupType: AnonymousGroupType;
  readonly risk: ReportGroupRisk;
  /** Assignments in the group about the ratee. */
  readonly assignedCount: number;
  /** Those that are submitted. */
  readonly submittedCount: number;
  /** The most that can end up submitted: those submitted and those not submitted whose rater is active. */
  readonly reachableCount: number;
  /** The group's own minimum in this cycle. */
  readonly minimum: number;
}

/** A ratee with at least one group at risk: a row of the list of reports at risk. */
export interface ReportAtRiskSummary {
  readonly ratee: DirectoryPersonRef;
  /** In the order peers, direct reports. */
  readonly groups: readonly ReportGroupAtRisk[];
}

/** Query of the list of reports at risk: paging only. Most groups at risk first, then by display name. */
export type ReportsAtRiskListRequest = PageRequest;

/** The reports at risk as the home page shows them. */
export interface ReportsAtRiskPreview {
  /** How many ratees have a group at risk. */
  readonly total: number;
  /** The cycle's minimum for its anonymous groups, which the explaining sentence states; `null` where the cycle uses no anonymous group. */
  readonly minimum: number | null;
  /** The first four. */
  readonly items: readonly ReportAtRiskSummary[];
}

/** What the home page shows for an active cycle. Every figure is of the one moment `AdminHome.readAt`. */
export interface ActiveCycleHome {
  readonly status: Extract<CycleStatus, 'ACTIVE'>;
  readonly cycle: HomeCycle;
  /** The end date minus the start date, plus 1. */
  readonly lengthDays: number;
  /** Today minus the start date, plus 1: below 1 before the cycle starts, above `lengthDays` once the end date has passed. */
  readonly dayOfCycle: number;
  /** The end date minus today: nought on the last day, negative once the end date has passed. */
  readonly daysLeft: number;
  /** The day of the cycle as a percentage of its length: a whole number from 0 to 100. */
  readonly timeGonePercent: number;
  /** `null` before day 1 and where there are no assignments: no comparison is made. */
  readonly pace: CyclePace | null;
  /** All assignments of the cycle together. */
  readonly completion: CompletionFigures;
  /** One entry for each rater group the cycle uses, in the fixed order. They add up to `completion`. */
  readonly byRaterGroup: readonly RaterGroupCompletion[];
  /** People with at least one assignment to give feedback in the cycle. */
  readonly raterCount: number;
  /** People about whom at least one assignment asks. */
  readonly rateeCount: number;
  /** Raters whose every assignment is submitted. With the next two it adds up to `raterCount`. */
  readonly ratersFinishedCount: number;
  /** Raters between the two. */
  readonly ratersPartDoneCount: number;
  /** Raters whose every assignment has nothing saved. */
  readonly ratersNotStartedCount: number;
  /** Active people with at least one assignment not submitted. */
  readonly owingCount: number;
  /** Their e-mail addresses, as stored, each once, in order of display name: what the copy control copies. As many as `owingCount`. */
  readonly owingEmailAddresses: readonly string[];
  /** How many of them have saved nothing on any assignment. */
  readonly owingNotStartedCount: number;
  /** The six of those with the most assignments, most first and then by display name: rows of the list of a cycle's raters. */
  readonly notStarted: readonly CycleRaterCompletionSummary[];
  /** Assignments not submitted that belong to deactivated people, who are in no count or list above. */
  readonly deactivatedOutstandingCount: number;
  readonly reportsAtRisk: ReportsAtRiskPreview;
}

/** What the home page shows for a draft cycle: its name and dates. */
export interface DraftCycleHome {
  readonly status: Extract<CycleStatus, 'DRAFT'>;
  readonly cycle: HomeCycle;
}

/** What the home page shows for a closed cycle. It holds no result. */
export interface ClosedCycleHome {
  readonly status: Extract<CycleStatus, 'CLOSED'>;
  readonly cycle: HomeCycle;
  readonly closedAt: IsoDateTime;
  /** The cycle's assignments. */
  readonly totalCount: number;
  /** Those that were submitted: a count of assignments, not a result. */
  readonly submittedCount: number;
  /** Whether the results are released to ratees and their managers. Releasing is the action. */
  readonly resultsReleased: boolean;
}

/** The cycle in view on the home page, told apart by `status`. */
export type AdminHomeView = ActiveCycleHome | DraftCycleHome | ClosedCycleHome;

/** The administrators' home: the `data` of `GET /admin-home`. Every figure is read from the database for this answer. */
export interface AdminHome {
  /** When the figures were read, from the server's clock. */
  readonly readAt: IsoDateTime;
  /** The calendar date in product time at that moment, from which every day count was worked out. */
  readonly today: DateOnly;
  readonly cycleCounts: CycleCountsByStatus;
  /** Up to 20 cycles that are not archived: active by end date, soonest first; then drafts, newest first; then closed, most recently closed first. */
  readonly cycleChoices: readonly HomeCycleChoice[];
  /** Whether at least one survey version can be bound to a new cycle, which decides the next action when no cycle is in view. */
  readonly surveyVersionOnOffer: boolean;
  /** The name of the cycle the request named, where it is archived and another is shown in its place; otherwise `null`. */
  readonly archivedCycleNamed: string | null;
  /** `null` where there is no cycle that is not archived. */
  readonly view: AdminHomeView | null;
  /** Requests for access or a correction that nobody has answered. Absent from a backend without them. */
  readonly openDataRequests?: number;
}
