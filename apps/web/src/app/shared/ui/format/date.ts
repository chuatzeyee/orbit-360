// The one place where a date or a time is turned into text.
// A time is always shown in product time: the one fixed clock (UTC+8) the product keeps,
// whatever the device's own. A date without a time is a YYYY-MM-DD string
// from end to end and is never turned into a Date, so no time zone can move it.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NO_BREAK_SPACE = '\u00a0';
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

const productZone = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Etc/GMT-8',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

interface CalendarDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

interface ClockTime {
  readonly hour: string;
  readonly minute: string;
}

type Moment = string | Date | null | undefined;

function daysInMonth(year: number, month: number): number {
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
}

function parseDateOnly(value: string | null | undefined): CalendarDate | null {
  const match = DATE_ONLY.exec(value ?? '');
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  return day >= 1 && day <= daysInMonth(year, month) ? { year, month, day } : null;
}

function productTimeParts(value: Moment): (CalendarDate & ClockTime) | null {
  if (value === null || value === undefined || value === '') return null;
  const moment = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(moment.getTime())) return null;
  const parts = new Map(productZone.formatToParts(moment).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.get('year')),
    month: Number(parts.get('month')),
    day: Number(parts.get('day')),
    hour: parts.get('hour') ?? '',
    minute: parts.get('minute') ?? '',
  };
}

function printDate({ year, month, day }: CalendarDate): string {
  return [day, MONTHS[month - 1], year].join(NO_BREAK_SPACE);
}

/** `26 Nov 2026`: the calendar date in product time of an ISO 8601 time or a Date. */
export function formatDate(value: Moment): string {
  const parts = productTimeParts(value);
  return parts ? printDate(parts) : '';
}

/** `14:30`: the time in product time, on the 24-hour clock. */
export function formatTime(value: Moment): string {
  const parts = productTimeParts(value);
  return parts ? `${parts.hour}:${parts.minute}` : '';
}

/** `26 Nov 2026, 14:30`. */
export function formatDateTime(value: Moment): string {
  const parts = productTimeParts(value);
  return parts ? `${printDate(parts)}, ${parts.hour}:${parts.minute}` : '';
}

/** Whether the value is a real calendar date written as YYYY-MM-DD. */
export function isDateOnly(value: unknown): value is string {
  return typeof value === 'string' && parseDateOnly(value) !== null;
}

/** `4 Dec 2026` from `2026-12-04`, read by its three numbers. */
export function formatDateOnly(value: string | null | undefined): string {
  const parsed = parseDateOnly(value);
  return parsed ? printDate(parsed) : '';
}

function dayNumber({ year, month, day }: CalendarDate): number {
  return Date.UTC(year, month - 1, day) / MS_PER_DAY;
}

/** Whole days from one calendar date to another; negative when the second is earlier. */
export function daysBetween(from: string, to: string): number | null {
  const [a, b] = [parseDateOnly(from), parseDateOnly(to)];
  return a && b ? dayNumber(b) - dayNumber(a) : null;
}

/** Today's calendar date in product time, as YYYY-MM-DD. */
export function todayInProductTime(): string {
  const { year, month, day } = productTimeParts(new Date()) as CalendarDate;
  const two = (n: number) => String(n).padStart(2, '0');
  return `${year}-${two(month)}-${two(day)}`;
}
