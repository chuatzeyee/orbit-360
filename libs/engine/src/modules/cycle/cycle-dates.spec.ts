import type { DateOnly } from '@orbit360/contract';
import {
  fromDateOnly,
  hasPassed,
  isLater,
  toDateOnly,
  todayInProductTime,
} from './cycle-dates';

const day = (text: string) => text as DateOnly;

describe('a cycle date is a calendar date with no time zone', () => {
  // A spec cannot move the process to another time zone (under Jest it sees
  // a copy of the environment, and no file here may read it:).
  // This case is the one to run with TZ set before Jest starts, for example
  // TZ=America/Los_Angeles and TZ=Pacific/Tongatapu: the day holds.
  it('18 Dec 2026 goes to a column value and back as the same day', () => {
    const column = fromDateOnly(day('2026-12-18'));

    expect(column.toISOString()).toBe('2026-12-18T00:00:00.000Z');
    expect(toDateOnly(column)).toBe('2026-12-18');
  });
});

describe('today is the calendar date in product time', () => {
  it('is 30 Nov 2026 at 15:59:59 UTC on 30 Nov and 1 Dec 2026 one second later', () => {
    expect(todayInProductTime(new Date('2026-11-30T15:59:59Z'))).toBe(
      '2026-11-30',
    );
    expect(todayInProductTime(new Date('2026-11-30T16:00:00Z'))).toBe(
      '2026-12-01',
    );
  });

  it('pads a month and a day of one digit', () => {
    expect(todayInProductTime(new Date('2027-01-04T02:00:00Z'))).toBe(
      '2027-01-04',
    );
  });
});

describe('comparing two dates', () => {
  it('an end date is later only when it is a later day', () => {
    expect(isLater(day('2026-12-19'), day('2026-12-18'))).toBe(true);
    expect(isLater(day('2026-12-18'), day('2026-12-18'))).toBe(false);
    expect(isLater(day('2026-12-17'), day('2026-12-18'))).toBe(false);
  });

  it('a date has passed only when it is earlier than today', () => {
    expect(hasPassed(day('2026-11-30'), day('2026-12-01'))).toBe(true);
    expect(hasPassed(day('2026-12-01'), day('2026-12-01'))).toBe(false);
    expect(hasPassed(day('2026-12-02'), day('2026-12-01'))).toBe(false);
  });
});
