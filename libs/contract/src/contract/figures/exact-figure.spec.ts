import {
  exactFraction,
  fractionFromWire,
  fractionToWire,
  meanOf,
  percentOfRange,
  roundFigure,
  roundHalfUp,
  sumOf,
  weightedMeanOf,
} from './exact-figure';

// Every figure is
// an exact fraction N / D of whole numbers, rounded once to p places as
// floor((2 x 10^p x N + D) / (2 x D)) / 10^p, a half rounding up.

/**
 * Today's rounding of a pooled average, from the web client's `formatAverage`, kept here as the oracle that the shared helper must equal
 * for every pooled figure at one place.
 */
function todaysPooledText(sum: number, count: number): string {
  const average = sum / count;
  const wholeSum = Math.round(average * count);
  const tenths = Math.floor((20 * wholeSum + count) / (2 * count));
  return `${Math.floor(tenths / 10)}.${tenths % 10}`;
}

describe('roundHalfUp (T10)', () => {
  it.each([
    // [numerator, denominator, places, text]
    [13, 4, 1, '3.3'], // 3.25: the half rounds up
    [67, 20, 1, '3.4'], // 3.35, which binary floating point holds as 3.34999...
    [15, 4, 1, '3.8'], // 3.75
    [5, 2, 0, '3'], // 2.5
    [25, 8, 2, '3.13'], // 3.125
    [19, 5, 1, '3.8'], // Aisha's overall average, cycle A
    [19, 5, 2, '3.80'], // with two places
    [19, 5, 0, '4'], // with none
    [10, 3, 1, '3.3'], // GROUP_WEIGHTED, the rule's table
    [11, 3, 1, '3.7'], // QUESTION_MEAN with a weight of 2, the rule's table
    [43, 6, 1, '7.2'], // map "Collaboration", the rule's table
    [171, 24, 1, '7.1'], // the same pooled
    [143, 20, 1, '7.2'], // 7.15: the exact half a binary fraction may show as 7.1
    [81, 20, 1, '4.1'], // 4.05, which rounding the binary fraction shows as 4.0
    [0, 7, 1, '0.0'], // nought is a figure where a scale starts at 0
    [7, 7, 2, '1.00'],
    [1, 3, 2, '0.33'],
    [2, 3, 2, '0.67'],
    [1, 200, 2, '0.01'], // 0.005
    [1, 201, 2, '0.00'],
    [199, 20, 0, '10'], // 9.95 at no places
    [1999, 200, 1, '10.0'], // 9.995 carries into the units
  ])('%i / %i to %i places reads %s', (numerator, denominator, places, text) => {
    expect(roundHalfUp(numerator, denominator, places as 0 | 1 | 2)).toBe(text);
  });

  it('works on whole numbers too large for a binary number, without losing a digit', () => {
    const big = 10n ** 30n;
    // (3.25 x 10^30) / 10^30 = 3.25, which rounds to 3.3
    expect(roundHalfUp(325n * big, 100n * big, 1)).toBe('3.3');
    expect(roundHalfUp(2n ** 64n + 1n, 2n ** 64n, 2)).toBe('1.00');
  });

  it('equals today\'s rounding of every pooled average of a 1 to 5 and a 0 to 10 scale up to 60 ratings', () => {
    const mismatches: string[] = [];
    for (const [low, high] of [
      [1, 5],
      [0, 10],
    ]) {
      for (let count = 1; count <= 60; count += 1) {
        for (let sum = low * count; sum <= high * count; sum += 1) {
          const shown = roundHalfUp(sum, count, 1);
          if (shown !== todaysPooledText(sum, count)) {
            mismatches.push(`${sum}/${count}: ${shown}`);
          }
        }
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('refuses what is not a figure: a nought or negative denominator, a negative numerator, a fraction of a number, other places', () => {
    expect(() => roundHalfUp(1, 0, 1)).toThrow(RangeError);
    expect(() => roundHalfUp(1, -2, 1)).toThrow(RangeError);
    expect(() => roundHalfUp(-1, 2, 1)).toThrow(RangeError);
    expect(() => roundHalfUp(1.5, 2, 1)).toThrow(RangeError);
    expect(() => roundHalfUp(1, 2, 3 as 2)).toThrow(RangeError);
  });
});

describe('exact fractions', () => {
  it('keeps a fraction in lowest terms', () => {
    expect(exactFraction(16, 4)).toEqual({ numerator: 4n, denominator: 1n });
    expect(exactFraction(0, 9)).toEqual({ numerator: 0n, denominator: 1n });
  });

  it('works out exactly: (2 x 3 + 1 x 15/4) / 3 = 13/4, shown as 3.3', () => {
    const figure = weightedMeanOf([
      { value: exactFraction(3, 1), weight: 2 },
      { value: exactFraction(15, 4), weight: 1 },
    ]);
    expect(figure).toEqual({ numerator: 13n, denominator: 4n });
    expect(figure && roundFigure(figure, 1)).toBe('3.3');
  });

  it('works out the examples of the rule', () => {
    // GROUP_EQUAL: (3.0 + 4.0) / 2 = 3.5
    expect(meanOf([exactFraction(3, 1), exactFraction(16, 4)])).toEqual(
      exactFraction(7, 2),
    );
    // GROUP_WEIGHTED, manager 2, direct reports 1: 10 / 3
    expect(
      weightedMeanOf([
        { value: exactFraction(3, 1), weight: 2 },
        { value: exactFraction(16, 4), weight: 1 },
      ]),
    ).toEqual(exactFraction(10, 3));
    // POOLED within, GROUP_EQUAL across: (7/2 + 12/3) / 2 = 15/4, shown 3.8
    const across = meanOf([exactFraction(7, 2), exactFraction(12, 3)]);
    expect(across && roundFigure(across, 1)).toBe('3.8');
    // Aisha's 3.8 as a percentage of 1 to 5, no places: 70
    expect(roundFigure(percentOfRange(exactFraction(19, 5), 1, 5), 0)).toBe('70');
  });

  it('adds fractions exactly and gives no mean of nothing', () => {
    expect(sumOf([exactFraction(1, 3), exactFraction(1, 6)])).toEqual(
      exactFraction(1, 2),
    );
    expect(sumOf([])).toEqual(exactFraction(0, 1));
    expect(meanOf([])).toBeNull();
    expect(weightedMeanOf([])).toBeNull();
  });

  it('refuses a weight that is not a whole number above nought', () => {
    expect(() =>
      weightedMeanOf([{ value: exactFraction(1, 1), weight: 0 }]),
    ).toThrow(RangeError);
    expect(() =>
      weightedMeanOf([{ value: exactFraction(1, 1), weight: 1.5 }]),
    ).toThrow(RangeError);
  });

  it('refuses a range that is not a range, and a figure below its lowest value', () => {
    expect(() => percentOfRange(exactFraction(3, 1), 5, 5)).toThrow(RangeError);
    expect(() => percentOfRange(exactFraction(0, 1), 1, 5)).toThrow(RangeError);
  });

  it('crosses the wire as decimal text, since JSON has no whole number of any size', () => {
    const figure = exactFraction(10n ** 40n + 1n, 3n);
    const wire = fractionToWire(figure);
    expect(wire).toEqual({
      numerator: '10000000000000000000000000000000000000001',
      denominator: '3',
    });
    expect(fractionFromWire(wire)).toEqual(figure);
    expect(() =>
      fractionFromWire({ numerator: '1.5', denominator: '2' }),
    ).toThrow(RangeError);
    expect(() =>
      fractionFromWire({ numerator: '1', denominator: '0' }),
    ).toThrow(RangeError);
  });
});
