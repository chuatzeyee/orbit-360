import { LONG_NAME, LONGEST_NAME, nameLength } from './name-length';

describe('nameLength', () => {
  it('calls a name that fits one phone line short', () => {
    expect(nameLength('Q4 review')).toBe('short');
    expect(nameLength('x'.repeat(LONG_NAME))).toBe('short');
  });

  it('calls a name past the headline line long, and past the smaller size longest', () => {
    expect(nameLength('Engineering Competencies — Q4 2026')).toBe('long');
    expect(nameLength('x'.repeat(LONGEST_NAME))).toBe('long');
    expect(nameLength('x'.repeat(LONGEST_NAME + 1))).toBe('longest');
  });

  it('does not count the spaces around a name', () => {
    expect(nameLength(`  ${'x'.repeat(LONG_NAME)}  `)).toBe('short');
  });
});
