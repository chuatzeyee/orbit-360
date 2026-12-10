import type { CyclePace, DateOnly } from '@orbit360/contract';

/**
 * Where a cycle stands against the calendar (). Pure arithmetic on calendar dates: no clock and no
 * time zone is read here, so the answers are the same wherever the process
 * runs. "Today" is given: the calendar date in product time at the moment of the
 * request.
 */

const MS_IN_A_DAY = 24 * 60 * 60 * 1000;

/** A calendar date as a count of days, so that two dates subtract. Its parts are read as numbers: no local time is involved. */
function dayNumber(date: DateOnly): number {
  const [year, month, day] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / MS_IN_A_DAY;
}

export interface CycleDays {
  /** The end date minus the start date, plus 1. */
  readonly lengthDays: number;
  /** Today minus the start date, plus 1: below 1 before the cycle starts, above the length once the end date has passed. */
  readonly dayOfCycle: number;
  /** The end date minus today: nought on the last day, negative once it has passed. */
  readonly daysLeft: number;
  /** The day of the cycle as a percentage of its length, to the nearest whole number, never below 0 or above 100. */
  readonly timeGonePercent: number;
}

export function cycleDays(
  startDate: DateOnly,
  endDate: DateOnly,
  today: DateOnly,
): CycleDays {
  const lengthDays = dayNumber(endDate) - dayNumber(startDate) + 1;
  const dayOfCycle = dayNumber(today) - dayNumber(startDate) + 1;
  const gone = Math.round((dayOfCycle / lengthDays) * 100);
  return {
    lengthDays,
    dayOfCycle,
    daysLeft: dayNumber(endDate) - dayNumber(today),
    timeGonePercent: Math.min(100, Math.max(0, gone)),
  };
}

/** Below the time gone by this many points or more is "well behind". */
const WELL_BEHIND_FROM = 10;

/**
 * The percentage complete compared with the time gone, both as shown.
 * `null`, for no comparison, before day 1 and where there are no assignments
 * and so no percentage.
 */
export function paceOf(
  percentComplete: number | null,
  { dayOfCycle, timeGonePercent }: CycleDays,
): CyclePace | null {
  if (percentComplete === null || dayOfCycle < 1) {
    return null;
  }
  const behindBy = timeGonePercent - percentComplete;
  if (behindBy <= 0) {
    return 'KEEPING_PACE';
  }
  return behindBy < WELL_BEHIND_FROM ? 'A_LITTLE_BEHIND' : 'WELL_BEHIND';
}
