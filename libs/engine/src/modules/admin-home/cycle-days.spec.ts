import type { DateOnly } from '@orbit360/contract';
import { cycleDays, paceOf } from './cycle-days';

const date = (value: string) => value as DateOnly;

/** The worked cycle of the administration feature: 9 Nov to 4 Dec 2026. */
const START = date('2026-11-09');
const END = date('2026-12-04');

describe('the days of a cycle', () => {
  it('9 Nov to 4 Dec 2026 read on 26 Nov is day 18 of 26, eight days left, 69 per cent gone', () => {
    expect(cycleDays(START, END, date('2026-11-26'))).toEqual({
      lengthDays: 26,
      dayOfCycle: 18,
      daysLeft: 8,
      timeGonePercent: 69,
    });
  });

  it.each([
    [
      'the day before the end date: one day left',
      '2026-12-03',
      25,
      1,
      96,
    ],
    [
      'the end date: nought days left, all the time gone',
      '2026-12-04',
      26,
      0,
      100,
    ],
    [
      'three days past: minus three, and never above 100',
      '2026-12-07',
      29,
      -3,
      100,
    ],
    ['the first day', '2026-11-09', 1, 25, 4],
    [
      'the day before it starts: day nought, no time gone',
      '2026-11-08',
      0,
      26,
      0,
    ],
    [
      'a week before it starts: below day 1, and never below 0',
      '2026-11-02',
      -6,
      32,
      0,
    ],
  ])('%s', (_case, today, dayOfCycle, daysLeft, timeGonePercent) => {
    expect(cycleDays(START, END, date(today))).toEqual({
      lengthDays: 26,
      dayOfCycle,
      daysLeft,
      timeGonePercent,
    });
  });

  it('a cycle that starts and ends on the same day is day 1 of 1, and that day is the last', () => {
    expect(
      cycleDays(date('2026-11-26'), date('2026-11-26'), date('2026-11-26')),
    ).toEqual({
      lengthDays: 1,
      dayOfCycle: 1,
      daysLeft: 0,
      timeGonePercent: 100,
    });
  });

  it('counts calendar days across the end of a month, a leap day and a year', () => {
    expect(
      cycleDays(date('2028-02-20'), date('2028-03-10'), date('2028-03-01')),
    ).toMatchObject({ lengthDays: 20, dayOfCycle: 11, daysLeft: 9 });
    expect(
      cycleDays(date('2026-12-20'), date('2027-01-10'), date('2027-01-01')),
    ).toMatchObject({ lengthDays: 22, dayOfCycle: 13, daysLeft: 9 });
  });

  // A spec cannot move the process to another time zone (under Jest it sees
  // a copy of the environment, and no file here may read it:).
  // This case is the one to run with TZ set before Jest starts, for example
  // TZ=America/Los_Angeles and TZ=Pacific/Kiritimati: the answers hold.
  it('the answers are counted in calendar days, with no time of day and no time zone in them', () => {
    expect(cycleDays(START, END, date('2026-11-26'))).toEqual({
      lengthDays: 26,
      dayOfCycle: 18,
      daysLeft: 8,
      timeGonePercent: 69,
    });
  });
});

describe('the pace of a cycle against the calendar', () => {
  const day18 = cycleDays(START, END, date('2026-11-26'));

  it.each([
    ['63 against 69 is a little behind', 63, 'A_LITTLE_BEHIND'],
    ['73 against 69 is keeping pace', 73, 'KEEPING_PACE'],
    ['52 against 69 is well behind', 52, 'WELL_BEHIND'],
    ['level with the calendar is keeping pace', 69, 'KEEPING_PACE'],
    ['one point below is a little behind', 68, 'A_LITTLE_BEHIND'],
    ['nine points below is still a little behind', 60, 'A_LITTLE_BEHIND'],
    ['ten points below is well behind', 59, 'WELL_BEHIND'],
    ['nothing in is well behind', 0, 'WELL_BEHIND'],
    ['everything in is keeping pace', 100, 'KEEPING_PACE'],
  ])('%s', (_case, percentComplete, pace) => {
    expect(paceOf(percentComplete, day18)).toBe(pace);
  });

  it('no comparison is made before day 1', () => {
    expect(paceOf(0, cycleDays(START, END, date('2026-11-08')))).toBeNull();
    expect(paceOf(40, cycleDays(START, END, date('2026-11-01')))).toBeNull();
  });

  it('no comparison is made where there are no assignments, and so no percentage', () => {
    expect(paceOf(null, day18)).toBeNull();
  });

  it('after the end date the time gone stays at 100, so anything short of everything is behind', () => {
    const past = cycleDays(START, END, date('2026-12-07'));

    expect(paceOf(100, past)).toBe('KEEPING_PACE');
    expect(paceOf(95, past)).toBe('A_LITTLE_BEHIND');
    expect(paceOf(90, past)).toBe('WELL_BEHIND');
  });
});
