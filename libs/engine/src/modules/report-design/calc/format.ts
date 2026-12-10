import {
  roundFigure,
  roundHalfUp,
  type DecimalPlaces,
  type RatingScale,
} from '@orbit360/contract';
import type { CountIn, FigureIn, Marker } from './released-types';

/**
 * A worked result: text rounded once and exactly, where its mark stands,
 * the words beside it and a whole number to order rows by; or a marker,
 * which has none of those. Nothing is ever rounded from a binary number.
 */
export interface WorkedShown {
  readonly outcome: 'RELEASED';
  readonly text: string;
  /** Where its mark stands on its scale, from 0 to 1; `null` where it has no place on one. */
  readonly at: number | null;
  readonly label: string | null;
  /** The result as a whole number of its last place shown, to rank and sort by; never printed. */
  readonly units: number;
}

export type Worked = WorkedShown | Marker;

export const isShown = (worked: Worked): worked is WorkedShown =>
  worked.outcome === 'RELEASED';

/** A figure as shown, read back as a whole number of its last place: "3.8" at 1 place is 38. */
export function unitsOfText(text: string): number {
  return Number(text.replace('.', '').replace('%', ''));
}

/** Where a figure as shown stands on its scale, from 0 at the lowest value to 1 at the highest. */
export function placeOnScale(
  text: string,
  scale: RatingScale | null,
): number | null {
  if (scale === null) return null;
  const span = scale.max - scale.min;
  if (span <= 0) return 0;
  const share = (Number(text) - scale.min) / span;
  // To four places, so the same figure stands at the same place everywhere.
  return Math.min(1, Math.max(0, Math.round(share * 10000) / 10000));
}

/** A released figure as shown at the places given. */
export function figureShown(
  figure: FigureIn,
  places: DecimalPlaces,
  scale: RatingScale | null,
  label: string | null = null,
): WorkedShown {
  const text = roundFigure(figure.exact, places);
  return {
    outcome: 'RELEASED',
    text,
    at: placeOnScale(text, scale),
    label,
    units: unitsOfText(text),
  };
}

/** A whole number as shown: a count of responses or ratings. It has no place on a scale. */
export function countShown(
  count: number,
  label: string | null = null,
): WorkedShown {
  return {
    outcome: 'RELEASED',
    text: String(count),
    at: null,
    label,
    units: count,
  };
}

/** A whole number of the last place as shown: 2 at 1 place is "0.2". */
export function textOfUnits(units: number, places: DecimalPlaces): string {
  return roundHalfUp(units, 10 ** places, places);
}

/** A share as a percentage, rounded once and exactly from its two whole numbers. */
export function percentShown(
  numerator: number,
  denominator: number,
  places: DecimalPlaces,
  label: string | null = null,
): WorkedShown {
  const text = roundHalfUp(numerator * 100, denominator, places);
  return {
    outcome: 'RELEASED',
    text: `${text}%`,
    at: Math.min(1, Math.max(0, numerator / denominator)),
    label,
    units: unitsOfText(text),
  };
}

/** A count as its share of its total. */
export const shareShown = (
  count: CountIn,
  places: DecimalPlaces,
): WorkedShown => percentShown(count.count, count.total, places);

/** "out of 5": the top of a scale in words, beside a figure on it. */
export const scaleWords = (scale: RatingScale): string => `out of ${scale.max}`;

/**
 * The marker for a result made of several inputs that cannot all be used:
 * withheld where any input is withheld, with the minimum only where every
 * withheld input has the same one; otherwise no answer.
 */
export function markerOf(markers: readonly Marker[]): Marker {
  const withheld = markers.filter(
    (marker): marker is Extract<Marker, { outcome: 'WITHHELD' }> =>
      marker.outcome === 'WITHHELD',
  );
  if (withheld.length === 0) return { outcome: 'NO_ANSWER' };
  const minimums = new Set(withheld.map(({ minimum }) => minimum));
  return {
    outcome: 'WITHHELD',
    minimum: minimums.size === 1 ? withheld[0].minimum : null,
  };
}
