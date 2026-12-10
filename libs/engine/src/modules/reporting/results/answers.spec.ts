import type { SurveyQuestion } from '@orbit360/contract';
import {
  choiceQuestion,
  chose,
  optionId,
  questionId,
  rated,
  ratingQuestion,
  textQuestion,
  wrote,
} from '../testing/example-cycles';
import { answerOf, type StoredAnswer } from './answers';

const RATING = ratingQuestion(1);
const STEPPED = ratingQuestion(2, {
  scale: { min: 0, max: 10, step: 5, minLabel: null, maxLabel: null },
});
const SINGLE = choiceQuestion(3);
const SEVERAL = choiceQuestion(4, { allowsMultiple: true });
const TEXT = textQuestion(5);

const choices = (question: number, value: string | null): StoredAnswer => ({
  questionId: questionId(question),
  numericValue: null,
  textValue: null,
  selectedOptionIds: value,
});

describe('what an answer is', () => {
  it.each<[string, StoredAnswer, SurveyQuestion, unknown]>([
    [
      'a rating on the scale',
      rated(1, 4),
      RATING,
      { type: 'RATING', value: 4 },
    ],
    ['the lowest value', rated(1, 1), RATING, { type: 'RATING', value: 1 }],
    ['a value on its step', rated(2, 5), STEPPED, { type: 'RATING', value: 5 }],
    [
      'one option of a single-choice question',
      chose(3, 2),
      SINGLE,
      { type: 'MCQ', optionIds: [optionId(32)] },
    ],
    [
      'several options where several are allowed',
      chose(4, 1, 3),
      SEVERAL,
      { type: 'MCQ', optionIds: [optionId(41), optionId(43)] },
    ],
    [
      'text, kept exactly as stored',
      wrote(5, '  Keep going.\nSecond line  '),
      TEXT,
      { type: 'TEXT', text: '  Keep going.\nSecond line  ' },
    ],
  ])('%s is an answer', (_name, stored, question, expected) => {
    expect(answerOf(stored, question)).toEqual(expected);
  });

  it.each<[string, StoredAnswer, SurveyQuestion | undefined]>([
    ['a rating above the scale', rated(1, 6), RATING],
    ['a rating below the scale', rated(1, 0), RATING],
    ['a rating off its step', rated(2, 3), STEPPED],
    ['a rating that is not a whole number', rated(1, 3.5), RATING],
    ['no rating at all', wrote(1, 'four'), RATING],
    ['an unknown option', choices(3, JSON.stringify([optionId(99)])), SINGLE],
    ['two options on a single-choice question', chose(3, 1, 2), SINGLE],
    ['a repeated option', chose(4, 1, 1), SEVERAL],
    ['an empty list of options', choices(4, '[]'), SEVERAL],
    ['options that are not a list', choices(4, '{"a":1}'), SEVERAL],
    ['options that cannot be read', choices(4, '[not json'), SEVERAL],
    ['an option that is not text', choices(4, '[1]'), SEVERAL],
    ['no option at all', rated(3, 1), SINGLE],
    ['three spaces of text', wrote(5, '   '), TEXT],
    ['text of line breaks and tabs only', wrote(5, '\n\t \n'), TEXT],
    ['empty text', wrote(5, ''), TEXT],
    ['no text at all', rated(5, 3), TEXT],
    ['a question the version lacks', rated(9, 3), undefined],
  ])('%s is not an answer', (_name, stored, question) => {
    expect(answerOf(stored, question)).toBeNull();
  });
});
