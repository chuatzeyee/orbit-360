import {
  EXPORT_FILE_LIFETIME_DAYS,
  type AnonymousGroupType,
  type IdentifiedGroupType,
  type QuestionType,
  type RaterGroupType,
  type WithheldReason,
} from '@orbit360/contract';

/**
 * The words written into a file that depend on a value. They are interface text: reviewee and reviewer, the
 * rater groups and the reasons as a report words them.
 *
 * The API holds this copy because a file cannot be written without the
 * sentences and the web client's one definition cannot be imported here. It
 * goes when both applications share a place for words.
 */

export const ROW_KINDS = {
  OVERALL: 'Overall',
  QUESTION: 'Question',
  COMMENT: 'Comment',
} as const;

export const YES = 'Yes';
export const NO = 'No';

export const GROUP_NAMES: Readonly<Record<RaterGroupType, string>> = {
  SELF: 'Self',
  MANAGER: 'Manager',
  PEER: 'Peers',
  DIRECT_REPORT: 'Direct reports',
};

export const QUESTION_TYPES: Readonly<Record<QuestionType, string>> = {
  RATING: 'Rating',
  MCQ: 'Multiple choice',
  TEXT: 'Text',
};

const GROUP_IN_A_SENTENCE: Readonly<Record<AnonymousGroupType, string>> = {
  PEER: 'peers',
  DIRECT_REPORT: 'direct reports',
};

const NUMBER_WORDS = [
  'nought',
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

/** A small whole number as a word, as the direction writes a minimum; otherwise in digits. */
function inWords(count: number): string {
  return NUMBER_WORDS[count] ?? String(count);
}

/**
 * Why an anonymous group's result is not shown. It states the cycle's
 * minimum and never the number who responded. Column 12 of a
 * file already says "No", so the sentence stands without "Not shown."
 */
export function withheldReason(
  group: AnonymousGroupType,
  reason: WithheldReason,
  minimum: number,
): string {
  const fewer = `Fewer than ${inWords(minimum)} ${GROUP_IN_A_SENTENCE[group]}`;
  return reason === 'TOO_FEW_RESPONSES'
    ? `${fewer} responded, so nothing from this group is shown.`
    : `${fewer} answered this question.`;
}

// Three sentences that reporting has not worded yet.
/** An identified rater who submitted nothing. */
export const NOTHING_SUBMITTED: Readonly<Record<IdentifiedGroupType, string>> =
  {
    SELF: 'No self-assessment was submitted.',
    MANAGER: 'The manager submitted no feedback.',
  };
/** An identified rater who responded and left this question unanswered. */
export const NOT_ANSWERED = 'This question was not answered.';
/** A survey version with no rating question on its main scale has no overall average. */
export const NO_RATING_QUESTION =
  'This survey has no rating question, so there is no overall average.';

/** No overall average: no shown group other than self has a released rating. */
export const NO_RATING_FROM_OTHERS = 'No rating from anyone else can be shown.';

/**
 * The report's own sentences on how anonymity works, with one more for a
 * file. `minimum` is the cycle's one minimum for its anonymous
 * groups; `null` where the cycle uses none.
 */
export function howAnonymityWorks(minimum: number | null): string[] {
  return [
    ...(minimum === null
      ? []
      : [
          `Feedback from peers and from direct reports is shown only as a group, and only when at least ${inWords(minimum)} people in the group respond.`,
        ]),
    'A manager’s feedback is always shown with the manager’s name.',
    'A row marked as not shown holds nothing about that group.',
  ];
}

export function confidentialityNotice(): string {
  return `This file is confidential. It is kept in Orbit 360 for ${inWords(EXPORT_FILE_LIFETIME_DAYS)} days.`;
}
