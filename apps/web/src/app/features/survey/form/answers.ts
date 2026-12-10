import {
  MAX_COMMENT_LENGTH,
  type Answer,
  type AnswerChange,
  type OptionId,
  type QuestionId,
  type RatingScale,
  type SurveyQuestion,
} from '@orbit360/contract';

/**
 * The answer to one question as the page holds it: the contract's `AnswerChange`
 * without its question, so that what is on screen is already what a save states.
 * At most one of the three parts is set.
 */
export type AnswerValue = Omit<AnswerChange, 'questionId'>;

/** A question that has no answer. Never a placeholder that could be taken for one. */
export const NO_ANSWER: AnswerValue = Object.freeze({
  numericValue: null,
  textValue: null,
  selectedOptionIds: null,
});

export function rating(value: number): AnswerValue {
  return { ...NO_ANSWER, numericValue: value };
}

/** A comment, exactly as entered. An empty box is no answer. */
export function comment(text: string): AnswerValue {
  return text === '' ? NO_ANSWER : { ...NO_ANSWER, textValue: text };
}

/** The chosen options; a single choice is a list of one. None chosen is no answer. */
export function options(chosen: readonly OptionId[]): AnswerValue {
  return chosen.length === 0
    ? NO_ANSWER
    : { ...NO_ANSWER, selectedOptionIds: chosen };
}

/** A stored answer, as the page holds it. */
export function valueOf(answer: Answer): AnswerValue {
  return {
    numericValue: answer.numericValue,
    textValue: answer.textValue,
    selectedOptionIds: answer.selectedOptionIds,
  };
}

/** What a save states for one question: the value now on the form, or that there is none. */
export function changeOf(
  questionId: QuestionId,
  value: AnswerValue,
): AnswerChange {
  return { questionId, ...value };
}

export function sameValue(a: AnswerValue, b: AnswerValue): boolean {
  return (
    a.numericValue === b.numericValue &&
    a.textValue === b.textValue &&
    sameList(a.selectedOptionIds, b.selectedOptionIds)
  );
}

function sameList(
  a: readonly OptionId[] | null,
  b: readonly OptionId[] | null,
): boolean {
  if (a === null || b === null) {
    return a === b;
  }
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/**
 * The rule, applied to what is on screen: a value on the scale
 * for a rating, the question's own options for a multiple-choice question, text
 * that is not blank for a text question. The server applies the same rule to what
 * is stored, and its decision is the one that counts.
 */
export function isAnswered(
  question: SurveyQuestion,
  value: AnswerValue,
): boolean {
  const { numericValue, textValue, selectedOptionIds } = value;
  switch (question.type) {
    case 'RATING':
      return (
        numericValue !== null &&
        textValue === null &&
        selectedOptionIds === null &&
        isOnScale(question.scale, numericValue)
      );
    case 'MCQ':
      return (
        selectedOptionIds !== null &&
        numericValue === null &&
        textValue === null &&
        areOwnOptions(
          question.options.map((option) => option.id),
          selectedOptionIds,
          question.allowsMultiple,
        )
      );
    case 'TEXT':
      return (
        textValue !== null &&
        numericValue === null &&
        selectedOptionIds === null &&
        textValue.length <= MAX_COMMENT_LENGTH &&
        /\S/.test(textValue)
      );
  }
}

/** The lowest value, or a whole number of steps above it, up to the highest. */
function isOnScale(scale: RatingScale, value: number): boolean {
  return (
    value >= scale.min &&
    value <= scale.max &&
    Number.isInteger((value - scale.min) / scale.step)
  );
}

function areOwnOptions(
  own: readonly OptionId[],
  chosen: readonly OptionId[],
  several: boolean,
): boolean {
  return (
    chosen.length > 0 &&
    (several || chosen.length === 1) &&
    new Set(chosen).size === chosen.length &&
    chosen.every((id) => own.includes(id))
  );
}
