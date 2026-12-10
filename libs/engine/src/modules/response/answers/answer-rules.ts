import {
  MAX_COMMENT_LENGTH,
  type AnswerChange,
  type AnswerRefusalReason,
  type MultipleChoiceQuestion,
  type RatingScale,
  type SurveyQuestion,
} from '@orbit360/contract';
import type { VersionIndex } from '../survey-version/version-index';
import type { AnswerValue, StoredAnswer, StoredValue } from './stored-answer';

/**
 * The rules, once. The
 * save and the submission of one assignment, the progress on the landing
 * page and the save and the submission of a review session all decide
 * through these three functions, and nothing else in the module decides
 * whether an answer is valid or a question answered.
 */

/** What becomes of one answer of a save. A refusal holds a reason and nothing of the answer. */
export type ChangeJudgement =
  | { readonly outcome: 'STORE'; readonly value: AnswerValue }
  | { readonly outcome: 'REMOVE' }
  | { readonly outcome: 'REFUSE'; readonly reason: AnswerRefusalReason };

const refuse = (reason: AnswerRefusalReason): ChangeJudgement => ({
  outcome: 'REFUSE',
  reason,
});

/**
 * One answer of a save, against the survey version: the value to store, the
 * statement that the question now has no answer, or a refusal. "No answer"
 * has three spellings: all three values `null`, a comment that is empty or
 * only white space, and an empty list of options.
 */
export function judgeChange(
  index: VersionIndex,
  change: AnswerChange,
): ChangeJudgement {
  const indexed = index.questions.get(change.questionId);
  if (!indexed) {
    return refuse('QUESTION_NOT_IN_SURVEY');
  }
  const sent = valuesOf(change);
  if (sent.length > 1) {
    return refuse('ANSWER_OF_WRONG_KIND');
  }
  const [value] = sent;
  if (value === undefined || !holdsSomething(value)) {
    return { outcome: 'REMOVE' };
  }
  const reason = faultOf(indexed.question, value);
  return reason ? refuse(reason) : { outcome: 'STORE', value };
}

/** One stored answer, against the survey version: `null` where it is valid, or the reason it is not. */
export function judgeStored(
  index: VersionIndex,
  stored: StoredAnswer,
): AnswerRefusalReason | null {
  const indexed = index.questions.get(stored.questionId);
  return indexed
    ? faultOf(indexed.question, stored.value)
    : 'QUESTION_NOT_IN_SURVEY';
}

/**
 * Whether a question is answered: it holds a value on its scale, at
 * least one of its own options, or text that is not blank. An answer that is
 * not valid never counts.
 */
export function isAnswered(
  question: SurveyQuestion,
  stored: StoredAnswer | undefined,
): boolean {
  return (
    stored !== undefined &&
    faultOf(question, stored.value) === null &&
    holdsSomething(stored.value)
  );
}

function valuesOf(change: AnswerChange): AnswerValue[] {
  return [
    ...(change.numericValue === null
      ? []
      : [{ kind: 'RATING' as const, numericValue: change.numericValue }]),
    ...(change.textValue === null
      ? []
      : [{ kind: 'COMMENT' as const, textValue: change.textValue }]),
    ...(change.selectedOptionIds === null
      ? []
      : [
          {
            kind: 'OPTIONS' as const,
            selectedOptionIds: change.selectedOptionIds,
          },
        ]),
  ];
}

/** False for a blank comment and for an empty list of options. */
function holdsSomething(value: StoredValue): boolean {
  switch (value.kind) {
    case 'COMMENT':
      return value.textValue.trim() !== '';
    case 'OPTIONS':
      return value.selectedOptionIds.length > 0;
    default:
      // A rating; or a comment that was stored, and so was not blank.
      return true;
  }
}

function faultOf(
  question: SurveyQuestion,
  value: StoredValue,
): AnswerRefusalReason | null {
  switch (question.type) {
    case 'RATING':
      if (value.kind !== 'RATING') {
        return 'ANSWER_OF_WRONG_KIND';
      }
      return isOnScale(question.scale, value.numericValue)
        ? null
        : 'RATING_NOT_ON_SCALE';
    case 'MCQ':
      return value.kind === 'OPTIONS'
        ? faultOfOptions(question, value.selectedOptionIds)
        : 'ANSWER_OF_WRONG_KIND';
    case 'TEXT':
      if (value.kind === 'COMMENT_NOT_READ') {
        return null;
      }
      if (value.kind !== 'COMMENT') {
        return 'ANSWER_OF_WRONG_KIND';
      }
      // Counted in UTF-16 code units, as the comment box's own limit and
      // the column count it.
      return value.textValue.length > MAX_COMMENT_LENGTH
        ? 'COMMENT_TOO_LONG'
        : null;
    default:
      // A question of a type this build does not know takes no kind of answer.
      return 'ANSWER_OF_WRONG_KIND';
  }
}

/** The scale's lowest value plus a whole number of steps, and no greater than its highest. */
function isOnScale({ min, max, step }: RatingScale, value: number): boolean {
  return value >= min && value <= max && Number.isInteger((value - min) / step);
}

function faultOfOptions(
  question: MultipleChoiceQuestion,
  chosen: readonly string[],
): AnswerRefusalReason | null {
  const own = new Set<string>(question.options.map((option) => option.id));
  if (chosen.some((optionId) => !own.has(optionId))) {
    return 'OPTION_NOT_IN_QUESTION';
  }
  if (new Set(chosen).size !== chosen.length) {
    return 'OPTION_REPEATED';
  }
  return chosen.length > 1 && !question.allowsMultiple
    ? 'TOO_MANY_OPTIONS'
    : null;
}
