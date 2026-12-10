import { greeting, longDate } from './greeting';

describe('the greeting of the home', () => {
  it('greets by the hour in product time when the figures were read, whatever the device', () => {
    // 02:15 UTC is 10:15 in product time; 06:00 UTC is 14:00; 11:00 UTC is 19:00.
    expect(greeting('2026-11-26T02:15:00.000Z', 'Barnaby Quillfeather')).toBe(
      'Good morning, Barnaby Quillfeather',
    );
    expect(greeting('2026-11-26T06:00:00.000Z', 'Barnaby Quillfeather')).toBe(
      'Good afternoon, Barnaby Quillfeather',
    );
    expect(greeting('2026-11-26T11:00:00.000Z', 'Barnaby Quillfeather')).toBe(
      'Good evening, Barnaby Quillfeather',
    );
  });

  it('uses the display name as it is stored, title and all, and no name where none is known', () => {
    expect(greeting('2026-11-26T02:15:00.000Z', 'Dr Lev Hale Sorrel')).toBe(
      'Good morning, Dr Lev Hale Sorrel',
    );
    expect(greeting('2026-11-26T02:15:00.000Z', null)).toBe('Good morning');
  });

  it('says hello where the time cannot be read', () => {
    expect(greeting('not a time', 'Barnaby Quillfeather')).toBe(
      'Hello, Barnaby Quillfeather',
    );
  });

  it('writes the date with its weekday, read by its three numbers', () => {
    expect(longDate('2026-11-27')).toBe('Friday 27 November 2026');
    expect(longDate('2026-02-01')).toBe('Sunday 1 February 2026');
    expect(longDate('27/11/2026')).toBe('');
  });
});
