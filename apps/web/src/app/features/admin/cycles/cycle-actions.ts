import type { CycleSummary } from '@orbit360/contract';

/** Everything an administrator can do to a cycle, as the rule names it. */
export type CycleAction =
  | 'EDIT'
  | 'ACTIVATE'
  | 'DELETE'
  | 'SEE_COMPLETION'
  | 'CHANGE_END_DATE'
  | 'CLOSE'
  | 'RELEASE_RESULTS'
  | 'WITHDRAW_RESULTS'
  | 'ARCHIVE';

/** What the actions are decided from: a row of the list and a cycle's own page both hold it. */
export type CycleStanding = Pick<
  CycleSummary,
  'status' | 'resultsStatus' | 'resultsComputedAt' | 'resultsReleased'
>;

/**
 * Whether complete results are in place and are not being computed again (contract,
 * `CycleSummary.resultsComputedAt`): the condition of release and of archiving.
 */
export function resultsAreReady(cycle: CycleStanding): boolean {
  return (
    cycle.resultsComputedAt !== null && cycle.resultsStatus !== 'COMPUTING'
  );
}

/**
 * The actions a cycle's state allows, in the order in which they are offered. A screen draws those of them it has built and no other; the
 * server refuses whatever a state does not allow, whatever a screen offers.
 */
export function actionsFor(cycle: CycleStanding): readonly CycleAction[] {
  switch (cycle.status) {
    case 'DRAFT':
      return ['EDIT', 'ACTIVATE', 'DELETE'];
    case 'ACTIVE':
      return ['SEE_COMPLETION', 'CHANGE_END_DATE', 'CLOSE'];
    case 'CLOSED': {
      const ready = resultsAreReady(cycle);
      // A release can be withdrawn whether or not results are ready.
      const release: readonly CycleAction[] = cycle.resultsReleased
        ? ['WITHDRAW_RESULTS']
        : ready
          ? ['RELEASE_RESULTS']
          : [];
      return ready ? [...release, 'ARCHIVE'] : release;
    }
    case 'ARCHIVED':
      return [];
  }
}
