import type { RatingScale } from '@orbit360/contract';

// The words a report puts beside its figures. Every figure itself arrives from the
// server as the text to show: nothing here rounds.

/** What stands beside an average: "out of 5", or both ends of a scale that does not start at 1 in whole steps. */
export function scaleWords({ min, max, step }: RatingScale): string {
  return min === 1 && step === 1
    ? `out of ${max}`
    : `on a scale of ${min} to ${max}`;
}

/** The lowest and the highest value of a scale, with the labels the survey version gives them. */
export function scaleEnds({
  min,
  max,
  minLabel,
  maxLabel,
}: RatingScale): string {
  return minLabel && maxLabel
    ? `${min} is ${minLabel}, ${max} is ${maxLabel}.`
    : `The scale runs from ${min} to ${max}.`;
}

const WORDS = [
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
];

/** A number from one to ten as a word; any other in figures. */
export function numberWord(count: number): string {
  return WORDS[count - 1] ?? String(count);
}
