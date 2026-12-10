// STAND-IN for three shared parts: the status vocabulary (`shared/ui/labels/status.ts`), the
// words for counts (`shared/ui/words/numbers.ts`) and the anonymity
// sentences (`shared/ui/words/anonymity.ts`). They are held here, in the words
// of the design. When the shared parts exist, every import of this file is pointed
// at them, and nothing else changes. The form takes the same sentences from here until
// then, so that the two forms cannot say different things.

import type {
  AssignmentStatus,
  FeedbackAnonymity,
  RaterGroupType,
} from '@orbit360/contract';
import type { StatusShape } from '../../../shared/ui';

// ─── The status vocabulary ──────────────────────────────────────

/** A status as the one vocabulary draws it: a shape and a word. */
export interface StatusWord {
  readonly shape: StatusShape;
  readonly word: string;
}

export const ASSIGNMENT_STATUS_WORD: Readonly<
  Record<AssignmentStatus, StatusWord>
> = {
  PENDING: { shape: 'hollow', word: 'Not started' },
  IN_PROGRESS: { shape: 'half', word: 'In progress' },
  SUBMITTED: { shape: 'filled', word: 'Submitted' },
};

// ─── Words for counts ───────────────────────────────────────────

const UP_TO_TEN = [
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
const NO_BREAK_SPACE = '\u00a0';

/** A number inside a sentence: a word from one to ten, a figure otherwise. */
export function numberWord(count: number): string {
  return UP_TO_TEN[count - 1] ?? String(count);
}

/** A count that opens a sentence: "Two things need", "12 things need". */
export function countWord(count: number): string {
  const word = numberWord(count);
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/** "4 of 12", bound so that it is never broken across two lines. */
export function outOf(part: number, whole: number): string {
  return [part, 'of', whole].join(NO_BREAK_SPACE);
}

// ─── What the product says about anonymity ──────────────────────

/** The others of an anonymous rater group, as a sentence names them. */
function others(group: RaterGroupType): string {
  return group === 'DIRECT_REPORT' ? 'direct reports' : 'peers';
}

/** "three or more", with the cycle's own minimum. */
function orMore(minimum: number): string {
  return `${numberWord(minimum)} or more`;
}

/**
 * The reviewer's relationship to the reviewee, as the reviewer is told it; '' for a
 * self-assessment, which has none. The rater
 * group names what the reviewer is to the reviewee: a `MANAGER` is reviewing someone
 * who reports to them, and a `DIRECT_REPORT` is reviewing their own manager.
 */
export function relationship(group: RaterGroupType): string {
  switch (group) {
    case 'SELF':
      // The title already says that it is the self-assessment.
      return '';
    case 'MANAGER':
      return 'Reports to you.';
    case 'PEER':
      return 'Your peer.';
    case 'DIRECT_REPORT':
      return 'Your manager.';
  }
}

/**
 * How the feedback of one assignment will be shown, from the two facts the server
 * sends and from nothing else. An identified group is never called
 * anonymous, and an anonymous group is never said to carry the reviewer's name.
 */
export function howShown(
  group: RaterGroupType,
  anonymity: FeedbackAnonymity,
): string {
  if (!anonymity.isAnonymous) {
    return group === 'SELF'
      ? 'Your answers are shown as your own.'
      : 'Your answers are shown with your name.';
  }
  const combined = `Your answers are combined with other ${others(group)}’`;
  return anonymity.minimum === null
    ? `${combined}.`
    : `${combined}, and shown only when ${orMore(anonymity.minimum)} of you respond.`;
}

/** "Who will see this", beside a comment box. */
export function whoSeesAComment(
  group: RaterGroupType,
  anonymity: FeedbackAnonymity,
  rateeName: string,
): string {
  if (group === 'SELF') {
    return 'Shown word for word in your own report, as yours.';
  }
  if (!anonymity.isAnonymous) {
    return `Shown word for word in ${rateeName}’s report with your name. A manager’s feedback is not anonymous.`;
  }
  const when =
    anonymity.minimum === null
      ? ''
      : `, once ${orMore(anonymity.minimum)} ${others(group)} have responded`;
  return `Shown word for word in ${rateeName}’s report, without your name${when}. Leave out anything that would identify you.`;
}

