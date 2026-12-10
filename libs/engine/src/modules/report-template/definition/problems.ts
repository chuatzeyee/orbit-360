import type {
  DefinitionProblem,
  RaterGroupType,
  ReportBlockKind,
} from '@orbit360/contract';
import { GROUP_NAME } from '../../reporting/report/template/layout-words';

/**
 * Shared by completeness and fit: a problem at a path, and
 * the names an administrator knows the parts of a template by. Every message
 * is a sentence in plain words.
 */

export const problem = (path: string, message: string): DefinitionProblem => ({
  path,
  message,
});

/** The block kinds as the editor names them. */
export const BLOCK_NAME: Readonly<Record<ReportBlockKind, string>> = {
  HEAD: 'The head',
  SUMMARY: 'Summary',
  WITHHELD_NOTICE: 'The notice of groups not shown',
  HIGHLIGHTS: 'Highlights',
  WHO_RESPONDED: 'Who responded',
  ANONYMITY_ACCOUNT: 'How anonymity works',
  OVERALL: 'Overall average',
  BY_COMPETENCY: 'By competency',
  BY_RATER_GROUP: 'By rater group',
  SPREAD: 'Spread of ratings',
  STRENGTHS_AND_AREAS: 'Strengths and areas to develop',
  SELF_AND_OTHERS: 'Self and others',
  QUESTION_BY_QUESTION: 'Question by question',
  COMMENTS: 'Comments',
  TEXT: 'Text',
  BAND_LEGEND: 'Band legend',
};

/** A rater group as the product names it. */
export const groupName = (group: RaterGroupType): string => GROUP_NAME[group];

/** The indexes of the items whose key was already used by an earlier item. */
export function repeatedIndexes<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
): readonly number[] {
  return items.flatMap((item, i) =>
    items.slice(0, i).some((earlier) => keyOf(earlier) === keyOf(item))
      ? [i]
      : [],
  );
}

/** Whether a name has a character other than spaces. */
export const isBlank = (text: string): boolean => text.trim().length === 0;
