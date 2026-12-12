import { dayWord, daysBetween } from './cycle-step.component';
import { codeOf } from './people-step.component';

describe('what the steps of the set-up work out', () => {
  it('proposes a code from a name: its initials, or its first letters, made unique', () => {
    expect(codeOf('Client Advisory', [])).toBe('CA');
    expect(codeOf('Advisory', [])).toBe('ADVI');
    expect(codeOf('Advisory', ['advi'])).toBe('ADVI2');
    expect(codeOf('Advisory', ['ADVI', 'ADVI2'])).toBe('ADVI3');
    expect(codeOf('  ', [])).toBe('UNIT');
    expect(codeOf('R&D / Labs', [])).toBe('RL');
  });

  it('counts the whole days between two dates, and none where there are none', () => {
    expect(daysBetween('2026-12-12', '2027-01-09')).toBe(28);
    expect(daysBetween('2026-12-12', '2026-12-12')).toBe(0);
    expect(daysBetween('2026-12-12', '2026-12-01')).toBe(0);
    expect(daysBetween('', '2026-12-01')).toBe(0);
  });

  it('writes a date as a day and a month', () => {
    expect(dayWord('2026-12-12')).toBe('12 Dec');
    expect(dayWord('')).toBe('');
  });
});
