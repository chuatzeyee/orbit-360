import type { RatingCount, RatingScale } from '@orbit360/contract';

/**
 * The arithmetic of a released rating result.
 * Every function takes a list that cannot be empty, so "no answer" can never
 * come out as 0: a caller with nothing to count has no figure to
 * ask for. Nothing is rounded here; rounding is for display.
 */
export type NonEmpty<T> = readonly [T, ...T[]];

export function isNonEmpty<T>(values: readonly T[]): values is NonEmpty<T> {
  return values.length > 0;
}

/** The three numbers that make two scales the same scale. */
export type ScaleRange = Pick<RatingScale, 'min' | 'max' | 'step'>;

/** The sum of the ratings divided by their number, unrounded. */
export function average(ratings: NonEmpty<number>): number {
  return ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length;
}

/** The middle rating, or the average of the two middle ones. */
export function middleValue(ratings: NonEmpty<number>): number {
  const sorted = [...ratings].sort((a, b) => a - b);
  const upper = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[upper - 1] + sorted[upper]) / 2
    : sorted[upper];
}

/** The most common rating, the smallest winning a tie. */
export function mostCommonValue(ratings: NonEmpty<number>): number {
  const counts = new Map<number, number>();
  for (const rating of ratings) {
    counts.set(rating, (counts.get(rating) ?? 0) + 1);
  }
  return [...counts.entries()].reduce((best, entry) =>
    entry[1] > best[1] || (entry[1] === best[1] && entry[0] < best[0])
      ? entry
      : best,
  )[0];
}

/** Every value a rater can give on a scale, lowest first. */
export function scaleValues({ min, max, step }: ScaleRange): number[] {
  if (!(step >= 1)) {
    throw new Error('A rating scale has a step of 1 or more.');
  }
  const values: number[] = [];
  for (let value = min; value <= max; value += step) {
    values.push(value);
  }
  return values;
}

/** How many ratings of each value of the scale were given, nought included. */
export function distributionOver(
  ratings: NonEmpty<number>,
  scale: ScaleRange,
): RatingCount[] {
  return scaleValues(scale).map((value) => ({
    value,
    count: ratings.filter((rating) => rating === value).length,
  }));
}
