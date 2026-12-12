/**
 * Orbit wire contract: cycles (the cycles feature, feature code `CYC`).
 * Two further files hold the rest of the cycle area: completion.ts, the
 * completion figures of the rule, and grouping.ts, the administrator's
 * side of review sessions (the review sessions feature, `MRV`).
 *
 * Every operation here is administrative and is open to HR administrators and
 * super administrators and to nobody else, reading included (
 * the rule). The route table, with who may call each operation, what it
 * can be refused with and the requirements it satisfies, is in
 * the cycle route notes.
 *
 * Not here, by design:
 *   - anything a rater is sent. A rater reaches their own assignments and
 * review sessions through the contracts and review sessions; no type in this
 *     file is ever sent to a person who is not an administrator;
 *   - any answer, comment, result, count of questions answered, or time at
 *     which a rater saved or submitted. Completion
 *     is statuses and counts and nothing else;
 *   - a cycle-wide threshold, or a setting that makes a rater group
 *     identified or anonymous. No request type
 *     has a field for either, so one that is sent is refused as unknown;
 *   - the reason a computation of results failed and the action that computes
 * again, which are the reporting feature's;
 * - the survey versions on offer for a new cycle, which are the list, and
 *     the people directory from which ratees and raters are chosen, which is
 * the administration feature's.
 *
 */

import type { CyclePurpose, DataProtectionBlocker } from './data-protection';
import type {
  AssignmentId,
  CycleId,
  DateOnly,
  DirectoryPersonRef,
  ErrorBodies,
  IsoDateTime,
  OrgUnitId,
  PageRequest,
  PersonRef,
  ReviewSessionId,
  SearchRequest,
  SortRequest,
  SurveyVersionId,
  UserId,
} from './common';
import type {
  AnonymousGroupType,
  AssignmentStatus,
  CycleStatus,
  PeerUploadRowOutcome,
  RaterGroupType,
  ResultsStatus,
} from './enums';
import type { SurveyVersionRef } from './survey';

// ─── Limits both applications state ─────────────────

/** The greatest length of a cycle's name, in characters, once surrounding spaces are removed. */
export const CYCLE_NAME_MAX_LENGTH = 500;
/** The greatest length of a cycle's description, in characters. */
export const CYCLE_DESCRIPTION_MAX_LENGTH = 2000;
/** The minimum a cycle is given when none is stated, which is also the least it can be. */
export const CYCLE_MINIMUM_DEFAULT = 3;
/** The least a cycle's minimum can be. The anonymity rule admits nothing lower. */
export const CYCLE_MINIMUM_FLOOR = 3;
/** The most a cycle's minimum can be: a working figure (its assumption 6). */
export const CYCLE_MINIMUM_CEILING = 10;
/** The header an uploaded file of assignments must have, exactly. A file format, not a wire shape. */
export const ASSIGNMENT_UPLOAD_HEADER = 'rater,ratee,group';
/** The greatest size of an uploaded file of assignments, in bytes of UTF-8: 500 KB, so that it fits a request of 1 MB. */
export const ASSIGNMENT_UPLOAD_MAX_BYTES = 500 * 1024;
/** The greatest number of data rows in an uploaded file of assignments. At least one is required. */
export const ASSIGNMENT_UPLOAD_MAX_ROWS = 1000;

// ─── Reasons: inside a success, or in an error's details ─

/**
 * Why an assignment that exists no longer satisfies the rules of a valid
 * assignment (the two that events outside the
 * cycle can undo). Reported by generation and by the readiness check, and it
 * stops activation.
 */
export const ASSIGNMENT_INVALID_REASONS = [
  /** The rater's account has been deactivated. */
  'RATER_DEACTIVATED',
  /** The ratee's account has been deactivated. */
  'RATEE_DEACTIVATED',
  /** The reporting line no longer gives the relationship the rater group states. */
  'RELATIONSHIP_NOT_HELD',
] as const;
export type AssignmentInvalidReason =
  (typeof ASSIGNMENT_INVALID_REASONS)[number];

/**
 * Why a row of an uploaded file of assignments is in error. A row may have more than one.
 */
export const ASSIGNMENT_UPLOAD_ROW_ERROR_REASONS = [
  /** The row does not have exactly three values, or one of them is empty. */
  'ROW_MALFORMED',
  /** No person has the username given as the rater. */
  'RATER_NOT_FOUND',
  /** No person has the username given as the ratee. */
  'RATEE_NOT_FOUND',
  /** The rater's account is deactivated. */
  'RATER_DEACTIVATED',
  /** The ratee's account is deactivated. */
  'RATEE_DEACTIVATED',
  /** The ratee is not on the cycle's ratee list. */
  'RATEE_NOT_IN_CYCLE',
  /** The group is not exactly one of the four stored values; `peer` is not `PEER`. */
  'GROUP_NOT_RECOGNISED',
  /** The group is one the cycle does not use. */
  'GROUP_NOT_IN_USE',
  /** A `SELF` row whose rater is not its ratee, or any other whose rater is its ratee. */
  'SELF_RULE_BROKEN',
  /** The reporting line does not give the relationship the group states. */
  'RELATIONSHIP_NOT_HELD',
  /** The cycle already holds an assignment for this rater and ratee in another rater group. */
  'ASSIGNED_IN_OTHER_GROUP',
  /** An earlier row of the file names the same rater and ratee. */
  'DUPLICATE_IN_FILE',
] as const;
export type AssignmentUploadRowErrorReason =
  (typeof ASSIGNMENT_UPLOAD_ROW_ERROR_REASONS)[number];

/**
 * Why an uploaded file of assignments is refused whole, before any row is
 * checked. Carried by
 * `ASSIGNMENT_UPLOAD_FILE_INVALID`.
 */
export const ASSIGNMENT_UPLOAD_FILE_INVALID_REASONS = [
  /** The content is larger than `ASSIGNMENT_UPLOAD_MAX_BYTES`. */
  'TOO_LARGE',
  /** There are more than `ASSIGNMENT_UPLOAD_MAX_ROWS` data rows. */
  'TOO_MANY_ROWS',
  /** The first row is not exactly `ASSIGNMENT_UPLOAD_HEADER`. */
  'HEADER_INVALID',
  /** There is a header and no data row. */
  'NO_ROWS',
  /** The content cannot be read as comma-separated text. */
  'UNREADABLE',
] as const;
export type AssignmentUploadFileInvalidReason =
  (typeof ASSIGNMENT_UPLOAD_FILE_INVALID_REASONS)[number];

/**
 * Why a survey version cannot be bound to a cycle.
 * `NOT_FOUND`: no version has the identifier. `SURVEY_ARCHIVED`: its
 * survey has been archived. `VERSION_WITHDRAWN`: the version itself has been
 * withdrawn from the offer for new cycles. The last two are the two
 * facts of the `SurveyVersionOffer`, said as the reason for a
 * refusal. Carried by `CYCLE_SURVEY_VERSION_NOT_AVAILABLE`.
 */
export const SURVEY_VERSION_UNAVAILABLE_REASONS = [
  'NOT_FOUND',
  'SURVEY_ARCHIVED',
  'VERSION_WITHDRAWN',
] as const;
export type SurveyVersionUnavailableReason =
  (typeof SURVEY_VERSION_UNAVAILABLE_REASONS)[number];

// ─── The cycle, as other records name it ────────────────────────────────────

/**
 * The few fields by which a response names a cycle: its identifier and its
 * name. Other areas import it. People are named by the shared `PersonRef`
 * and, to administrators, `DirectoryPersonRef` of common.ts; the survey
 * version a cycle is bound to by the `SurveyVersionRef`, whose `title` is
 * the survey's title as frozen in the version.
 */
export interface CycleRef {
  readonly id: CycleId;
  readonly name: string;
}

/** One rater group a cycle uses, with its anonymity settings. */
export interface CycleRaterGroup {
  readonly raterGroupType: RaterGroupType;
  /** Follows from the group and is not a setting: `false` for `SELF` and `MANAGER`, `true` for `PEER` and `DIRECT_REPORT`. */
  readonly isAnonymous: boolean;
  /** The minimum of an anonymous group, from 3 to 10; `null` for an identified group, which has none. */
  readonly minimum: number | null;
  /** The assignments the cycle holds in this group: the number a dialog states before the group is removed from a draft. */
  readonly assignmentCount: number;
}

// ─── Cycles: the list, one cycle, creating and changing a draft ─────────────

/** The fields the cycle list may be sorted by. Without `sort` the list is most recently created first. */
export const CYCLE_SORT_FIELDS = [
  'name',
  'startDate',
  'endDate',
  'createdAt',
] as const;
export type CycleSortField = (typeof CYCLE_SORT_FIELDS)[number];

/** The query of the cycle list. `search` is matched against the name. */
export interface CycleListRequest
  extends PageRequest,
    SortRequest<CycleSortField>,
    SearchRequest {
  /** Only cycles in this state. `ARCHIVED` is how archived cycles alone are asked for. */
  readonly status?: CycleStatus;
  /** Archived cycles are left out unless this is `true`. Refused when sent together with `status`. */
  readonly includeArchived?: boolean;
}

/** One row of the cycle list. */
export interface CycleSummary {
  readonly id: CycleId;
  readonly name: string;
  readonly surveyVersion: SurveyVersionRef;
  readonly status: CycleStatus;
  readonly startDate: DateOnly;
  /** The due date raters are shown. Nothing happens by itself when it passes. */
  readonly endDate: DateOnly;
  /** Whether the cycle is active and its end date is earlier than today in product time: past its end date and still open. */
  readonly isPastEndDate: boolean;
  /** The assignments of the cycle, in every status. */
  readonly assignmentCount: number;
  /** How many of them are submitted. A count of submissions, not a result. */
  readonly submittedAssignmentCount: number;
  /** The state of the cycle's results; `null` while the cycle is a draft or active, which has none. */
  readonly resultsStatus: ResultsStatus | null;
  /** When the results now in place were computed; `null` where no complete results exist. Results are ready when this is set and `resultsStatus` is not `COMPUTING`. */
  readonly resultsComputedAt: IsoDateTime | null;
  /** Whether ratees and their recorded managers may read the reports. */
  readonly resultsReleased: boolean;
  readonly createdAt: IsoDateTime;
  /** What the feedback is for; `null` until an administrator says. Absent from a backend older than the rule. */
  readonly purpose?: CyclePurpose | null;
  /** The date a closed cycle is deleted under the organisation's retention period; `null` while it is not closed. */
  readonly deleteOn?: DateOnly | null;
  /** Whether readers of this cycle's reports may use the AI coach. Fixed once the cycle starts. Absent from a backend older than the coach. */
  readonly coach?: boolean;
}

/** One cycle in full, as an administrator is sent it: its configuration, its counts, who moved it from state to state, and where its results stand. */
export interface CycleDetail {
  readonly id: CycleId;
  readonly name: string;
  readonly description: string | null;
  readonly surveyVersion: SurveyVersionRef;
  readonly status: CycleStatus;
  readonly startDate: DateOnly;
  readonly endDate: DateOnly;
  /** As in `CycleSummary`. */
  readonly isPastEndDate: boolean;
  /** The rater groups the cycle uses, in the fixed order self, manager, peer, direct report. */
  readonly raterGroups: readonly CycleRaterGroup[];
  /** The one minimum of the cycle's anonymous groups; `null` where the cycle uses no anonymous group, which leaves nowhere to hold one. */
  readonly minimum: number | null;
  /** The people on the ratee list. */
  readonly rateeCount: number;
  /** The ratees about whom no assignment exists yet. */
  readonly rateesWithoutAssignmentsCount: number;
  /** The assignments of the cycle. The survey version can be changed only while this is 0. */
  readonly assignmentCount: number;
  readonly submittedAssignmentCount: number;
  readonly createdBy: PersonRef;
  readonly createdAt: IsoDateTime;
  /** Who activated the cycle and when; both `null` until it is activated. */
  readonly activatedBy: PersonRef | null;
  readonly activatedAt: IsoDateTime | null;
  /** Who closed the cycle and when; both `null` until it is closed. */
  readonly closedBy: PersonRef | null;
  readonly closedAt: IsoDateTime | null;
  /** Who archived the cycle and when; both `null` until it is archived. */
  readonly archivedBy: PersonRef | null;
  readonly archivedAt: IsoDateTime | null;
  /** As in `CycleSummary`. */
  readonly resultsStatus: ResultsStatus | null;
  readonly resultsComputedAt: IsoDateTime | null;
  readonly resultsReleased: boolean;
  /** Who last released or withdrew the results and when; both `null` where neither has ever been done. */
  readonly resultsReleaseChangedBy: PersonRef | null;
  readonly resultsReleaseChangedAt: IsoDateTime | null;
  /** As in `CycleSummary`. Fixed once the cycle starts. */
  readonly purpose?: CyclePurpose | null;
  /** As in `CycleSummary`. */
  readonly deleteOn?: DateOnly | null;
  /** As in `CycleSummary`. */
  readonly coach?: boolean;
}

/** Creates a cycle as a draft. */
export interface CreateCycleRequest {
  /** 1 to `CYCLE_NAME_MAX_LENGTH` characters once surrounding spaces are removed; not the name of another cycle, whatever the letter case. */
  readonly name: string;
  /** At most `CYCLE_DESCRIPTION_MAX_LENGTH` characters. */
  readonly description?: string | null;
  /** A version on offer for new cycles when the request is handled. */
  readonly surveyVersionId: SurveyVersionId;
  readonly startDate: DateOnly;
  /** Later than `startDate`. */
  readonly endDate: DateOnly;
  /** One to four rater groups, each at most once. Which are identified and which anonymous follows from the group. */
  readonly raterGroups: readonly RaterGroupType[];
  /**
   * The one minimum of the cycle's anonymous groups: a whole number from
   * `CYCLE_MINIMUM_FLOOR` to `CYCLE_MINIMUM_CEILING`, `CYCLE_MINIMUM_DEFAULT`
   * where it is left out. Refused where `raterGroups` holds no anonymous
   * group, because an identified group has none.
   */
  readonly minimum?: number;
  /** What the feedback is for. Left out: none yet, and the cycle cannot start until one is set. */
  readonly purpose?: CyclePurpose;
  /** The AI coach for readers of this cycle's reports. Refused unless the organisation has switched the coach on. Left out: off. */
  readonly coach?: boolean;
}

/**
 * Changes the configuration of a draft cycle. A
 * field left out keeps its stored value. Only `description` may be `null`,
 * which clears it. Each field obeys the rule it has in `CreateCycleRequest`.
 */
export interface UpdateCycleRequest {
  readonly name?: string;
  readonly description?: string | null;
  /** Accepted only while the cycle has no assignment. */
  readonly surveyVersionId?: SurveyVersionId;
  readonly startDate?: DateOnly;
  readonly endDate?: DateOnly;
  /** The whole set of rater groups the cycle is to use. A group left out is removed with its assignments. */
  readonly raterGroups?: readonly RaterGroupType[];
  /** Written to each anonymous group the cycle then uses. Refused where it then uses none. */
  readonly minimum?: number;
}

/** Moves the end date of an active cycle. */
export interface ChangeCycleEndDateRequest {
  /** Today in product time or later, and later than the start date. */
  readonly endDate: DateOnly;
}

// ─── Assignments, as an administrator sees them ─────────────────────────────

/**
 * One row of a cycle's assignment list: who gives feedback on whom, in which
 * rater group, and how far it has got. It holds the status and
 * nothing else about the rater's work: no time of saving or submitting, no
 * save counter and no count of answers.
 */
export interface CycleAssignmentSummary {
  readonly id: AssignmentId;
  readonly rater: DirectoryPersonRef;
  readonly ratee: DirectoryPersonRef;
  readonly raterGroupType: RaterGroupType;
  readonly status: AssignmentStatus;
  /** The review session the assignment is a member of; `null` for an individual assignment. The list groups a rater's rows by it. */
  readonly reviewSessionId: ReviewSessionId | null;
}

/** The query of a cycle's assignment list. `search` is matched against the display names of the rater and of the ratee. */
export interface CycleAssignmentListRequest extends PageRequest, SearchRequest {
  readonly rateeId?: UserId;
  readonly raterId?: UserId;
  readonly raterGroupType?: RaterGroupType;
  readonly status?: AssignmentStatus;
}

/** Adds one assignment to a draft cycle. It must satisfy every point of the rule. */
export interface AddAssignmentRequest {
  /** Any active person. */
  readonly raterId: UserId;
  /** A person on the cycle's ratee list. */
  readonly rateeId: UserId;
  /** A rater group the cycle uses. */
  readonly raterGroupType: RaterGroupType;
}

/** An assignment that exists and no longer satisfies the rules, with every reason that applies. */
export interface InvalidAssignmentFinding {
  readonly assignment: CycleAssignmentSummary;
  /** At least one reason. */
  readonly reasons: readonly AssignmentInvalidReason[];
}

/** What generation did in one rater group. */
export interface AssignmentGenerationGroupResult {
  readonly raterGroupType: RaterGroupType;
  readonly addedCount: number;
  readonly removedCount: number;
  /** The assignments of the group left as they were. Every `PEER` assignment is among these: generation never touches one. */
  readonly unchangedCount: number;
}

/** The result of generating a draft cycle's assignments from its ratee list and the reporting line. */
export interface AssignmentGenerationResult {
  /** One entry for each rater group the cycle uses, in the fixed order. */
  readonly groups: readonly AssignmentGenerationGroupResult[];
  /** The active ratees who have no recorded manager, and so no manager assignment. */
  readonly rateesWithoutManagerCount: number;
  /** Every assignment of the cycle that no longer satisfies the rules, the one that kept a pair from being generated in another group among them. */
  readonly invalidAssignments: readonly InvalidAssignmentFinding[];
}

/** The result of removing every assignment of the groups that can never reach the minimum. */
export interface RemoveSmallGroupAssignmentsResult {
  /** The ratee-and-group pairs whose assignments were removed. */
  readonly groupCount: number;
  readonly removedAssignmentCount: number;
}

// ─── Readiness and activation ───────────────────────────────

/** A ratee's anonymous group in which at least one rater is assigned and fewer than the minimum, so that its feedback can never be shown. */
export interface SmallGroupFinding {
  readonly ratee: DirectoryPersonRef;
  /** Only an anonymous group has a minimum. */
  readonly raterGroupType: AnonymousGroupType;
  /** From 1 to one below the minimum. */
  readonly assignedCount: number;
  readonly minimum: number;
}

/** What stops activation. The cycle can be activated only when all three are clear. */
export interface CycleReadinessBlockers {
  readonly hasNoAssignments: boolean;
  /** The end date is earlier than today in product time. */
  readonly endDateHasPassed: boolean;
  /** Each assignment that fails the rules as judged now. */
  readonly invalidAssignments: readonly InvalidAssignmentFinding[];
  /** What is missing of the cycle's purpose, the organisation's officer and its agreement. Absent or empty: nothing. */
  readonly missing?: readonly DataProtectionBlocker[];
}

/** What activation warns of and is never refused for. */
export interface CycleReadinessWarnings {
  /** The ratees on the list about whom nobody is asked. */
  readonly rateesWithoutAssignments: readonly DirectoryPersonRef[];
  /** Today is earlier than the start date: confirming opens the cycle today. */
  readonly isBeforeStartDate: boolean;
  /** The survey of the bound version has been archived since. */
  readonly isSurveyArchived: boolean;
  /** The bound version has been withdrawn from the offer for new cycles since. */
  readonly isSurveyVersionWithdrawn: boolean;
}

/** The readiness check of a draft cycle: everything activation would test, and the numbers its dialog states. It changes nothing. */
export interface CycleReadiness {
  /** Whether no blocker stands. The groups of `smallGroups` must still be confirmed in the request to activate. */
  readonly canActivate: boolean;
  readonly blockers: CycleReadinessBlockers;
  /** The groups that can never be shown. Each must be confirmed explicitly before activation takes effect. */
  readonly smallGroups: readonly SmallGroupFinding[];
  readonly warnings: CycleReadinessWarnings;
  /** The people who are the rater of at least one assignment. */
  readonly raterCount: number;
  /** The people on the ratee list. */
  readonly rateeCount: number;
  readonly assignmentCount: number;
}

/** One group whose feedback can never be shown, as the administrator confirms it. */
export interface ConfirmedSmallGroup {
  readonly rateeId: UserId;
  readonly raterGroupType: AnonymousGroupType;
}

/** Activates a draft cycle. */
export interface ActivateCycleRequest {
  /**
   * Every group the readiness check listed in `smallGroups`, confirmed one
   * by one; empty where it listed none. Activation takes effect only if
   * every such group found at that moment is here.
   */
  readonly confirmedSmallGroups: readonly ConfirmedSmallGroup[];
}

// ─── The ratee list ─────────────────────────────────────────────────────────

/** How many raters one ratee has in one rater group. */
export interface CycleRateeGroupCount {
  readonly raterGroupType: RaterGroupType;
  /** The raters assigned; 0 where there is nobody, which is not a fault. */
  readonly assignedCount: number;
  /** Whether this is an anonymous group with at least one rater and fewer than the minimum, so that it can never be shown. Always `false` for an identified group. */
  readonly cannotReachMinimum: boolean;
}

/** One row of a cycle's ratee list, which is also the overview by ratee. It holds assigned raters only, never what has been submitted. */
export interface CycleRateeSummary {
  readonly ratee: DirectoryPersonRef;
  /** The ratee's recorded manager at the moment of the request; `null` where none is recorded. */
  readonly manager: PersonRef | null;
  /** The assignments about this ratee: the number a dialog states before the ratee is removed. */
  readonly assignmentCount: number;
  /** One entry for each rater group the cycle uses, in the fixed order. */
  readonly groups: readonly CycleRateeGroupCount[];
}

/** The query of a cycle's ratee list. `search` is matched against the ratee's display name. */
export interface CycleRateeListRequest extends PageRequest, SearchRequest {
  /** Only ratees who hold this entry of the organisation list or one below it. */
  readonly unitId?: OrgUnitId;
}

/** Adds named people to a draft cycle's ratee list. All are added or none is. */
export interface AddCycleRateesRequest {
  /** At least one active person, each at most once. */
  readonly userIds: readonly UserId[];
}

/** Adds every active person, or every active person of one entry of the organisation list and those below it, to a draft cycle's ratee list. */
export interface AddAllCycleRateesRequest {
  /** The entry whose active people are added; `null` adds every active person in the directory. Always sent, so that neither is done by omission. */
  readonly unitId: OrgUnitId | null;
}

/** What adding ratees did. No assignment is created by it. */
export interface AddCycleRateesResult {
  readonly addedCount: number;
  /** The people named who were ratees already; nothing about them changed. */
  readonly alreadyOnListCount: number;
}

/** What removing a ratee did. The assignments in which the person rates others are untouched. */
export interface RemoveCycleRateeResult {
  /** The assignments about the ratee that were removed with them. */
  readonly removedAssignmentCount: number;
}

// ─── Assignments from a file ───────────────────────────────

/** Sends an uploaded file of assignments to be checked. Nothing is changed and nothing is kept. */
export interface CheckAssignmentUploadRequest {
  /** The whole content of the file as text, read in the browser: the header row and the data rows. */
  readonly content: string;
}

/** Sends the same content again to be applied. Every row is checked afresh. */
export interface ApplyAssignmentUploadRequest {
  readonly content: string;
}

/**
 * One data row of an uploaded file as the check found it. It
 * carries what the row was resolved to and never the text of the file: a
 * value that matched nothing is not sent back.
 */
export interface AssignmentUploadRow {
  /** The row's line in the file, the header being line 1. Blank lines are counted and not listed. */
  readonly rowNumber: number;
  /** The person the `rater` username names; `null` where it names nobody. */
  readonly rater: DirectoryPersonRef | null;
  /** The person the `ratee` username names; `null` where it names nobody. */
  readonly ratee: DirectoryPersonRef | null;
  /** The rater group the row states; `null` where it is not one of the four stored values. */
  readonly raterGroupType: RaterGroupType | null;
  readonly outcome: PeerUploadRowOutcome;
  /** Every reason the row is in error; empty unless `outcome` is `IN_ERROR`. */
  readonly errorReasons: readonly AssignmentUploadRowErrorReason[];
}

/** The preview of an uploaded file: every data row with its outcome, and the totals. At most `ASSIGNMENT_UPLOAD_MAX_ROWS` rows, in the file's order. */
export interface AssignmentUploadPreview {
  readonly rows: readonly AssignmentUploadRow[];
  readonly willAddCount: number;
  readonly alreadyInCycleCount: number;
  readonly inErrorCount: number;
  /** Whether the file may be applied: no row is in error. */
  readonly canApply: boolean;
}

/** What applying an uploaded file did. */
export interface AssignmentUploadResult {
  readonly addedCount: number;
  /** The rows whose assignment the cycle already held in the same rater group. */
  readonly alreadyInCycleCount: number;
}

// ─── Error codes of feedback cycles ────────────────────────

/**
 * The refusals that the platform's codes do not tell apart. The set
 * is closed. An invalid field, a date that breaks its rule, a record that is
 * not found and a caller who is not an administrator are the platform's
 * `VALIDATION_FAILED`, `NOT_FOUND` and `FORBIDDEN`.
 */
export const CYC_ERROR_CODES = [
  /** Another cycle has the name, whatever the letter case or surrounding spaces. */
  'CYCLE_NAME_TAKEN',
  /** The survey version named does not exist or is not on offer for new cycles; the details say which. */
  'CYCLE_SURVEY_VERSION_NOT_AVAILABLE',
  /** A change of survey version on a cycle that has an assignment. */
  'CYCLE_SURVEY_VERSION_FIXED',
  /** A change that only a draft allows, on a cycle that is active or closed: its configuration, ratees, assignments or review sessions, or its deletion; also the readiness check of a cycle that is not a draft. */
  'CYCLE_NOT_DRAFT',
  /** Any change to an archived cycle, the release and withdrawal of its results included. */
  'CYCLE_ARCHIVED',
  /** An action the cycle's present state does not allow: activating one that is not a draft, closing or moving the end date of one that is not active, archiving, releasing or withdrawing for one that is not closed. */
  'CYCLE_TRANSITION_NOT_ALLOWED',
  /** Generation is asked for a cycle whose ratee list is empty. */
  'CYCLE_HAS_NO_RATEES',
  /** Activation of a cycle with no assignment, with an assignment that fails the rules, or with an end date that has passed; the details hold the findings. */
  'CYCLE_NOT_READY',
  /** Activation when a group can never reach the minimum and the request does not confirm it; the details list the groups still to be confirmed. */
  'CYCLE_SMALL_GROUPS_NOT_CONFIRMED',
  /** A person named as a ratee, or as the rater or ratee of an assignment, does not exist or is deactivated. */
  'CYCLE_PERSON_NOT_AVAILABLE',
  /** The ratee of a new assignment is not on the cycle's ratee list. */
  'ASSIGNMENT_RATEE_NOT_IN_CYCLE',
  /** The rater group of a new assignment is not one the cycle uses. */
  'ASSIGNMENT_RATER_GROUP_NOT_IN_USE',
  /** A `SELF` assignment whose rater is not its ratee, or any other whose rater is its ratee. */
  'ASSIGNMENT_SELF_RULE_BROKEN',
  /** A `MANAGER`, `DIRECT_REPORT` or `PEER` assignment that contradicts the reporting line. */
  'ASSIGNMENT_RELATIONSHIP_NOT_HELD',
  /** The cycle already holds an assignment for the same rater and ratee, in whatever rater group. */
  'ASSIGNMENT_ALREADY_EXISTS',
  /** An uploaded file breaks a limit of the rule and is refused whole. */
  'ASSIGNMENT_UPLOAD_FILE_INVALID',
  /** An uploaded file is applied while a row of it is in error; nothing is added, and the details hold a fresh preview. */
  'ASSIGNMENT_UPLOAD_ROWS_IN_ERROR',
  /** Release or archiving of a closed cycle whose results are not ready: not computed, being computed, or failed. */
  'CYCLE_RESULTS_NOT_READY',
  /** Release of results that are released. */
  'CYCLE_RESULTS_ALREADY_RELEASED',
  /** Withdrawal of results that are not released. */
  'CYCLE_RESULTS_NOT_RELEASED',
] as const;
export type CycErrorCode = (typeof CYC_ERROR_CODES)[number];
export function isCycErrorCode(value: unknown): value is CycErrorCode {
  return (
    typeof value === 'string' &&
    (CYC_ERROR_CODES as readonly string[]).includes(value)
  );
}

/** The one HTTP status each code is answered with. */
export const CYC_ERROR_STATUS: Readonly<Record<CycErrorCode, number>> = {
  CYCLE_NAME_TAKEN: 409,
  CYCLE_SURVEY_VERSION_NOT_AVAILABLE: 400,
  CYCLE_SURVEY_VERSION_FIXED: 409,
  CYCLE_NOT_DRAFT: 409,
  CYCLE_ARCHIVED: 409,
  CYCLE_TRANSITION_NOT_ALLOWED: 409,
  CYCLE_HAS_NO_RATEES: 409,
  CYCLE_NOT_READY: 409,
  CYCLE_SMALL_GROUPS_NOT_CONFIRMED: 409,
  CYCLE_PERSON_NOT_AVAILABLE: 400,
  ASSIGNMENT_RATEE_NOT_IN_CYCLE: 400,
  ASSIGNMENT_RATER_GROUP_NOT_IN_USE: 400,
  ASSIGNMENT_SELF_RULE_BROKEN: 400,
  ASSIGNMENT_RELATIONSHIP_NOT_HELD: 400,
  ASSIGNMENT_ALREADY_EXISTS: 409,
  ASSIGNMENT_UPLOAD_FILE_INVALID: 400,
  ASSIGNMENT_UPLOAD_ROWS_IN_ERROR: 409,
  CYCLE_RESULTS_NOT_READY: 409,
  CYCLE_RESULTS_ALREADY_RELEASED: 409,
  CYCLE_RESULTS_NOT_RELEASED: 409,
};

/** Details of `CYCLE_SURVEY_VERSION_NOT_AVAILABLE`: which of the three it is. Always present. */
export interface CycleSurveyVersionNotAvailableDetails {
  readonly reason: SurveyVersionUnavailableReason;
}

/** Details of `CYCLE_NOT_DRAFT`: the state the cycle is in, so that the screen can show it as it is. Always present. */
export interface CycleNotDraftDetails {
  readonly status: CycleStatus;
}

/** Details of `CYCLE_TRANSITION_NOT_ALLOWED`: the state the cycle is in. An activation that finds `ACTIVE` was already made by someone else. Always present. */
export interface CycleTransitionNotAllowedDetails {
  readonly status: CycleStatus;
}

/** Details of `CYCLE_NOT_READY`: the readiness check as it stood when activation was refused. Always present. */
export interface CycleNotReadyDetails {
  readonly readiness: CycleReadiness;
}

/** Details of `CYCLE_SMALL_GROUPS_NOT_CONFIRMED`: the groups found that the request did not confirm. The same request with these added is accepted. Always present. */
export interface CycleSmallGroupsNotConfirmedDetails {
  readonly smallGroups: readonly SmallGroupFinding[];
}

/** Details of `CYCLE_PERSON_NOT_AVAILABLE`: which of the people named do not exist, and which are deactivated. Always present. */
export interface CyclePersonNotAvailableDetails {
  readonly notFoundUserIds: readonly UserId[];
  readonly deactivatedUserIds: readonly UserId[];
}

/** Details of `ASSIGNMENT_RELATIONSHIP_NOT_HELD`: what the reporting line records between the two people. Always present. */
export interface AssignmentRelationshipNotHeldDetails {
  /** `MANAGER` where the rater is the ratee's recorded manager, `DIRECT_REPORT` where the ratee is the rater's, `null` where neither is the other's. */
  readonly recordedRaterGroupType: Extract<
    RaterGroupType,
    'MANAGER' | 'DIRECT_REPORT'
  > | null;
}

/** Details of `ASSIGNMENT_ALREADY_EXISTS`: the assignment the two people already have. Always present. */
export interface AssignmentAlreadyExistsDetails {
  readonly assignmentId: AssignmentId;
  readonly raterGroupType: RaterGroupType;
}

/** Details of `ASSIGNMENT_UPLOAD_FILE_INVALID`: the limit of the rule the file breaks. Always present. */
export interface AssignmentUploadFileInvalidDetails {
  readonly reason: AssignmentUploadFileInvalidReason;
}

/** Details of `ASSIGNMENT_UPLOAD_ROWS_IN_ERROR`: the fresh preview, in which at least one row is in error. Always present. */
export interface AssignmentUploadRowsInErrorDetails {
  readonly preview: AssignmentUploadPreview;
}

/** Details of `CYCLE_RESULTS_NOT_READY`: the state the results are in. `FAILED` means they are computed again first. Always present. */
export interface CycleResultsNotReadyDetails {
  readonly resultsStatus: ResultsStatus;
}

/** The details each code carries; `undefined` where it carries none. */
export interface CycErrorDetails {
  readonly CYCLE_NAME_TAKEN: undefined;
  readonly CYCLE_SURVEY_VERSION_NOT_AVAILABLE: CycleSurveyVersionNotAvailableDetails;
  readonly CYCLE_SURVEY_VERSION_FIXED: undefined;
  readonly CYCLE_NOT_DRAFT: CycleNotDraftDetails;
  readonly CYCLE_ARCHIVED: undefined;
  readonly CYCLE_TRANSITION_NOT_ALLOWED: CycleTransitionNotAllowedDetails;
  readonly CYCLE_HAS_NO_RATEES: undefined;
  readonly CYCLE_NOT_READY: CycleNotReadyDetails;
  readonly CYCLE_SMALL_GROUPS_NOT_CONFIRMED: CycleSmallGroupsNotConfirmedDetails;
  readonly CYCLE_PERSON_NOT_AVAILABLE: CyclePersonNotAvailableDetails;
  readonly ASSIGNMENT_RATEE_NOT_IN_CYCLE: undefined;
  readonly ASSIGNMENT_RATER_GROUP_NOT_IN_USE: undefined;
  readonly ASSIGNMENT_SELF_RULE_BROKEN: undefined;
  readonly ASSIGNMENT_RELATIONSHIP_NOT_HELD: AssignmentRelationshipNotHeldDetails;
  readonly ASSIGNMENT_ALREADY_EXISTS: AssignmentAlreadyExistsDetails;
  readonly ASSIGNMENT_UPLOAD_FILE_INVALID: AssignmentUploadFileInvalidDetails;
  readonly ASSIGNMENT_UPLOAD_ROWS_IN_ERROR: AssignmentUploadRowsInErrorDetails;
  readonly CYCLE_RESULTS_NOT_READY: CycleResultsNotReadyDetails;
  readonly CYCLE_RESULTS_ALREADY_RELEASED: undefined;
  readonly CYCLE_RESULTS_NOT_RELEASED: undefined;
}

/** The error of any refusal cycles itself gives. An operation's failures are `FailureEnvelope<PlatformError | CycError>`. */
export type CycError = ErrorBodies<CycErrorCode, CycErrorDetails>;
