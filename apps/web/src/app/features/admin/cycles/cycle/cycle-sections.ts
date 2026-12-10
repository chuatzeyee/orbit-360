import { CYCLE_STATUSES, type CycleStatus } from '@orbit360/contract';

/** Where the cycle screens are mounted. */
export const CYCLES_PATH = '/admin/cycles';

/** One section of a cycle: a page of its own beneath the cycle's address. */
export interface CycleSection {
  readonly label: string;
  /** The child address; empty for the overview. */
  readonly path: string;
  /** The states of a cycle in which the section is shown. */
  readonly states: readonly CycleStatus[];
}

/**
 * The one list of a cycle's sections, which the cycle's frame draws on every page of
 * one cycle. Completion joins it later, for a
 * cycle that is not a draft. Review sessions adds its entry, "Review sessions", in the change that
 * builds its page, and not before.
 */
export const CYCLE_SECTIONS: readonly CycleSection[] = [
  { label: 'Overview', path: '', states: CYCLE_STATUSES },
  { label: 'Reviewees', path: 'reviewees', states: CYCLE_STATUSES },
  { label: 'Assignments', path: 'assignments', states: CYCLE_STATUSES },
];

export function sectionsFor(status: CycleStatus): readonly CycleSection[] {
  return CYCLE_SECTIONS.filter((section) => section.states.includes(status));
}
