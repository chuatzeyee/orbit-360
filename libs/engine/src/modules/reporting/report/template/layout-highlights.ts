import type {
  DecimalPlaces,
  FigureItemKind,
  GapSettings,
  HighlightView,
} from '@orbit360/contract';
import { unitsOf } from './layout-figures';
import {
  highestSentence,
  lowestSentence,
  selfAboveSentence,
  selfBelowSentence,
} from './layout-words';
import { PRODUCT_WORDS, type ReportWords } from './layout-labels';

/**
 * The highlights: today's `highlights()` of the
 * web client, moved to the server. Every comparison is made on the figures
 * as shown, as whole numbers of the last place shown, so that
 * no binary fraction decides one.
 */

/** An item with a shown others' figure, in its defined order; `self` its shown self-rating, if any. */
export interface RatedItem {
  readonly itemKind: FigureItemKind;
  readonly key: string;
  readonly name: string;
  readonly others: string;
  readonly self: string | null;
}

export interface HighlightSettings {
  readonly gap: GapSettings;
  readonly places: DecimalPlaces;
  /** What the items are called in a sentence: "categories". */
  readonly plural: string;
  /** The template's words for self and others; the product's where absent. */
  readonly words?: ReportWords;
}

interface Measured {
  readonly item: RatedItem;
  readonly others: number;
  readonly self: number | null;
}

/** The item with the widest gap at or above the threshold in one direction, the first in the defined order among equal gaps. */
function widestGap(
  items: readonly Measured[],
  sign: 1 | -1,
  threshold: number,
): Measured | null {
  return items.reduce<{ best: Measured | null; gap: number }>(
    (found, entry) => {
      if (entry.self === null) {
        return found;
      }
      const gap = sign * (entry.others - entry.self);
      return gap >= threshold && (found.best === null || gap > found.gap)
        ? { best: entry, gap }
        : found;
    },
    { best: null, gap: 0 },
  ).best;
}

const viewOf = (
  kind: HighlightView['kind'],
  { item }: Measured,
  sentence: string,
): HighlightView => ({
  kind,
  itemKind: item.itemKind,
  key: item.key,
  name: item.name,
  sentence,
});

/** The highest and the lowest item, where there are two or more and they differ. */
function extremesOf(
  measured: readonly Measured[],
  plural: string,
  words: ReportWords,
): HighlightView[] {
  // Highest first, keeping the defined order among equal figures (a stable sort).
  const ordered = [...measured].sort((a, b) => b.others - a.others);
  const top = ordered[0];
  const bottom = ordered[ordered.length - 1];
  const count = measured.length;
  return count > 1 && top.others > bottom.others
    ? [
        viewOf(
          'HIGHEST',
          top,
          highestSentence(top.item.others, count, plural, words),
        ),
        viewOf(
          'LOWEST',
          bottom,
          lowestSentence(bottom.item.others, count, plural, words),
        ),
      ]
    : [];
}

/** The hidden strength and the blind spot: the widest gap each way at or above the threshold. */
function gapsOf(
  measured: readonly Measured[],
  gap: GapSettings,
  places: DecimalPlaces,
  words: ReportWords,
): HighlightView[] {
  const threshold = Math.round(gap.threshold * 10 ** places);
  const hidden = widestGap(measured, 1, threshold);
  const blind = widestGap(measured, -1, threshold);
  return [
    ...(hidden
      ? [
          viewOf(
            'HIDDEN_STRENGTH',
            hidden,
            selfBelowSentence(
              hidden.item.others,
              hidden.item.self ?? '',
              gap.selfBelowWords,
              words,
            ),
          ),
        ]
      : []),
    ...(blind
      ? [
          viewOf(
            'BLIND_SPOT',
            blind,
            selfAboveSentence(
              blind.item.others,
              blind.item.self ?? '',
              gap.selfAboveWords,
              words,
            ),
          ),
        ]
      : []),
  ];
}

export function highlightsOf(
  items: readonly RatedItem[],
  settings: HighlightSettings,
): HighlightView[] {
  const { gap, places, plural } = settings;
  const words = settings.words ?? PRODUCT_WORDS;
  const measured = items.map(
    (item): Measured => ({
      item,
      others: unitsOf(item.others, places),
      self: item.self === null ? null : unitsOf(item.self, places),
    }),
  );
  if (measured.length === 0) {
    return [];
  }
  return [
    ...extremesOf(measured, plural, words),
    ...gapsOf(measured, gap, places, words),
  ];
}
