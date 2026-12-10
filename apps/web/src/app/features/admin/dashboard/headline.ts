import type { ActiveCycleHome, AdminHome } from '@orbit360/contract';
import { formatDate, formatDateOnly } from '../../../shared/ui';
import { HEADLINE, STATUS_LINE } from './dashboard-words';

// The opening words of the administrators' home, as pure functions of the answer of
// Every number is the server's: nothing is counted, rounded or compared
// here, and nothing is taken from the device's clock.

/** An active cycle: by whether every response is in, then by the days left. */
function activeHeadline({ completion, daysLeft }: ActiveCycleHome): string {
  const { submittedCount, totalCount } = completion;
  if (totalCount > 0 && submittedCount === totalCount) {
    return HEADLINE.allIn(totalCount);
  }
  if (daysLeft >= 2) {
    return HEADLINE.daysLeft(daysLeft, submittedCount, totalCount);
  }
  if (daysLeft === 1) {
    return HEADLINE.oneDayLeft(submittedCount, totalCount);
  }
  return daysLeft === 0
    ? HEADLINE.lastDay(submittedCount, totalCount)
    : HEADLINE.endPassed(submittedCount, totalCount);
}

/** The headline: one of the closed set of the rule, by the cycle in view. */
export function headline({ view, cycleCounts }: AdminHome): string {
  if (view === null) {
    // No cycle is left that is not archived; the counts tell "none now" from "none ever".
    return cycleCounts.archivedCount > 0
      ? HEADLINE.noneActive
      : HEADLINE.noneEver;
  }
  switch (view.status) {
    case 'ACTIVE':
      return activeHeadline(view);
    case 'DRAFT':
      return cycleCounts.activeCount > 0
        ? HEADLINE.draftBesideActive(view.cycle.name)
        : HEADLINE.draft(view.cycle.name);
    case 'CLOSED':
      return HEADLINE.closed(
        view.cycle.name,
        formatDate(view.closedAt),
        view.submittedCount,
        view.totalCount,
      );
  }
}

/** Where an active cycle stands in its days: "Active, day 18 of 26". */
export function statusLine(view: ActiveCycleHome): string {
  if (view.dayOfCycle < 1) {
    return STATUS_LINE.startsOn(formatDateOnly(view.cycle.startDate));
  }
  return view.daysLeft < 0
    ? STATUS_LINE.ended(-view.daysLeft)
    : STATUS_LINE.day(view.dayOfCycle, view.lengthDays);
}

