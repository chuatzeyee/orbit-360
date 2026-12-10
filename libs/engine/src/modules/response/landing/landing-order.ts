import type { LandingEntry } from '@orbit360/contract';

/** What the order reads of an entry, of either kind. */
interface OrderKey {
  readonly isStillToDo: boolean;
  readonly dueDate: string;
  readonly cycleName: string;
  readonly isSelfAssessment: boolean;
  readonly rateeName: string;
  readonly submittedAt: string;
  readonly id: string;
}

/**
 * A review session is still to do until every member is submitted; it
 * stands under the display name of the ratee in its first position and,
 * once complete, by the time of its last submission.
 */
function keyOf(entry: LandingEntry): OrderKey {
  if (entry.kind === 'ASSIGNMENT') {
    const { assignment } = entry;
    return {
      isStillToDo: assignment.status !== 'SUBMITTED',
      dueDate: assignment.cycle.dueDate,
      cycleName: assignment.cycle.name,
      isSelfAssessment: assignment.raterGroupType === 'SELF',
      rateeName: assignment.ratee.displayName,
      submittedAt: assignment.submittedAt ?? '',
      id: assignment.id,
    };
  }
  const { reviewSession } = entry;
  return {
    isStillToDo: reviewSession.state !== 'SUBMITTED',
    dueDate: reviewSession.cycle.dueDate,
    cycleName: reviewSession.cycle.name,
    isSelfAssessment: false,
    // The members are in the order of their positions.
    rateeName: reviewSession.members[0]?.ratee.displayName ?? '',
    submittedAt: reviewSession.lastSubmittedAt ?? '',
    id: reviewSession.id,
  };
}

const names = new Intl.Collator('en');

/** Dates, moments and identifiers in their wire forms compare correctly as text. */
const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function compare(a: OrderKey, b: OrderKey): number {
  if (a.isStillToDo !== b.isStillToDo) {
    return a.isStillToDo ? -1 : 1;
  }
  if (!a.isStillToDo) {
    return byText(b.submittedAt, a.submittedAt) || byText(a.id, b.id);
  }
  return (
    byText(a.dueDate, b.dueDate) ||
    names.compare(a.cycleName, b.cycleName) ||
    Number(b.isSelfAssessment) - Number(a.isSelfAssessment) ||
    names.compare(a.rateeName, b.rateeName) ||
    byText(a.id, b.id)
  );
}

/**
 * The entries of active cycles in the order of the rule, as a new
 * list: those still to do first, the earliest due date first, then the
 * cycle's name, the self-assessment, the ratee's display name and the
 * identifier; then the submitted ones, most recently submitted first. What
 * was submitted in closed cycles is listed after them.
 */
export function inLandingOrder(
  entries: readonly LandingEntry[],
): LandingEntry[] {
  return entries
    .map((entry) => ({ entry, key: keyOf(entry) }))
    .sort((a, b) => compare(a.key, b.key))
    .map(({ entry }) => entry);
}
