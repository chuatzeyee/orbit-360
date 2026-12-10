import type { DecimalPlaces, GapSettings, GapView } from '@orbit360/contract';
import { gapLine } from './layout-block-words';
import { textOfUnits, unitsOf } from './layout-figures';
import { PRODUCT_WORDS, type ReportWords } from './layout-labels';

/**
 * The gap between the self-rating and the others' figure (): self minus others, both as shown,
 * listed when its size is at least the threshold. The comparison is in whole
 * numbers: the threshold is set in tenths, the figures in their last place,
 * so a gap of 0.9 never passes for 1.0 by a binary fraction.
 */

/** Whether `units` of the last place shown is at least `threshold`. */
export function meetsThreshold(
  units: number,
  threshold: number,
  places: DecimalPlaces,
): boolean {
  const tenths = Math.round(threshold * 10);
  return units * 10 >= tenths * 10 ** places;
}

/** The gap of one item, or `null` where it is narrower than the threshold. */
export function gapOf(
  self: string,
  others: string,
  places: DecimalPlaces,
  gap: GapSettings,
  words: ReportWords = PRODUCT_WORDS,
): GapView | null {
  const selfAbove = unitsOf(self, places) - unitsOf(others, places);
  const size = Math.abs(selfAbove);
  if (size === 0 || !meetsThreshold(size, gap.threshold, places)) {
    return null;
  }
  const text = textOfUnits(size, places);
  return {
    direction: selfAbove > 0 ? 'SELF_ABOVE' : 'SELF_BELOW',
    text,
    words: selfAbove > 0 ? gap.selfAboveWords : gap.selfBelowWords,
    line: gapLine(self, text, selfAbove > 0, others, words),
  };
}
