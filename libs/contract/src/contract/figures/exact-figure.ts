/**
 * Orbit 360 shared contract: exact figures and their one rounding.
 *
 * Every combined figure of a report is an exact fraction N / D of whole
 * numbers, never a binary floating-point value, and is rounded once, on the
 * server, by `roundHalfUp`: floor((2 x 10^p x N + D) / (2 x D)) / 10^p, a
 * half rounding up. N is never below nought, because every value of a scale
 * is nought or more. The client draws the text it is sent and
 * rounds nothing again.
 *
 * Whole numbers are `bigint`: a mean of question figures multiplies the
 * counts of every question together, which can pass 2^53. On the wire a
 * fraction is decimal text (`ExactFractionText`), since JSON has no whole
 * number of any size.
 *
 * Pure functions with no dependency, so that the server, its tests and the
 * export share one definition. Each refuses what is not a figure with a
 * `RangeError` rather than return a wrong one.
 */

/** Decimal places a figure is shown to. */
export type DecimalPlaces = 0 | 1 | 2;

/** An exact fraction in lowest terms: `denominator` above nought, `numerator` nought or more. */
export interface ExactFraction {
  readonly numerator: bigint;
  readonly denominator: bigint;
}

/** An exact fraction as it crosses the wire: each whole number as decimal digits. */
export interface ExactFractionText {
  readonly numerator: string;
  readonly denominator: string;
}

/** A whole number as a figure takes it: a `bigint`, or a `number` that is a safe whole number. */
export type WholeNumber = bigint | number;

/** One input of a weighted mean: a figure and its weight, a whole number above nought. */
export interface WeightedFigure {
  readonly value: ExactFraction;
  readonly weight: WholeNumber;
}

const DIGITS = /^\d+$/;

function whole(value: WholeNumber, what: string): bigint {
  if (typeof value === 'bigint') {
    return value;
  }
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${what} must be a whole number; it was ${value}`);
  }
  return BigInt(value);
}

function greatestCommonDivisor(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b;
  while (y !== 0n) {
    [x, y] = [y, x % y];
  }
  return x;
}

/**
 * The fraction N / D in lowest terms. Refuses a denominator of nought or
 * less and a numerator below nought.
 */
export function exactFraction(
  numerator: WholeNumber,
  denominator: WholeNumber,
): ExactFraction {
  const n = whole(numerator, 'A numerator');
  const d = whole(denominator, 'A denominator');
  if (d <= 0n) {
    throw new RangeError(`A denominator must be above nought; it was ${d}`);
  }
  if (n < 0n) {
    throw new RangeError(`A figure cannot be below nought; it was ${n}/${d}`);
  }
  const divisor = greatestCommonDivisor(n, d);
  return { numerator: n / divisor, denominator: d / divisor };
}

/** The exact sum of figures; nought for none. */
export function sumOf(values: readonly ExactFraction[]): ExactFraction {
  return values.reduce(
    (total, value) =>
      exactFraction(
        total.numerator * value.denominator + value.numerator * total.denominator,
        total.denominator * value.denominator,
      ),
    exactFraction(0n, 1n),
  );
}

/**
 * The weighted mean, the sum of w x F over the sum of w; `null` for no input, never nought. Every weight must be a whole
 * number above nought.
 */
export function weightedMeanOf(
  entries: readonly WeightedFigure[],
): ExactFraction | null {
  if (entries.length === 0) {
    return null;
  }
  const weighted = entries.map(({ value, weight }) => {
    const w = whole(weight, 'A weight');
    if (w <= 0n) {
      throw new RangeError(`A weight must be above nought; it was ${w}`);
    }
    return { value: exactFraction(value.numerator * w, value.denominator), w };
  });
  const total = sumOf(weighted.map(({ value }) => value));
  const weights = weighted.reduce((sum, { w }) => sum + w, 0n);
  return exactFraction(total.numerator, total.denominator * weights);
}

/** The mean with every weight 1 (`GROUP_EQUAL`, `QUESTION_MEAN` at equal weights); `null` for no input. */
export function meanOf(values: readonly ExactFraction[]): ExactFraction | null {
  return weightedMeanOf(values.map((value) => ({ value, weight: 1n })));
}

/**
 * A figure as a percentage of its scale's range, (F - lowest) / (highest -
 * lowest) x 100, exactly (`PERCENT_OF_RANGE`). Refuses a scale
 * whose highest value is not above its lowest, and a figure below the lowest.
 */
export function percentOfRange(
  figure: ExactFraction,
  lowest: WholeNumber,
  highest: WholeNumber,
): ExactFraction {
  const low = whole(lowest, 'The lowest value of a scale');
  const high = whole(highest, 'The highest value of a scale');
  if (high <= low) {
    throw new RangeError(`A scale must run upwards; it was ${low} to ${high}`);
  }
  const aboveLowest = figure.numerator - low * figure.denominator;
  if (aboveLowest < 0n) {
    throw new RangeError('A figure cannot be below the lowest value of its scale');
  }
  return exactFraction(aboveLowest * 100n, figure.denominator * (high - low));
}

/**
 * The text of N / D rounded to `places`, a half rounding up:
 * floor((2 x 10^p x N + D) / (2 x D)) / 10^p. Exact for any whole
 * numbers; refuses a denominator of nought or less, a numerator below nought,
 * a number that is not whole, and places other than 0, 1 and 2.
 */
export function roundHalfUp(
  numerator: WholeNumber,
  denominator: WholeNumber,
  places: DecimalPlaces,
): string {
  if (places !== 0 && places !== 1 && places !== 2) {
    throw new RangeError(`Decimal places must be 0, 1 or 2; they were ${places}`);
  }
  const { numerator: n, denominator: d } = exactFraction(numerator, denominator);
  const scale = 10n ** BigInt(places);
  const scaled = (2n * scale * n + d) / (2n * d); // bigint division is floor for values of nought or more
  const units = (scaled / scale).toString();
  if (places === 0) {
    return units;
  }
  const decimals = (scaled % scale).toString().padStart(places, '0');
  return `${units}.${decimals}`;
}

/** The text of an exact fraction rounded to `places`, as `roundHalfUp`. */
export function roundFigure(figure: ExactFraction, places: DecimalPlaces): string {
  return roundHalfUp(figure.numerator, figure.denominator, places);
}

/** An exact fraction as it crosses the wire. */
export function fractionToWire(figure: ExactFraction): ExactFractionText {
  return {
    numerator: figure.numerator.toString(),
    denominator: figure.denominator.toString(),
  };
}

/** An exact fraction read from the wire; refuses anything but decimal digits and a denominator of nought. */
export function fractionFromWire(text: ExactFractionText): ExactFraction {
  if (!DIGITS.test(text.numerator) || !DIGITS.test(text.denominator)) {
    throw new RangeError('An exact fraction is written in decimal digits only');
  }
  return exactFraction(BigInt(text.numerator), BigInt(text.denominator));
}
