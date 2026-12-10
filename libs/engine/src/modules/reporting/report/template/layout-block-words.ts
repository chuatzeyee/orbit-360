import {
  capitalised,
  possessiveOf,
  PRODUCT_WORDS,
  type ReportWords,
} from './layout-labels';

/**
 * The words of the blocks beyond the standard : the one sentence a block says where it has nothing to list,
 * and the label line of a gap. Sentences end
 * with a full stop; label lines do not. None names a withheld group or tells
 * why a figure is absent, so none can depend on a withheld cell. The word
 * "average", never "score", and no ranking.
 */

/** Strengths and areas to develop, in the template's word for others. */
export interface RankedNotes {
  readonly none: string;
  readonly noDifference: string;
  readonly noAreas: string;
  readonly short: string;
}

export function rankedNotes(words: ReportWords = PRODUCT_WORDS): RankedNotes {
  return {
    none: `There is no figure from ${words.others} to list.`,
    noDifference: `The figures from ${words.others} do not differ, so nothing is listed.`,
    noAreas: 'There are not enough figures to list areas to develop.',
    short: 'There are not enough figures that differ to fill both lists.',
  };
}

/** The notes under the product's words. */
export const RANKED_NOTES = rankedNotes();

/** Self and others, where no item has a self-rating to compare. */
export function noSelfRating(words: ReportWords = PRODUCT_WORDS): string {
  return `There is no ${words.selfRating} to compare with ${words.others}.`;
}

export const NO_SELF_RATING = noSelfRating();

/** Question by question, where its filter keeps no question of the survey version. */
export const NO_QUESTION_IN_BLOCK =
  'No question of this survey is in this block.';

/** "Self-rating 4.5 is 1.3 higher than others' average of 3.2": a label line, no full stop, in the template's words. */
export function gapLine(
  self: string,
  size: string,
  selfAbove: boolean,
  others: string,
  words: ReportWords = PRODUCT_WORDS,
): string {
  const way = selfAbove ? 'higher' : 'lower';
  return `${capitalised(words.selfRating)} ${self} is ${size} ${way} than ${possessiveOf(words.others)} average of ${others}`;
}

/** Strengths and areas chosen by band, where figures are shown and none is in a band marked as either. */
export function noBandedFigure(words: ReportWords = PRODUCT_WORDS): string {
  return `No figure from ${words.others} is in a band marked as a strength or an area to develop.`;
}
