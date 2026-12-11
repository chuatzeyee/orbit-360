import type { DraftContent } from '../survey/definition/draft-rules';

/**
 * Notes on the wording of a questionnaire: rules over the text, shown
 * beside a question when its author asks. Advice only.
 */

export const QUESTION_NOTE_CODES = [
  'TWO_IN_ONE',
  'LEADING',
  'ABSOLUTE',
  'NEGATIVE',
  'LONG',
  'ASKS_FOR_NAME',
  'NO_COMMENT_QUESTION',
] as const;
export type QuestionNoteCode = (typeof QUESTION_NOTE_CODES)[number];

export const QUESTION_NOTE_LABELS: Readonly<Record<QuestionNoteCode, string>> = {
  TWO_IN_ONE: 'Two questions in one',
  LEADING: 'Leading wording',
  ABSOLUTE: 'Always or never is hard to rate',
  NEGATIVE: 'Negative wording',
  LONG: 'Long',
  ASKS_FOR_NAME: 'Asks for a name',
  NO_COMMENT_QUESTION: 'No comment question',
};

export interface QuestionNote {
  readonly code: QuestionNoteCode;
  readonly label: string;
  /** The section and the question, by position; `null` for a note on the whole questionnaire. */
  readonly at: { readonly section: number; readonly question: number } | null;
}

/** The most words of a question before it is called long. */
export const QUESTION_WORDS_MOST = 25;

const PAIRS_THAT_ARE_ONE = [
  'pros and cons',
  'research and development',
  'health and safety',
  'trial and error',
  'terms and conditions',
  'one-to-one',
  'day to day',
];
const LEADING_STARTS = ["don't you", 'don’t you', 'do you agree', "wouldn't you", 'wouldn’t you', "isn't it", 'isn’t it'];
/** A word that presumes the answer, where it opens the question or a clause. */
const LEADING_OPENERS =
  /(?:^|[,;:]\s*)(?:obviously|clearly|of course|surely|as everyone knows)\b/i;
const ABSOLUTE = /\b(?:always|never|every time|all the time)\b/i;
const NEGATIVE = /\b(?:not|never)\b|\b\w+n[’']t\b/i;
const TWO = /\b(?:and|or)\b|\//i;

function ratingCodes(text: string): QuestionNoteCode[] {
  const lower = text.toLowerCase();
  const withoutPairs = PAIRS_THAT_ARE_ONE.reduce(
    (rest, pair) => rest.split(pair).join(' '),
    lower,
  );
  return [
    ...(TWO.test(withoutPairs) ? (['TWO_IN_ONE'] as const) : []),
    ...(LEADING_STARTS.some((start) => lower.trimStart().startsWith(start)) ||
    LEADING_OPENERS.test(text)
      ? (['LEADING'] as const)
      : []),
    ...(ABSOLUTE.test(text) ? (['ABSOLUTE'] as const) : []),
    ...(NEGATIVE.test(text) ? (['NEGATIVE'] as const) : []),
  ];
}

export function questionnaireNotes(
  draft: Pick<DraftContent, 'sections'>,
): QuestionNote[] {
  const notes = draft.sections.flatMap((section, sectionAt) =>
    section.questions.flatMap((question, questionAt) => {
      const text = question.text;
      const codes: QuestionNoteCode[] = [
        ...(question.type === 'RATING' ? ratingCodes(text) : []),
        ...(text.split(/\s+/).filter(Boolean).length > QUESTION_WORDS_MOST
          ? (['LONG'] as const)
          : []),
        ...(question.type === 'TEXT' && /^\s*who\b/i.test(text)
          ? (['ASKS_FOR_NAME'] as const)
          : []),
      ];
      return codes.map((code) => ({
        code,
        label: QUESTION_NOTE_LABELS[code],
        at: { section: sectionAt, question: questionAt },
      }));
    }),
  );
  const hasQuestions = draft.sections.some(
    ({ questions }) => questions.length > 0,
  );
  const hasText = draft.sections.some(({ questions }) =>
    questions.some(({ type }) => type === 'TEXT'),
  );
  return [
    ...notes,
    ...(hasQuestions && !hasText
      ? [
          {
            code: 'NO_COMMENT_QUESTION' as const,
            label: QUESTION_NOTE_LABELS.NO_COMMENT_QUESTION,
            at: null,
          },
        ]
      : []),
  ];
}
