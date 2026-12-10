import { StoredValueFault } from '../../../common/contract/enum-guard';
import { OPTIONS, QUESTIONS } from '../survey-version/version.fixture';
import {
  columnsOf,
  countedAnswerOf,
  storedAnswerOf,
  type AnswerValue,
} from './stored-answer';

const row = (given: {
  numericValue?: number | null;
  textValue?: string | null;
  selectedOptionIds?: string | null;
}) => ({
  questionId: QUESTIONS.stars,
  numericValue: null,
  textValue: null,
  selectedOptionIds: null,
  ...given,
});

describe('a responses row and its value', () => {
  it.each<[string, AnswerValue]>([
    ['a rating', { kind: 'RATING', numericValue: 4 }],
    ['the lowest rating, 0', { kind: 'RATING', numericValue: 0 }],
    [
      'a comment, exactly as entered',
      { kind: 'COMMENT', textValue: '  第一\nநன்றி <b>bold</b> ' },
    ],
    [
      'chosen options, through the JSON column',
      { kind: 'OPTIONS', selectedOptionIds: [OPTIONS.d, OPTIONS.f] },
    ],
  ])('%s goes to a row and back unchanged', (_name, value) => {
    const columns = columnsOf(value);

    expect(
      Object.values(columns).filter((column) => column !== null),
    ).toHaveLength(1);
    expect(storedAnswerOf({ questionId: QUESTIONS.stars, ...columns })).toEqual(
      { questionId: QUESTIONS.stars, value },
    );
  });

  it('writes the chosen options as a JSON list of identifiers', () => {
    expect(
      columnsOf({ kind: 'OPTIONS', selectedOptionIds: [OPTIONS.a] }),
    ).toEqual({
      numericValue: null,
      textValue: null,
      selectedOptionIds: `["${OPTIONS.a}"]`,
    });
  });

  it.each([
    ['is not JSON', 'c0000000-0000-4000-8000-000000000001'],
    ['is not a list', '{"id":"c0000000-0000-4000-8000-000000000001"}'],
    ['holds something that is not an identifier', '["A"]'],
  ])(
    'an option list that %s is a fault, not an answer, and the fault names the column and no record',
    (_name, selectedOptionIds) => {
      const reading = () => storedAnswerOf(row({ selectedOptionIds }));

      expect(reading).toThrow(StoredValueFault);
      expect(reading).toThrow(
        'A stored value of responses.selected_option_ids is outside its set.',
      );
    },
  );

  it('a row that holds no value at all is a fault', () => {
    expect(() => storedAnswerOf(row({}))).toThrow(StoredValueFault);
  });

  describe('read without its comment, for counting on the landing page', () => {
    it('a rating and chosen options are read as they are', () => {
      expect(
        countedAnswerOf({
          questionId: QUESTIONS.stars,
          numericValue: 2,
          selectedOptionIds: null,
        }),
      ).toEqual({
        questionId: QUESTIONS.stars,
        value: { kind: 'RATING', numericValue: 2 },
      });
      expect(
        countedAnswerOf({
          questionId: QUESTIONS.single,
          numericValue: null,
          selectedOptionIds: `["${OPTIONS.b}"]`,
        }).value,
      ).toEqual({ kind: 'OPTIONS', selectedOptionIds: [OPTIONS.b] });
    });

    it('a row with neither is a comment whose text was not read', () => {
      expect(
        countedAnswerOf({
          questionId: QUESTIONS.comment,
          numericValue: null,
          selectedOptionIds: null,
        }).value,
      ).toEqual({ kind: 'COMMENT_NOT_READ' });
    });
  });
});
