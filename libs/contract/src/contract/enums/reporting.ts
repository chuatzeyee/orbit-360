/**
 * Orbit 360 wire contract: enumerations of results and reports. Re-exported
 * by enums.ts, whose comment gives the rules every enumeration follows.
 */

/**
 * Results state of a closed cycle. `NOT_COMPUTED`: closed, and
 * the computation has not begun. `COMPUTING`: results are being computed.
 * `COMPUTED`: complete results exist. `FAILED`: the computation stopped and no
 * complete earlier results exist. A draft or active cycle has no results and
 * no results state. Stored.
 */
export const RESULTS_STATUSES = [
  'NOT_COMPUTED',
  'COMPUTING',
  'COMPUTED',
  'FAILED',
] as const;
export type ResultsStatus = (typeof RESULTS_STATUSES)[number];
export function isResultsStatus(value: unknown): value is ResultsStatus {
  return (
    typeof value === 'string' &&
    (RESULTS_STATUSES as readonly string[]).includes(value)
  );
}

/**
 * What the results hold for one ratee and one rater group.
 * `SHOWN`: the group's results are released. `WITHHELD`: an anonymous group
 * below its minimum; nothing about it is held, not even the number who
 * responded. `NO_RESPONSE`: an identified group, self or manager, whose rater
 * submitted nothing. Stored.
 */
export const RESULT_GROUP_OUTCOMES = [
  'SHOWN',
  'WITHHELD',
  'NO_RESPONSE',
] as const;
export type ResultGroupOutcome = (typeof RESULT_GROUP_OUTCOMES)[number];
export function isResultGroupOutcome(
  value: unknown,
): value is ResultGroupOutcome {
  return (
    typeof value === 'string' &&
    (RESULT_GROUP_OUTCOMES as readonly string[]).includes(value)
  );
}

/**
 * Why a result is withheld, the only thing a withheld result carries besides
 * the group's minimum. `TOO_FEW_RESPONSES`: fewer raters
 * of the anonymous group responded than its minimum, so the whole group is
 * withheld. `TOO_FEW_ANSWERS`: the group is shown, but fewer than the minimum
 * answered this question. Derived from where the marker sits in the results.
 */
export const WITHHELD_REASONS = [
  'TOO_FEW_RESPONSES',
  'TOO_FEW_ANSWERS',
] as const;
export type WithheldReason = (typeof WITHHELD_REASONS)[number];
export function isWithheldReason(value: unknown): value is WithheldReason {
  return (
    typeof value === 'string' &&
    (WITHHELD_REASONS as readonly string[]).includes(value)
  );
}

/**
 * What a report holds for one cell: one ratee, one rater group and one
 * question, or one set of questions.
 * `RELEASED`: the result is shown, with its count and its figures or comments.
 * `WITHHELD`: an anonymous group below its minimum, as a whole or for this
 * question; a marker and nothing more. `NO_ANSWER`: an identified group, self
 * or manager, with nothing to show here, because its rater submitted no
 * response or left the question unanswered; never a zero. It is
 * the outcome of one cell, where `ResultGroupOutcome` is the outcome of a
 * whole rater group. Derived by the report builder from where a row sits in
 * the results.
 */
export const RESULT_CELL_OUTCOMES = [
  'RELEASED',
  'WITHHELD',
  'NO_ANSWER',
] as const;
export type ResultCellOutcome = (typeof RESULT_CELL_OUTCOMES)[number];
export function isResultCellOutcome(
  value: unknown,
): value is ResultCellOutcome {
  return (
    typeof value === 'string' &&
    (RESULT_CELL_OUTCOMES as readonly string[]).includes(value)
  );
}
