import type { DateOnly } from '@orbit360/contract';

/**
 * The only file of the cycle module that touches a date column or the clock
 * (plan of the cycles feature). A cycle's start and end dates are
 * calendar dates: they have no time and no time zone, and no local time zone
 * is ever consulted for them.
 */

/**
 * The calendar date a `DATE` column holds. The database client returns
 * midnight UTC of the day, so the UTC year, month and day are the date.
 */
export function toDateOnly(column: Date): DateOnly {
  return column.toISOString().slice(0, 10) as DateOnly;
}

/** Midnight UTC of the day, for the database client to write to a `DATE` column. */
export function fromDateOnly(date: DateOnly): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

const PRODUCT_ZONE = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Etc/GMT-8',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * The calendar date in product time at `now`. The moment is passed
 * in, so a test moves it either side of midnight there.
 */
export function todayInProductTime(now: Date): DateOnly {
  const parts = PRODUCT_ZONE.formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((each) => each.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}` as DateOnly;
}

/** Whether `a` is a later day than `b`. Text of the form `YYYY-MM-DD` orders as its dates do. */
export function isLater(a: DateOnly, b: DateOnly): boolean {
  return a > b;
}

/** Whether `date` is earlier than `today`: on the day itself nothing has passed. */
export function hasPassed(date: DateOnly, today: DateOnly): boolean {
  return date < today;
}
