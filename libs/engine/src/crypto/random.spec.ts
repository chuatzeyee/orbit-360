import { randomInt, randomUuid } from './random';

describe('randomInt', () => {
  it('stays below its bound and reaches every value of a small one', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 500; i += 1) {
      const drawn = randomInt(5);
      expect(Number.isInteger(drawn)).toBe(true);
      expect(drawn).toBeGreaterThanOrEqual(0);
      expect(drawn).toBeLessThan(5);
      seen.add(drawn);
    }
    expect(seen.size).toBe(5);
  });

  it('answers 0 for a bound of 1', () => {
    expect(randomInt(1)).toBe(0);
  });

  it.each([0, -1, 1.5, Number.NaN, 2 ** 32 + 1])('refuses the bound %p', (bound) => {
    expect(() => randomInt(bound)).toThrow(RangeError);
  });
});

describe('randomUuid', () => {
  it('has the form of a version 4 identifier and does not repeat', () => {
    const form = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    const drawn = Array.from({ length: 50 }, randomUuid);
    for (const id of drawn) expect(id).toMatch(form);
    expect(new Set(drawn).size).toBe(50);
  });
});
