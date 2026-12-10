import type { LandingEntry, LandingPage, RaterCycle } from '@orbit360/contract';
import { formatDateOnly } from '../../../shared/ui';
import { countWord } from '../stand-ins/words';

/** What the sentence, the list and the confirmation page need of an entry, whichever kind it is. */
export interface EntryFacts {
  readonly cycle: RaterCycle;
  /** Not yet submitted; for a review session, until every member is. */
  readonly isToDo: boolean;
  readonly isOverdue: boolean;
  /** The minimum of each anonymous rater group the entry's feedback is given in. */
  readonly minimums: readonly number[];
}

function given(minimums: readonly (number | null)[]): readonly number[] {
  return minimums.filter((minimum) => minimum !== null);
}

/** The one place the two kinds of entry are told apart for counting. A third kind fails the type-check here. */
export function factsOf(entry: LandingEntry): EntryFacts {
  switch (entry.kind) {
    case 'ASSIGNMENT':
      return {
        cycle: entry.assignment.cycle,
        isToDo: entry.assignment.status !== 'SUBMITTED',
        isOverdue: entry.assignment.isOverdue,
        minimums: given([entry.assignment.anonymity.minimum]),
      };
    case 'REVIEW_SESSION':
      return {
        cycle: entry.reviewSession.cycle,
        isToDo: entry.reviewSession.state !== 'SUBMITTED',
        isOverdue: entry.reviewSession.isOverdue,
        minimums: given(
          entry.reviewSession.members.map((member) => member.anonymity.minimum),
        ),
      };
  }
}

/** The entries of active cycles: what is asked of the person now. */
export function activeEntries(page: LandingPage): readonly LandingEntry[] {
  return page.items.filter((entry) => factsOf(entry).cycle.status === 'ACTIVE');
}

/** The "things" of the opening sentence: the entries of active cycles still to do, in the server's order. */
export function stillToDo(page: LandingPage): readonly LandingEntry[] {
  return activeEntries(page).filter((entry) => factsOf(entry).isToDo);
}

/**
 * The opening sentence of My surveys: a pure function of the answer of
 * the route, by the first condition of the rule that holds. Its figure is counted from
 * the same list that is drawn beneath it, so the two cannot disagree; and whether
 * anything is overdue is the server's word, never the device's clock.
 */
export function landingSentence(page: LandingPage): string {
  if (activeEntries(page).length === 0) {
    return 'Nothing needs your feedback right now.';
  }
  const toDo = stillToDo(page).map(factsOf);
  if (toDo.length === 0) {
    return 'You have submitted everything asked of you.';
  }
  const earliest = toDo.reduce((a, b) =>
    b.cycle.dueDate < a.cycle.dueDate ? b : a,
  );
  const first = formatDateOnly(earliest.cycle.dueDate);
  if (earliest.isOverdue) {
    const due = toDo.filter(
      (entry) => entry.cycle.dueDate === earliest.cycle.dueDate,
    ).length;
    return due === 1
      ? `One thing was due ${first}. You can still submit it.`
      : `${countWord(due)} things were due ${first}. You can still submit them.`;
  }
  if (toDo.length === 1) {
    return `One thing needs your feedback by ${first}.`;
  }
  const things = `${countWord(toDo.length)} things need your feedback`;
  return toDo.every((entry) => entry.cycle.dueDate === earliest.cycle.dueDate)
    ? `${things} by ${first}.`
    : `${things}. The first is due ${first}.`;
}
