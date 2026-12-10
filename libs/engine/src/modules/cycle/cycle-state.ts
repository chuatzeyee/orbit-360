import type { CycleStatus } from '@orbit360/contract';

/**
 * The states of a cycle and of the release of its results, as pure rules. Nothing else in the module
 * decides which state an operation needs or what a wrong state is called.
 */

/** What an operation needs the cycle to be, and what a wrong state is called for it. */
export type Need =
  | {
      readonly status: 'DRAFT';
      readonly otherwise: 'CYCLE_NOT_DRAFT' | 'CYCLE_TRANSITION_NOT_ALLOWED';
    }
  | {
      readonly status: 'ACTIVE' | 'CLOSED';
      readonly otherwise: 'CYCLE_TRANSITION_NOT_ALLOWED';
    };

/** A change that only a draft allows: its configuration, ratees, assignments, review sessions or deletion. */
export const A_DRAFT_TO_CHANGE = {
  status: 'DRAFT',
  otherwise: 'CYCLE_NOT_DRAFT',
} as const satisfies Need;

/** Activation, which moves a draft on. */
export const A_DRAFT_TO_ACTIVATE = {
  status: 'DRAFT',
  otherwise: 'CYCLE_TRANSITION_NOT_ALLOWED',
} as const satisfies Need;

/** Closing, and the change of an active cycle's end date. */
export const AN_ACTIVE_CYCLE = {
  status: 'ACTIVE',
  otherwise: 'CYCLE_TRANSITION_NOT_ALLOWED',
} as const satisfies Need;

/** Releasing, withdrawing and archiving. */
export const A_CLOSED_CYCLE = {
  status: 'CLOSED',
  otherwise: 'CYCLE_TRANSITION_NOT_ALLOWED',
} as const satisfies Need;

/**
 * What each route of the contract's cycle document that changes a cycle
 * needs, by its number there. A route that is absent reads, or creates, and
 * claims no cycle.
 */
export const NEED_BY_ROUTE: Readonly<Record<number, Need>> = {
  4: A_DRAFT_TO_CHANGE,
  5: A_DRAFT_TO_CHANGE,
  7: A_DRAFT_TO_ACTIVATE,
  8: AN_ACTIVE_CYCLE,
  9: AN_ACTIVE_CYCLE,
  10: A_CLOSED_CYCLE,
  11: A_CLOSED_CYCLE,
  12: A_CLOSED_CYCLE,
  14: A_DRAFT_TO_CHANGE,
  15: A_DRAFT_TO_CHANGE,
  16: A_DRAFT_TO_CHANGE,
  18: A_DRAFT_TO_CHANGE,
  19: A_DRAFT_TO_CHANGE,
  20: A_DRAFT_TO_CHANGE,
  21: A_DRAFT_TO_CHANGE,
  22: A_DRAFT_TO_CHANGE,
  23: A_DRAFT_TO_CHANGE,
};

/**
 * The code of the refusal for a cycle found in `found`, or `null` where that
 * is the state needed. An archived cycle is refused as archived before any
 * other condition of state, whichever route asks.
 */
export function codeForWrongState(
  need: Need,
  found: CycleStatus,
): Need['otherwise'] | 'CYCLE_ARCHIVED' | null {
  if (found === need.status) {
    return null;
  }
  return found === 'ARCHIVED' ? 'CYCLE_ARCHIVED' : need.otherwise;
}

/** The two columns of a cycle, written by the reporting feature, that say where its results stand. */
export interface ResultsState {
  readonly resultsStatus: string | null;
  readonly resultsComputedAt: Date | null;
}

/** Results are ready when a computation is in place and none is running. */
export function resultsAreReady(cycle: ResultsState): boolean {
  return (
    cycle.resultsComputedAt !== null && cycle.resultsStatus !== 'COMPUTING'
  );
}

/**
 * Why the results of a closed cycle cannot be released, or `null` where they
 * can. "Already released" is tested first, so that a release sent a second
 * time reads as done even while results are being computed again.
 */
export function refusalOfRelease(
  cycle: ResultsState & { readonly resultsReleased: boolean },
): 'CYCLE_RESULTS_ALREADY_RELEASED' | 'CYCLE_RESULTS_NOT_READY' | null {
  if (cycle.resultsReleased) {
    return 'CYCLE_RESULTS_ALREADY_RELEASED';
  }
  return resultsAreReady(cycle) ? null : 'CYCLE_RESULTS_NOT_READY';
}

/**
 * Why a release cannot be withdrawn, or `null` where it can. Whether results
 * are ready is not asked: a release can be withdrawn while they are computed
 * again.
 */
export function refusalOfWithdrawal(cycle: {
  readonly resultsReleased: boolean;
}): 'CYCLE_RESULTS_NOT_RELEASED' | null {
  return cycle.resultsReleased ? null : 'CYCLE_RESULTS_NOT_RELEASED';
}
