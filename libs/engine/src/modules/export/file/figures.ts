import type { DecimalPlaces } from '@orbit360/contract';

/**
 * How a figure, a scale, a spread and a moment are written into a file. Numbers never pass through the
 * machine's locale: the decimal mark is always a full stop.
 */

/**
 * A figure to the one decimal place a report shows, half away from nought.
 * An average is a sum of whole ratings over their count, so a tie such as
 * 1.15 is real; the small allowance undoes the binary form that would
 * otherwise round it down.
 */
export function oneDecimal(value: number): number {
  return toPlaces(value, 1);
}

/**
 * A figure to `places` decimal places, half away from nought. A file's
 * Average is already rounded by the server at the template's places,
 * so this changes nothing of it; it is here so that both
 * formats hold the same value whatever they are given.
 */
export function toPlaces(value: number, places: DecimalPlaces): number {
  const scale = 10 ** places;
  return (
    (Math.sign(value) * Math.round(Math.abs(value) * scale + 1e-9)) / scale
  );
}

/** A figure as text at `places`, with a full stop: "3.80", "4". */
export function figureText(value: number, places: DecimalPlaces): string {
  return toPlaces(value, places).toFixed(places);
}

/** The lowest and the highest value of a rating scale: "1 to 5". */
export function scaleInWords(scale: {
  readonly min: number;
  readonly max: number;
}): string {
  return `${scale.min} to ${scale.max}`;
}

/** A spread: each value or option with its number, "1: 0; 2: 1", in the order given. */
export function spreadInWords(
  counts: ReadonlyArray<readonly [label: string, count: number]>,
): string {
  return counts.map(([label, count]) => `${label}: ${count}`).join('; ');
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** product time keeps one offset from Greenwich all year, so its clock is plain arithmetic. */
const PRODUCT_OFFSET_MS = 8 * 60 * 60 * 1000;

export interface ProductTimeParts {
  readonly year: number;
  /** The month as its three letters: "Nov". */
  readonly month: string;
  readonly day: number;
  /** Two digits, on the 24-hour clock. */
  readonly hour: string;
  readonly minute: string;
}

/** The date and the time in product time of a moment. */
export function productTimeParts(moment: Date): ProductTimeParts {
  const there = new Date(moment.getTime() + PRODUCT_OFFSET_MS);
  const two = (value: number) => String(value).padStart(2, '0');
  return {
    year: there.getUTCFullYear(),
    month: MONTHS[there.getUTCMonth()],
    day: there.getUTCDate(),
    hour: two(there.getUTCHours()),
    minute: two(there.getUTCMinutes()),
  };
}

/**
 * "26 Nov 2026, 14:30": the product's format, as the web client's
 * `formatDateTime` writes it. A copy, with a test of the same cases, until
 * the two applications share a place for words. In a file the parts are joined by plain spaces.
 */
export function momentInWords(moment: Date): string {
  const { year, month, day, hour, minute } = productTimeParts(moment);
  return `${day} ${month} ${year}, ${hour}:${minute}`;
}
