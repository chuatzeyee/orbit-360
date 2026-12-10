import {
  daysBetween,
  formatDate,
  formatDateOnly,
  formatDateTime,
  formatTime,
  isDateOnly,
  todayInProductTime,
} from './date';

// The parts of a printed date are joined by no-break spaces.
const date = (text: string) => text.replace(/ /g, '\u00a0');

// The device's time zone is the runner's, which Node re-reads when TZ changes.
// The signs of the Etc zones are inverted: Etc/GMT+8 is eight hours behind Greenwich.
const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } })
  .process.env;
const zones = [
  { zone: 'Etc/GMT-8', minutesBehind: -480 },
  { zone: 'Etc/GMT+8', minutesBehind: 480 },
  { zone: 'Etc/GMT-13', minutesBehind: -780 },
];

describe.each(zones)('dates with the device in $zone', ({ zone, minutesBehind }) => {
  const original = env['TZ'];
  beforeAll(() => {
    env['TZ'] = zone;
  });
  afterAll(() => {
    env['TZ'] = original;
  });

  it('runs in the zone it names', () => {
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(minutesBehind);
  });

  it('prints a date as 26 Nov 2026', () => {
    expect(formatDate('2026-11-26T06:30:00.000Z')).toBe(date('26 Nov 2026'));
    expect(formatDate(new Date('2026-11-26T06:30:00.000Z'))).toBe(date('26 Nov 2026'));
  });

  it('prints the day without a leading zero', () => {
    expect(formatDate('2026-12-04T03:00:00.000Z')).toBe(date('4 Dec 2026'));
  });

  it('prints September as Sep', () => {
    expect(formatDate('2026-09-05T03:00:00.000Z')).toBe(date('5 Sep 2026'));
  });

  it('prints a time on the 24-hour clock, in product time', () => {
    expect(formatTime('2026-11-26T06:30:00.000Z')).toBe('14:30');
    expect(formatTime('2026-11-25T16:05:00.000Z')).toBe('00:05');
  });

  it('prints a date and a time together', () => {
    expect(formatDateTime('2026-12-04T06:30:00.000Z')).toBe(`${date('4 Dec 2026')}, 14:30`);
  });

  it("keeps the product's date for a time just after midnight there", () => {
    // 00:05 on 27 Nov in product time is 16:05 on 26 Nov at Greenwich.
    expect(formatDate('2026-11-26T16:05:00.000Z')).toBe(date('27 Nov 2026'));
    expect(formatDateTime('2026-11-26T16:05:00.000Z')).toBe(`${date('27 Nov 2026')}, 00:05`);
  });

  it('prints a date without a time as the same calendar date', () => {
    expect(formatDateOnly('2026-12-04')).toBe(date('4 Dec 2026'));
    expect(formatDateOnly('2026-01-01')).toBe(date('1 Jan 2026'));
    expect(formatDateOnly('2026-12-31')).toBe(date('31 Dec 2026'));
  });

  it('builds no Date from a date without a time', () => {
    const RealDate = globalThis.Date;
    vi.stubGlobal(
      'Date',
      class {
        // Arithmetic on numbers is allowed; building a Date is not.
        static UTC = RealDate.UTC;
        constructor() {
          throw new Error('a Date was built');
        }
      },
    );
    try {
      expect(formatDateOnly('2026-12-04')).toBe(date('4 Dec 2026'));
      expect(daysBetween('2026-11-26', '2026-12-04')).toBe(8);
    } finally {
      vi.stubGlobal('Date', RealDate);
    }
  });

  it('counts whole days between two calendar dates', () => {
    expect(daysBetween('2026-11-26', '2026-12-04')).toBe(8);
    expect(daysBetween('2026-12-04', '2026-11-26')).toBe(-8);
    expect(daysBetween('2026-11-26', '2026-11-26')).toBe(0);
    expect(daysBetween('2024-02-28', '2024-03-01')).toBe(2);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
  });

  it("gives today's calendar date in product time", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-11-26T16:05:00.000Z'));
      expect(todayInProductTime()).toBe('2026-11-27');
      vi.setSystemTime(new Date('2026-11-26T15:59:00.000Z'));
      expect(todayInProductTime()).toBe('2026-11-26');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('dates that are absent or malformed', () => {
  it('prints nothing for an absent value', () => {
    expect(formatDate(null)).toBe('');
    expect(formatDate(undefined)).toBe('');
    expect(formatDate('')).toBe('');
    expect(formatTime(null)).toBe('');
    expect(formatDateTime(undefined)).toBe('');
    expect(formatDateOnly(null)).toBe('');
  });

  it('prints nothing, and never "Invalid Date", for a malformed value', () => {
    expect(formatDate('not a date')).toBe('');
    expect(formatDateTime('2026-13-45T99:00:00Z')).toBe('');
    expect(formatDateOnly('2026-13-01')).toBe('');
    expect(formatDateOnly('2026-02-30')).toBe('');
    expect(formatDateOnly('04/12/2026')).toBe('');
  });

  it('tells a date without a time by its form', () => {
    expect(isDateOnly('2026-12-04')).toBe(true);
    expect(isDateOnly('2026-12-04T00:00:00.000Z')).toBe(false);
    expect(isDateOnly('2026-2-30')).toBe(false);
    expect(isDateOnly('2026-02-30')).toBe(false);
    expect(isDateOnly(null)).toBe(false);
  });

  it('gives no count of days for a malformed date', () => {
    expect(daysBetween('2026-11-26', 'tomorrow')).toBeNull();
  });
});
