import { randomInt } from '../../../crypto/random';

/** A whole number from 0 up to, and not including, `bound`. */
export type Draw = (bound: number) => number;

/** A draw from the operating system's random source. Tests supply their own. */
export const randomDraw: Draw = (bound) => randomInt(bound);

/**
 * A Fisher–Yates shuffle that takes its random draw as an argument. It
 * returns a new list and leaves the one it was given alone.
 */
export function shuffle<T>(items: readonly T[], draw: Draw): T[] {
  const shuffled = [...items];
  for (let last = shuffled.length - 1; last > 0; last -= 1) {
    const chosen = draw(last + 1);
    [shuffled[last], shuffled[chosen]] = [shuffled[chosen], shuffled[last]];
  }
  return shuffled;
}

/**
 * The comments of an anonymous group in the order they are stored in
 *: first put in a fixed order by their text, then shuffled, so
 * that the order depends on the set of comments and the draw and on nothing
 * else: not on who was assigned first or who submitted first.
 */
export function inDrawnOrder(
  comments: readonly string[],
  draw: Draw,
): string[] {
  const fixed = [...comments].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return shuffle(fixed, draw);
}
