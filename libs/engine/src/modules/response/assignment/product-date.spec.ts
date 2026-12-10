import type { DateOnly } from '@orbit360/contract';
import { dueDateOf, isOverdue, productDate } from './product-date';

const date = (text: string) => text as DateOnly;

describe('the calendar date in product time', () => {
  it('changes at midnight in product time, which is 16:00 in UTC', () => {
    expect(productDate(new Date('2026-12-04T15:59:59.999Z'))).toBe(
      '2026-12-04',
    );
    expect(productDate(new Date('2026-12-04T16:00:00.000Z'))).toBe(
      '2026-12-05',
    );
  });

  it('crosses a month and a year as the calendar does', () => {
    expect(productDate(new Date('2026-12-31T16:00:00.000Z'))).toBe(
      '2027-01-01',
    );
    expect(productDate(new Date('2028-02-28T16:00:00.000Z'))).toBe(
      '2028-02-29',
    );
  });
});

describe('the due date', () => {
  // A spec cannot move the process to another time zone (under Jest it sees
  // a copy of the environment, and no file here may read it:).
  // This case is the one to run with TZ set before Jest starts, for example
  // TZ=Etc/GMT-8 and TZ=America/Los_Angeles: the day holds.
  it('is the date column’s own day, as YYYY-MM-DD', () => {
    // A date column is read as midnight UTC of its day.
    expect(dueDateOf(new Date('2026-12-04T00:00:00.000Z'))).toBe('2026-12-04');
    expect(dueDateOf(new Date('2026-12-11T00:00:00.000Z'))).toBe('2026-12-11');
  });
});

describe('overdue', () => {
  const active = { dueDate: date('2026-12-04'), status: 'ACTIVE' } as const;

  it('from the day after the due date', () => {
    expect(isOverdue(date('2026-12-05'), active, false)).toBe(true);
    expect(isOverdue(date('2026-12-07'), active, false)).toBe(true);
    expect(isOverdue(date('2027-01-01'), active, false)).toBe(true);
  });

  it('not on the due date itself, nor before it', () => {
    expect(isOverdue(date('2026-12-04'), active, false)).toBe(false);
    expect(isOverdue(date('2026-11-30'), active, false)).toBe(false);
  });

  it('never once submitted, whatever the date', () => {
    expect(isOverdue(date('2026-12-25'), active, true)).toBe(false);
  });

  it('only while the cycle is active', () => {
    expect(
      isOverdue(date('2026-12-25'), { ...active, status: 'CLOSED' }, false),
    ).toBe(false);
  });

  it('with the clock either side of midnight in product time', () => {
    const before = productDate(new Date('2026-12-04T15:59:59.999Z'));
    const after = productDate(new Date('2026-12-04T16:00:00.000Z'));

    expect(isOverdue(before, active, false)).toBe(false);
    expect(isOverdue(after, active, false)).toBe(true);
  });
});
