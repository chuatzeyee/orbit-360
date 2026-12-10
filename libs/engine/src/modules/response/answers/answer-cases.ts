import {
  MAX_COMMENT_LENGTH,
  type AnswerChange,
  type AnswerRefusalReason,
  type OptionId,
  type QuestionId,
} from '@orbit360/contract';
import {
  NOT_IN_VERSION,
  OPTIONS,
  QUESTIONS,
} from '../survey-version/version.fixture';

/**
 * TEST DATA ONLY: the rule as a table of cases against
 * the fixture version (`survey-version/version.fixture.ts`). Every level
 * that tests the validation of an answer reads this one table: the unit test
 * of the rules, the HTTP-level test of a save, the database test, and the review sessions feature's
 * test of the batch save, so that they cannot drift apart.
 */
export interface AnswerCase {
  /** The scenario, and what is sent. No case's name holds the content of an answer. */
  readonly name: string;
  readonly change: AnswerChange;
  /** Stored, removed ("no answer"), or refused with this reason. */
  readonly expected: 'STORED' | 'REMOVED' | AnswerRefusalReason;
}

const rating = (
  questionId: QuestionId,
  numericValue: number,
): AnswerChange => ({
  questionId,
  numericValue,
  textValue: null,
  selectedOptionIds: null,
});
const comment = (questionId: QuestionId, textValue: string): AnswerChange => ({
  questionId,
  numericValue: null,
  textValue,
  selectedOptionIds: null,
});
const options = (
  questionId: QuestionId,
  ...selectedOptionIds: readonly string[]
): AnswerChange => ({
  questionId,
  numericValue: null,
  textValue: null,
  selectedOptionIds: selectedOptionIds as readonly OptionId[],
});
const nothing = (questionId: QuestionId): AnswerChange => ({
  questionId,
  numericValue: null,
  textValue: null,
  selectedOptionIds: null,
});

/** One Tamil letter with its vowel sign: one character to a reader, two code units. */
const TAMIL_SYLLABLE = 'நி';
/** One Chinese character outside the basic plane: two code units. */
const OUTSIDE_BASIC_PLANE = '\u{20BB7}';

export const ANSWER_CASES: readonly AnswerCase[] = [
  // the question.
  {
    name: 'a rating for a question that is not in the version',
    change: rating(NOT_IN_VERSION as QuestionId, 3),
    expected: 'QUESTION_NOT_IN_SURVEY',
  },
  {
    name: '"no answer" for a question that is not in the version',
    change: nothing(NOT_IN_VERSION as QuestionId),
    expected: 'QUESTION_NOT_IN_SURVEY',
  },

  // a rating on its scale.
  ...[7, 0, 3.5, -1].map(
    (value): AnswerCase => ({
      name: `${value} on a scale of 1 to 5`,
      change: rating(QUESTIONS.stars, value),
      expected: 'RATING_NOT_ON_SCALE',
    }),
  ),
  ...[3, 12, 1].map(
    (value): AnswerCase => ({
      name: `${value} on a scale of 0 to 10 in steps of 2`,
      change: rating(QUESTIONS.numeric, value),
      expected: 'RATING_NOT_ON_SCALE',
    }),
  ),
  ...[1, 3, 5].map(
    (value): AnswerCase => ({
      name: `${value} on a scale of 1 to 5`,
      change: rating(QUESTIONS.stars, value),
      expected: 'STORED',
    }),
  ),
  ...[0, 4, 10].map(
    (value): AnswerCase => ({
      name: `${value} on a scale of 0 to 10 in steps of 2`,
      change: rating(QUESTIONS.numeric, value),
      expected: 'STORED',
    }),
  ),

  // the kind of answer.
  {
    name: 'a number for a text question',
    change: rating(QUESTIONS.comment, 3),
    expected: 'ANSWER_OF_WRONG_KIND',
  },
  {
    name: 'a comment for a rating question',
    change: comment(QUESTIONS.stars, 'Three'),
    expected: 'ANSWER_OF_WRONG_KIND',
  },
  {
    name: 'a chosen option for a rating question',
    change: options(QUESTIONS.stars, OPTIONS.a),
    expected: 'ANSWER_OF_WRONG_KIND',
  },
  {
    name: 'a number for a multiple-choice question',
    change: rating(QUESTIONS.single, 1),
    expected: 'ANSWER_OF_WRONG_KIND',
  },
  {
    name: 'chosen options for a text question',
    change: options(QUESTIONS.comment, OPTIONS.a),
    expected: 'ANSWER_OF_WRONG_KIND',
  },
  {
    name: 'a number and a comment for a rating question',
    change: { ...rating(QUESTIONS.stars, 3), textValue: 'Three' },
    expected: 'ANSWER_OF_WRONG_KIND',
  },
  {
    name: 'a comment and chosen options for a text question',
    change: {
      ...comment(QUESTIONS.comment, 'Both'),
      selectedOptionIds: [OPTIONS.a],
    },
    expected: 'ANSWER_OF_WRONG_KIND',
  },

  // chosen options.
  {
    name: 'an option that does not exist',
    change: options(QUESTIONS.single, NOT_IN_VERSION),
    expected: 'OPTION_NOT_IN_QUESTION',
  },
  {
    name: 'another question’s option for the single-choice question',
    change: options(QUESTIONS.single, OPTIONS.d),
    expected: 'OPTION_NOT_IN_QUESTION',
  },
  {
    name: 'two options for the single-choice question',
    change: options(QUESTIONS.single, OPTIONS.a, OPTIONS.b),
    expected: 'TOO_MANY_OPTIONS',
  },
  {
    name: 'one option named twice',
    change: options(QUESTIONS.several, OPTIONS.e, OPTIONS.e),
    expected: 'OPTION_REPEATED',
  },
  {
    name: 'one option for the single-choice question',
    change: options(QUESTIONS.single, OPTIONS.a),
    expected: 'STORED',
  },
  {
    name: 'two options where several may be chosen',
    change: options(QUESTIONS.several, OPTIONS.d, OPTIONS.f),
    expected: 'STORED',
  },

  // the length of a comment, counted in UTF-16 code units, as
  // the comment box's own limit counts it.
  {
    name: 'a comment of 5,001 code units',
    change: comment(QUESTIONS.comment, 'a'.repeat(MAX_COMMENT_LENGTH + 1)),
    expected: 'COMMENT_TOO_LONG',
  },
  {
    name: 'a comment of exactly 5,000 code units',
    change: comment(QUESTIONS.comment, 'a'.repeat(MAX_COMMENT_LENGTH)),
    expected: 'STORED',
  },
  {
    name: '2,500 Tamil syllables of two code units each',
    change: comment(
      QUESTIONS.comment,
      TAMIL_SYLLABLE.repeat(MAX_COMMENT_LENGTH / 2),
    ),
    expected: 'STORED',
  },
  {
    name: '2,501 Tamil syllables of two code units each',
    change: comment(
      QUESTIONS.comment,
      TAMIL_SYLLABLE.repeat(MAX_COMMENT_LENGTH / 2 + 1),
    ),
    expected: 'COMMENT_TOO_LONG',
  },
  {
    name: '2,500 characters outside the basic plane',
    change: comment(
      QUESTIONS.comment,
      OUTSIDE_BASIC_PLANE.repeat(MAX_COMMENT_LENGTH / 2),
    ),
    expected: 'STORED',
  },
  {
    name: '2,501 characters outside the basic plane',
    change: comment(
      QUESTIONS.comment,
      OUTSIDE_BASIC_PLANE.repeat(MAX_COMMENT_LENGTH / 2 + 1),
    ),
    expected: 'COMMENT_TOO_LONG',
  },
  {
    name: '4,999 letters and a line break',
    change: comment(
      QUESTIONS.comment,
      `${'a'.repeat(MAX_COMMENT_LENGTH - 1)}\n`,
    ),
    expected: 'STORED',
  },

  // and the rule: "no answer", in its three spellings.
  {
    name: 'a comment of spaces and line breaks',
    change: comment(QUESTIONS.comment, '  \n\t \r\n '),
    expected: 'REMOVED',
  },
  {
    name: 'an empty comment',
    change: comment(QUESTIONS.comment, ''),
    expected: 'REMOVED',
  },
  {
    name: 'an empty list of options',
    change: options(QUESTIONS.several),
    expected: 'REMOVED',
  },
  {
    name: 'three nulls for a rating question',
    change: nothing(QUESTIONS.slider),
    expected: 'REMOVED',
  },
  {
    name: 'an empty comment for a rating question is "no answer", never refused for its kind',
    change: comment(QUESTIONS.stars, ''),
    expected: 'REMOVED',
  },
];
