import { cannotReachMinimum, isBelowMinimum } from './small-groups';

describe('a group that can never be shown, by raters assigned', () => {
  it.each([
    [2, 3, true],
    [3, 3, false],
    [4, 3, false],
    [1, 3, true],
    [4, 5, true],
  ])(
    '%i assigned against a minimum of %i: %s',
    (assigned, minimum, expected) => {
      expect(cannotReachMinimum(assigned, minimum)).toBe(expected);
    },
  );

  it('a group with nobody assigned is not a finding: there is nothing to withhold', () => {
    expect(cannotReachMinimum(0, 3)).toBe(false);
  });

  it('an identified group has no minimum and is never marked', () => {
    expect(cannotReachMinimum(1, null)).toBe(false);
  });
});

describe('a group below the minimum so far, by assignments submitted', () => {
  it.each([
    [3, 2, 3, true],
    [3, 3, 3, false],
    [4, 4, 3, false],
    [5, 0, 3, true],
  ])(
    '%i assigned and %i submitted against a minimum of %i: %s',
    (assigned, submitted, minimum, expected) => {
      expect(isBelowMinimum(assigned, submitted, minimum)).toBe(expected);
    },
  );

  it('a group with nobody assigned is not marked', () => {
    expect(isBelowMinimum(0, 0, 3)).toBe(false);
  });

  it('an identified group is never marked', () => {
    expect(isBelowMinimum(1, 0, null)).toBe(false);
  });
});
