import {
  isDateOnly,
  type CycleStatus,
  type DateOnly,
} from '@orbit360/contract';

/** product time keeps one offset from UTC all year: eight hours ahead. */
const PRODUCT_OFFSET_MS = 8 * 60 * 60 * 1000;

/** The UTC year, month and day of a moment, as a date without a time. */
function utcDateOf(moment: Date): DateOnly {
  const date = moment.toISOString().slice(0, 10);
  if (!isDateOnly(date)) {
    throw new Error('The moment names no day of the calendar.');
  }
  return date;
}

/**
 * A date column as the wire's date without a time. The database returns the
 * column as midnight UTC of its day, so the UTC parts are the day itself and
 * no time zone of the process can move it.
 */
export function dueDateOf(column: Date): DateOnly {
  return utcDateOf(column);
}

/** The calendar date in product time at a moment: the "today" of the rule. */
export function productDate(moment: Date): DateOnly {
  return utcDateOf(new Date(moment.getTime() + PRODUCT_OFFSET_MS));
}

/**
 * Overdue: from the day after the due date in product time,
 * while the cycle is active and the work is not yet submitted. Never on the
 * due date itself. Two dates without a time compare correctly as text.
 */
export function isOverdue(
  today: DateOnly,
  cycle: { readonly dueDate: DateOnly; readonly status: CycleStatus },
  isSubmitted: boolean,
): boolean {
  return cycle.status === 'ACTIVE' && !isSubmitted && today > cycle.dueDate;
}
