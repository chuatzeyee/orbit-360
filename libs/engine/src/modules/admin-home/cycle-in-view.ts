/**
 * Which cycle the home shows.
 * Pure: the service reads the cycle the address names, if it names one, and
 * the choices in the order of the rule, whose first is the cycle the rule
 * would otherwise choose: the active cycle ending soonest, else the newest
 * draft, else the cycle closed most recently.
 */

interface WithStatus {
  readonly name: string;
  readonly status: string;
}

export interface CycleInView<Cycle> {
  /** The cycle to show; `null` where no cycle is left that is not archived. */
  readonly cycle: Cycle | null;
  /** The name of the cycle the address named, where it is archived and is not shown; otherwise `null`. */
  readonly archivedCycleNamed: string | null;
}

/**
 * The cycle named, unless it is archived; otherwise the first choice;
 * otherwise none. A cycle the product does not have is the caller's to
 * refuse before this is asked.
 */
export function cycleInView<Cycle extends WithStatus>(
  named: Cycle | undefined,
  firstChoice: Cycle | undefined,
): CycleInView<Cycle> {
  if (named !== undefined && named.status !== 'ARCHIVED') {
    return { cycle: named, archivedCycleNamed: null };
  }
  return {
    cycle: firstChoice ?? null,
    archivedCycleNamed: named?.name ?? null,
  };
}
