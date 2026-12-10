import type { OptionId, SurveyQuestion } from '@orbit360/contract';

/**
 * A stored row of `responses`, with the columns the computation reads and no
 * other: never when it was saved, never whose it is.
 */
export interface StoredAnswer {
  readonly questionId: string;
  readonly numericValue: number | null;
  readonly textValue: string | null;
  readonly selectedOptionIds: string | null;
}

/** An answer to a question, for counting. */
export type Answer =
  | { readonly type: 'RATING'; readonly value: number }
  | { readonly type: 'MCQ'; readonly optionIds: readonly OptionId[] }
  | { readonly type: 'TEXT'; readonly text: string };

/**
 * The rule as one function: whether a stored row is an answer to its
 * question in the survey version, and of which kind. Anything else stored
 * against a question is not an answer: the whole row, never a part of it.
 */
export function answerOf(
  stored: StoredAnswer,
  question: SurveyQuestion | undefined,
): Answer | null {
  switch (question?.type) {
    case 'RATING': {
      const value = stored.numericValue;
      const { min, max, step } = question.scale;
      const onScale =
        value !== null &&
        Number.isInteger(value) &&
        value >= min &&
        value <= max &&
        (value - min) % step === 0;
      return onScale ? { type: 'RATING', value } : null;
    }
    case 'MCQ': {
      const chosen = listOfText(stored.selectedOptionIds);
      const offered = question.options.map((option) => option.id as string);
      const valid =
        chosen !== null &&
        chosen.length >= 1 &&
        new Set(chosen).size === chosen.length &&
        chosen.every((id) => offered.includes(id)) &&
        (question.allowsMultiple || chosen.length === 1);
      // Each identifier has just been found among the question's options.
      return valid ? { type: 'MCQ', optionIds: chosen as OptionId[] } : null;
    }
    case 'TEXT': {
      const text = stored.textValue;
      return text !== null && /\S/.test(text) ? { type: 'TEXT', text } : null;
    }
    default:
      return null;
  }
}

/** A stored JSON list of text, or `null` where it is anything else. */
function listOfText(stored: string | null): string[] | null {
  if (stored === null) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed) &&
      parsed.every((item) => typeof item === 'string')
      ? (parsed as string[])
      : null;
  } catch {
    return null;
  }
}
