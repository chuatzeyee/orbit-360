import { AppDatePipe } from './date.pipe';

const date = (text: string) => text.replace(/ /g, '\u00a0');

describe('appDate pipe', () => {
  const pipe = new AppDatePipe();
  const moment = '2026-11-26T06:30:00.000Z';

  it('prints a time as its date in product time unless asked otherwise', () => {
    expect(pipe.transform(moment)).toBe(date('26 Nov 2026'));
    expect(pipe.transform(moment, 'date')).toBe(date('26 Nov 2026'));
  });

  it('prints the time, or the date and the time', () => {
    expect(pipe.transform(moment, 'time')).toBe('14:30');
    expect(pipe.transform(moment, 'dateTime')).toBe(`${date('26 Nov 2026')}, 14:30`);
  });

  it('always treats a YYYY-MM-DD value as a date without a time', () => {
    expect(pipe.transform('2026-12-04')).toBe(date('4 Dec 2026'));
    expect(pipe.transform('2026-12-04', 'dateTime')).toBe(date('4 Dec 2026'));
    expect(pipe.transform('2026-12-04', 'time')).toBe(date('4 Dec 2026'));
  });

  it('prints nothing for an absent value', () => {
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform(undefined, 'dateTime')).toBe('');
  });
});
