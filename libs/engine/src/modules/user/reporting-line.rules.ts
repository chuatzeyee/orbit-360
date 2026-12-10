/**
 * The reporting line has no loop: following
 * managers upward from any person never arrives back at that person. Pure:
 * the caller reads the line and holds its lock (reporting-line.lock.ts).
 *
 * Whether anyone is active plays no part. A deactivated person keeps their
 * place in the line, so a loop through one is a loop like any other.
 */

/** A person as the walk needs them. */
export interface LinePerson {
  readonly id: string;
  readonly displayName: string;
  readonly managerId: string | null;
}

/**
 * The loop a change of manager would close, or `null` where it closes none.
 * The walk goes upward from the proposed manager; if it reaches the person,
 * the answer is the display names it passed, from the manager named up to the
 * person themselves: "Ben", "Aisha", "Farah" for "Ben already reports to
 * Farah through Aisha", and one name where the manager named is the person.
 *
 * The people already passed are remembered, so that a line already damaged
 * above the manager ends the walk and cannot make it run for ever.
 */
export function loopChain(
  personId: string,
  proposedManagerId: string,
  personOf: (id: string) => LinePerson | undefined,
): readonly string[] | null {
  const passed = new Set<string>();
  const chain: string[] = [];
  let current = personOf(proposedManagerId);
  while (current !== undefined && !passed.has(current.id)) {
    chain.push(current.displayName);
    if (current.id === personId) {
      return chain;
    }
    passed.add(current.id);
    current =
      current.managerId === null ? undefined : personOf(current.managerId);
  }
  return null;
}
