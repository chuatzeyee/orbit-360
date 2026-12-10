import {
  exactFraction,
  meanOf,
  weightedMeanOf,
  type ExactFraction,
} from '@orbit360/contract';
import type {
  OthersCombination,
  QuestionId,
  QuestionRollUp,
  RaterGroupType,
  RatingCell,
  RatingCount,
} from '@orbit360/contract';

/**
 * The exact arithmetic of the rule, for one set S of rating
 * questions: a group's figure by the roll-up, and the others' figure by the
 * method of combining groups and the roll-up. Every input is a whole-number
 * sum and count of released ratings, so every figure is an exact fraction
 * (step 9). A group or question with no released rating is left out, never
 * counted as nought; a set with none has no figure.
 * Shared by `scoreFigures` and the layout, so that a figure and its text are
 * worked out once, the same way.
 */

/** One rating question of a set, with its weight under `QUESTION_MEAN` (1 at equal weights). */
export interface SetQuestion {
  readonly id: QuestionId;
  readonly cells: readonly RatingCell[];
  readonly weight: number;
}

/** One rater group's released ratings in a set: their sum and number, over how many questions, and each count. */
export interface Tally {
  readonly sum: number;
  readonly count: number;
  readonly questionsCovered: number;
  readonly ratings: readonly RatingCount[];
}

/** A group's released ratings over a set, pooled; `null` where it has none. */
export function tallyOf(
  questions: readonly Pick<SetQuestion, 'cells'>[],
  raterGroupType: RaterGroupType,
): Tally | null {
  const released = questions.flatMap(({ cells }) => {
    const cell = cells.find(
      (candidate) => candidate.raterGroupType === raterGroupType,
    );
    return cell?.outcome === 'RELEASED' ? [cell.distribution] : [];
  });
  const ratings = released.flat();
  const count = ratings.reduce((total, rating) => total + rating.count, 0);
  if (count === 0) {
    return null;
  }
  return {
    sum: ratings.reduce((total, { value, count: n }) => total + value * n, 0),
    count,
    questionsCovered: released.length,
    ratings,
  };
}

const fractionOfTally = (tally: Tally): ExactFraction =>
  exactFraction(tally.sum, tally.count);

/** The weighted mean of the questions' figures, over the questions that have one. */
function meanOverQuestions(
  questions: readonly SetQuestion[],
  figureOf: (question: SetQuestion) => ExactFraction | null,
): ExactFraction | null {
  return weightedMeanOf(
    questions.flatMap((question) => {
      const value = figureOf(question);
      return value === null ? [] : [{ value, weight: question.weight }];
    }),
  );
}

/** One group's figure for a set ("a group's figure"): pooled, or the mean of its question figures. */
export function groupFractionOf(
  questions: readonly SetQuestion[],
  raterGroupType: RaterGroupType,
  rollUp: QuestionRollUp,
): ExactFraction | null {
  if (rollUp === 'QUESTION_MEAN') {
    return meanOverQuestions(questions, (question) =>
      groupFractionOf([question], raterGroupType, 'POOLED'),
    );
  }
  const tally = tallyOf(questions, raterGroupType);
  return tally === null ? null : fractionOfTally(tally);
}

/** The others' figure of pooled tallies by the method: every rating once, or the mean of the groups' figures. */
function combinedOf(
  tallies: readonly Tally[],
  method: OthersCombination,
): ExactFraction | null {
  if (tallies.length === 0) {
    return null;
  }
  if (method === 'GROUP_EQUAL') {
    return meanOf(tallies.map(fractionOfTally));
  }
  if (method !== 'POOLED') {
    throw new RangeError(`The method ${method} is not built`);
  }
  return exactFraction(
    tallies.reduce((total, tally) => total + tally.sum, 0),
    tallies.reduce((total, tally) => total + tally.count, 0),
  );
}

/** The others' figure for one question alone, O(q), by the method. */
export function questionOthersOf(
  question: Pick<SetQuestion, 'cells'>,
  othersGroups: readonly RaterGroupType[],
  method: OthersCombination,
): ExactFraction | null {
  return combinedOf(
    othersGroups.flatMap((type) => tallyOf([question], type) ?? []),
    method,
  );
}

/** The others' figure for a set: by the method over the set, or the weighted mean of O(q). */
export function othersFractionOf(
  questions: readonly SetQuestion[],
  othersGroups: readonly RaterGroupType[],
  method: OthersCombination,
  rollUp: QuestionRollUp,
): ExactFraction | null {
  if (rollUp === 'QUESTION_MEAN') {
    return meanOverQuestions(questions, (question) =>
      questionOthersOf(question, othersGroups, method),
    );
  }
  return combinedOf(
    othersGroups.flatMap((type) => tallyOf(questions, type) ?? []),
    method,
  );
}

/** An exact fraction as a binary number, for the contract's unrounded `average`. */
export const numberOf = (fraction: ExactFraction): number =>
  Number(fraction.numerator) / Number(fraction.denominator);
