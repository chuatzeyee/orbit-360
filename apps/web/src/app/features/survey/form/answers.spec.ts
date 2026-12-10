import {
  MAX_COMMENT_LENGTH,
  type Answer,
  type OptionId,
  type SurveyQuestion,
} from '@orbit360/contract';
import {
  NUMERIC,
  OPTION,
  SEVERAL,
  SINGLE,
  STARS,
  STEPPED,
  TEXT,
} from '../testing/version.fixture';
import {
  NO_ANSWER,
  type AnswerValue,
  changeOf,
  comment,
  isAnswered,
  options,
  rating,
  sameValue,
  valueOf,
} from './answers';

// Tamil with combining marks, and a character outside the basic plane, counted as
// the browser's own control counts them: in UTF-16 code units.
const TAMIL = 'நன்றி';
const OUTSIDE_BASIC_PLANE = '𠮷';

/** The named cases of the rule, as the server's table has them. */
const CASES: readonly (readonly [
  string,
  SurveyQuestion,
  AnswerValue,
  boolean,
])[] = [
  ['a rating on the scale', STARS, rating(1), true],
  ['the highest value of the scale', STARS, rating(5), true],
  ['a rating above the scale', STARS, rating(7), false],
  ['a rating below the scale', STARS, rating(0), false],
  ['a rating that is not whole', STARS, rating(3.5), false],
  ['the lowest value of a stepped scale', STEPPED, rating(0), true],
  ['a whole number of steps', STEPPED, rating(4), true],
  ['a value between two steps', STEPPED, rating(3), false],
  ['a value past the end of a stepped scale', STEPPED, rating(12), false],
  ['a comment for a rating', NUMERIC, comment('Eight'), false],
  ['an option for a rating', NUMERIC, options([OPTION.A]), false],
  ['no answer to a rating', NUMERIC, NO_ANSWER, false],
  ['one of its own options', SINGLE, options([OPTION.A]), true],
  [
    'two options where one is allowed',
    SINGLE,
    options([OPTION.A, OPTION.B]),
    false,
  ],
  ['another question’s option', SINGLE, options([OPTION.D]), false],
  ['an empty list of options', SINGLE, options([]), false],
  ['two of its own options', SEVERAL, options([OPTION.D, OPTION.F]), true],
  ['one option named twice', SEVERAL, options([OPTION.E, OPTION.E]), false],
  [
    'an option that does not exist',
    SEVERAL,
    options(['nothing' as OptionId]),
    false,
  ],
  ['a number for a multiple-choice question', SEVERAL, rating(1), false],
  ['a comment', TEXT, comment('Clear and kind.'), true],
  ['a comment of spaces and line breaks', TEXT, comment('  \n \t '), false],
  ['an empty comment', TEXT, comment(''), false],
  ['a number for a text question', TEXT, rating(3), false],
  [
    'a comment at the limit',
    TEXT,
    comment('x'.repeat(MAX_COMMENT_LENGTH)),
    true,
  ],
  [
    'a comment past the limit',
    TEXT,
    comment('x'.repeat(MAX_COMMENT_LENGTH + 1)),
    false,
  ],
  ['a comment in Tamil', TEXT, comment(TAMIL), true],
  [
    'a comment at the limit in characters outside the basic plane',
    TEXT,
    comment(OUTSIDE_BASIC_PLANE.repeat(MAX_COMMENT_LENGTH / 2)),
    true,
  ],
  [
    'a comment one such character past the limit',
    TEXT,
    comment(OUTSIDE_BASIC_PLANE.repeat(MAX_COMMENT_LENGTH / 2 + 1)),
    false,
  ],
  [
    'a number with a comment',
    TEXT,
    { numericValue: 3, textValue: 'Three', selectedOptionIds: null },
    false,
  ],
];

describe('answers in the page', () => {
  it.each(CASES)(
    'the rule for the form: %s',
    (_name, question, value, answered) => {
      expect(isAnswered(question, value)).toBe(answered);
    },
  );

  it('an empty comment and an empty list of options are no answer at all', () => {
    expect(comment('')).toBe(NO_ANSWER);
    expect(options([])).toBe(NO_ANSWER);
  });

  it('a stored answer becomes its value, and a value the change a save states', () => {
    const stored: Answer = {
      questionId: SEVERAL.id,
      numericValue: null,
      textValue: null,
      selectedOptionIds: [OPTION.D, OPTION.F],
    };

    const value = valueOf(stored);

    expect(value).toEqual(options([OPTION.D, OPTION.F]));
    expect(changeOf(SEVERAL.id, value)).toEqual(stored);
  });

  it('a cleared answer is stated as three nulls', () => {
    expect(changeOf(STARS.id, NO_ANSWER)).toEqual({
      questionId: STARS.id,
      numericValue: null,
      textValue: null,
      selectedOptionIds: null,
    });
  });

  it('two values are the same when each of the three parts is', () => {
    expect(sameValue(rating(3), rating(3))).toBe(true);
    expect(sameValue(rating(3), rating(4))).toBe(false);
    expect(sameValue(comment('a'), comment('a'))).toBe(true);
    expect(sameValue(comment('a'), comment('a '))).toBe(false);
    expect(sameValue(options([OPTION.A]), options([OPTION.A]))).toBe(true);
    expect(sameValue(options([OPTION.D]), options([OPTION.D, OPTION.E]))).toBe(
      false,
    );
    expect(sameValue(rating(1), NO_ANSWER)).toBe(false);
    expect(sameValue(NO_ANSWER, NO_ANSWER)).toBe(true);
  });
});
