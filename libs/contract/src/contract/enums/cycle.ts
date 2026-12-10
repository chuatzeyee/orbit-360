/**
 * Orbit 360 wire contract: enumerations of cycles and assignments.
 * Re-exported by enums.ts, whose comment gives the rules every enumeration
 * follows.
 */

/**
 * Cycle state. `DRAFT`: being set up, not yet visible to raters. `ACTIVE`:
 * open for feedback, with its configuration locked. `CLOSED`: no more answers
 * are accepted and results are computed. `ARCHIVED`: kept for the record,
 * read-only. A cycle moves forward only, and only when an administrator acts. Stored.
 */
export const CYCLE_STATUSES = [
  'DRAFT',
  'ACTIVE',
  'CLOSED',
  'ARCHIVED',
] as const;
export type CycleStatus = (typeof CYCLE_STATUSES)[number];
export function isCycleStatus(value: unknown): value is CycleStatus {
  return (
    typeof value === 'string' &&
    (CYCLE_STATUSES as readonly string[]).includes(value)
  );
}

/**
 * Rater group: the relationship of a rater to a ratee, in the fixed order in
 * which groups are listed everywhere. `SELF` and `MANAGER` are identified
 * groups: feedback is shown with the rater's identity and is never withheld.
 * `PEER` and `DIRECT_REPORT` are anonymous groups: feedback is shown only in
 * aggregate and only at or above the cycle's minimum. Not to be confused with
 * the role `MANAGER`, which is an access level. Stored.
 */
export const RATER_GROUP_TYPES = [
  'SELF',
  'MANAGER',
  'PEER',
  'DIRECT_REPORT',
] as const;
export type RaterGroupType = (typeof RATER_GROUP_TYPES)[number];
export function isRaterGroupType(value: unknown): value is RaterGroupType {
  return (
    typeof value === 'string' &&
    (RATER_GROUP_TYPES as readonly string[]).includes(value)
  );
}

/**
 * The identified rater groups: feedback is attributed to its rater and is
 * never withheld. A narrowing of `RaterGroupType`, not a new enumeration:
 * which groups are identified follows from the group and is no setting.
 */
export const IDENTIFIED_GROUP_TYPES = [
  'SELF',
  'MANAGER',
] as const satisfies readonly RaterGroupType[];
export type IdentifiedGroupType = (typeof IDENTIFIED_GROUP_TYPES)[number];

/**
 * The anonymous rater groups: feedback is shown only as a group, at or above
 * the cycle's minimum. A narrowing of `RaterGroupType`. Only these have a
 * minimum, can be withheld, or can be at risk.
 */
export const ANONYMOUS_GROUP_TYPES = [
  'PEER',
  'DIRECT_REPORT',
] as const satisfies readonly RaterGroupType[];
export type AnonymousGroupType = (typeof ANONYMOUS_GROUP_TYPES)[number];

/** The rater groups other than self: the only ones a figure for "others" may cover. A narrowing of `RaterGroupType`. */
export type OtherGroupType = Exclude<RaterGroupType, 'SELF'>;

/**
 * Assignment status. `PENDING`: nothing saved. `IN_PROGRESS`: at least one
 * answer saved. `SUBMITTED`: final; it cannot be edited, reopened or
 * withdrawn. An assignment moves forward only. Stored.
 */
export const ASSIGNMENT_STATUSES = [
  'PENDING',
  'IN_PROGRESS',
  'SUBMITTED',
] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];
export function isAssignmentStatus(value: unknown): value is AssignmentStatus {
  return (
    typeof value === 'string' &&
    (ASSIGNMENT_STATUSES as readonly string[]).includes(value)
  );
}

/**
 * How far one rater has got with their assignments in one cycle, as the
 * completion view shows it to administrators. `NOT_STARTED`:
 * every one of their assignments is `PENDING`. `FINISHED`: every one is
 * `SUBMITTED`. `PART_DONE`: anything between. It says whether a person has
 * taken part, never what they answered. Derived.
 */
export const RATER_PROGRESS_STATES = [
  'NOT_STARTED',
  'PART_DONE',
  'FINISHED',
] as const;
export type RaterProgressState = (typeof RATER_PROGRESS_STATES)[number];
export function isRaterProgressState(
  value: unknown,
): value is RaterProgressState {
  return (
    typeof value === 'string' &&
    (RATER_PROGRESS_STATES as readonly string[]).includes(value)
  );
}

/**
 * Outcome of one row of an uploaded file of assignments when it is checked. `WILL_ADD`: the assignment is valid and not yet in the
 * cycle. `ALREADY_IN_CYCLE`: the cycle already holds it in the same rater
 * group, which is not an error. `IN_ERROR`: the row breaks a rule, and the
 * file cannot be applied. Derived.
 */
export const PEER_UPLOAD_ROW_OUTCOMES = [
  'WILL_ADD',
  'ALREADY_IN_CYCLE',
  'IN_ERROR',
] as const;
export type PeerUploadRowOutcome = (typeof PEER_UPLOAD_ROW_OUTCOMES)[number];
export function isPeerUploadRowOutcome(
  value: unknown,
): value is PeerUploadRowOutcome {
  return (
    typeof value === 'string' &&
    (PEER_UPLOAD_ROW_OUTCOMES as readonly string[]).includes(value)
  );
}

/**
 * Pace of an active cycle: its percentage complete compared with the
 * percentage of its days gone, both as shown. `KEEPING_PACE`:
 * complete is at or above time gone. `A_LITTLE_BEHIND`: below it by 1 to 9
 * points. `WELL_BEHIND`: below it by 10 points or more. Derived.
 */
export const CYCLE_PACES = [
  'KEEPING_PACE',
  'A_LITTLE_BEHIND',
  'WELL_BEHIND',
] as const;
export type CyclePace = (typeof CYCLE_PACES)[number];
export function isCyclePace(value: unknown): value is CyclePace {
  return (
    typeof value === 'string' &&
    (CYCLE_PACES as readonly string[]).includes(value)
  );
}

/**
 * Why an anonymous rater group of a ratee is listed among the reports at risk
 * of an active cycle. `AT_RISK`: fewer have submitted than the
 * group's minimum, and the minimum can still be reached. `TOO_FEW_ASKED`: it
 * can never be reached, because fewer raters were assigned than the minimum.
 * `TOO_FEW_ABLE`: it can never be reached, although enough were assigned,
 * because too few of those who have not submitted are still active. Built
 * from counts of assignments only, never from an answer. Derived.
 */
export const REPORT_GROUP_RISKS = [
  'AT_RISK',
  'TOO_FEW_ASKED',
  'TOO_FEW_ABLE',
] as const;
export type ReportGroupRisk = (typeof REPORT_GROUP_RISKS)[number];
export function isReportGroupRisk(value: unknown): value is ReportGroupRisk {
  return (
    typeof value === 'string' &&
    (REPORT_GROUP_RISKS as readonly string[]).includes(value)
  );
}
