import { isId, type OptionId } from '@orbit360/contract';
import { StoredValueFault } from '../../../common/contract/enum-guard';

/**
 * The value of one answer: a rating, a comment or chosen options, and never
 * two of them. It is what a save stores and what a `responses` row holds.
 */
export type AnswerValue =
  | { readonly kind: 'RATING'; readonly numericValue: number }
  | { readonly kind: 'COMMENT'; readonly textValue: string }
  | {
      readonly kind: 'OPTIONS';
      readonly selectedOptionIds: readonly OptionId[];
    };

/**
 * A value as it is read from storage. The landing page counts answers
 * without reading any comment, so there a comment is known only to exist.
 */
export type StoredValue = AnswerValue | { readonly kind: 'COMMENT_NOT_READ' };

/**
 * One stored answer. The question is plain text: whether it names a question
 * of the survey version is for the answer rules to say.
 */
export interface StoredAnswer {
  readonly questionId: string;
  readonly value: StoredValue;
}

/** The three value columns of a `responses` row: one is set, two are empty. */
export interface AnswerColumns {
  readonly numericValue: number | null;
  readonly textValue: string | null;
  readonly selectedOptionIds: string | null;
}

/** What a query selects to count answers: everything but the comment's text. */
export const COUNTED_ANSWER_COLUMNS = {
  questionId: true,
  numericValue: true,
  selectedOptionIds: true,
} as const;

/** What a query selects to read answers whole. */
export const ANSWER_COLUMNS = {
  ...COUNTED_ANSWER_COLUMNS,
  textValue: true,
} as const;

type CountedRow = { readonly questionId: string } & Omit<
  AnswerColumns,
  'textValue'
>;

/** A value as a row holds it: its own column set, the other two emptied. */
export function columnsOf(value: AnswerValue): AnswerColumns {
  return {
    numericValue: value.kind === 'RATING' ? value.numericValue : null,
    textValue: value.kind === 'COMMENT' ? value.textValue : null,
    selectedOptionIds:
      value.kind === 'OPTIONS' ? JSON.stringify(value.selectedOptionIds) : null,
  };
}

/** A row read whole. A row that holds no value, or a list that cannot be read, is a fault. */
export function storedAnswerOf(
  row: CountedRow & Pick<AnswerColumns, 'textValue'>,
): { readonly questionId: string; readonly value: AnswerValue } {
  const value = ratingOrOptionsOf(row);
  if (value) {
    return { questionId: row.questionId, value };
  }
  if (row.textValue === null) {
    throw new StoredValueFault('responses.text_value');
  }
  return {
    questionId: row.questionId,
    value: { kind: 'COMMENT', textValue: row.textValue },
  };
}

/**
 * A row read without its comment. A row with neither a rating nor options
 * holds a comment: `responses_one_value_ck` leaves nothing else.
 */
export function countedAnswerOf(row: CountedRow): StoredAnswer {
  return {
    questionId: row.questionId,
    value: ratingOrOptionsOf(row) ?? { kind: 'COMMENT_NOT_READ' },
  };
}

function ratingOrOptionsOf(row: CountedRow): AnswerValue | undefined {
  if (row.numericValue !== null) {
    return { kind: 'RATING', numericValue: row.numericValue };
  }
  if (row.selectedOptionIds !== null) {
    return {
      kind: 'OPTIONS',
      selectedOptionIds: optionIdsOf(row.selectedOptionIds),
    };
  }
  return undefined;
}

/**
 * The JSON list of the column, each identifier through the contract's guard.
 * The fault names the column and never the assignment, which would point at
 * a rater.
 */
function optionIdsOf(column: string): readonly OptionId[] {
  let list: unknown;
  try {
    list = JSON.parse(column);
  } catch {
    list = undefined;
  }
  if (
    !Array.isArray(list) ||
    !list.every((item): item is OptionId => isId<OptionId>(item))
  ) {
    throw new StoredValueFault('responses.selected_option_ids');
  }
  return list;
}
