/**
 * The two tests of an anonymous group against the cycle's minimum, as pure
 * rules. `minimum` is `null` for an identified group, which has none and is
 * never marked. A group with nobody assigned is never a finding: there is
 * nothing to withhold.
 */

/**
 * By raters assigned: at least one and fewer than the minimum, so that the
 * group's feedback can never be shown. For the ratee
 * list and the readiness check.
 */
export function cannotReachMinimum(
  assignedCount: number,
  minimum: number | null,
): boolean {
  return minimum !== null && assignedCount >= 1 && assignedCount < minimum;
}

/**
 * By assignments submitted: raters are assigned and fewer than the minimum
 * have submitted. For completion. It is a warning and no
 * promise: a report applies stricter tests.
 */
export function isBelowMinimum(
  assignedCount: number,
  submittedCount: number,
  minimum: number | null,
): boolean {
  return minimum !== null && assignedCount >= 1 && submittedCount < minimum;
}
