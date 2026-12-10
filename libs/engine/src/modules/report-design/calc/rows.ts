import type { QueryRows } from '@orbit360/contract';
import type {
  ReleasedChoice,
  ReleasedGroup,
  ReleasedReport,
  ReleasedScaleValue,
  ReleasedSet,
} from './released-types';
import { groupsKept } from './series';

/**
 * The rows a query asks for, in their defined order. Which rows there are
 * is read from the questionnaire's shape and the cycle's groups, as the
 * report holds them, never from whether a result is released: a row is
 * there with a marker in it, so a list cannot tell what is withheld by
 * what is missing.
 */
export type QueryRow =
  | { readonly type: 'SET'; readonly set: ReleasedSet }
  | { readonly type: 'CHOICE'; readonly question: ReleasedChoice }
  | { readonly type: 'GROUP'; readonly group: ReleasedGroup }
  | { readonly type: 'VALUE'; readonly value: ReleasedScaleValue };

/** What a repeat is at: a section, a question with comments, or a rater group, by its key. */
export interface Subject {
  readonly over: 'SECTION' | 'QUESTION_WITH_COMMENTS' | 'RATER_GROUP';
  readonly key: string;
}

const ofQuestion = (question: ReleasedSet | ReleasedChoice): QueryRow =>
  question.kind === 'CHOICE'
    ? { type: 'CHOICE', question }
    : { type: 'SET', set: question };

const ofSets = (sets: readonly ReleasedSet[]): QueryRow[] =>
  sets.map((set) => ({ type: 'SET', set }));

function questionsIn(
  released: ReleasedReport,
  section: string | null,
): readonly QueryRow[] {
  return released.questions
    .filter((question) => section === null || question.section === section)
    .map(ofQuestion);
}

function subjectRows(
  released: ReleasedReport,
  subject: Subject | null,
): readonly QueryRow[] {
  if (subject?.over === 'SECTION') {
    return ofSets(released.sections.filter(({ key }) => key === subject.key));
  }
  if (subject?.over === 'RATER_GROUP') {
    return released.groups
      .filter(({ raterGroupType }) => raterGroupType === subject.key)
      .map((group) => ({ type: 'GROUP', group }));
  }
  return [];
}

export function rowsOf(
  rows: QueryRows,
  released: ReleasedReport,
  subject: Subject | null,
): readonly QueryRow[] {
  switch (rows.source) {
    case 'OVERALL':
      return released.overall ? ofSets([released.overall]) : [];
    case 'SECTIONS':
      // Every section means every section with a figure on the main scale
      // to have: one whose questions are all on another scale is the
      // questionnaire's shape, so leaving it out tells nothing of a result.
      // Named, it stands, and reads as no rating.
      return ofSets(
        released.sections.filter(({ key, scale }) =>
          rows.keys === null
            ? released.overall === null || scale !== null
            : rows.keys.includes(key),
        ),
      );
    case 'QUESTIONS':
      if (rows.of === 'ALL') return questionsIn(released, null);
      if (rows.of === 'SUBJECT') {
        return subject?.over === 'SECTION'
          ? questionsIn(released, subject.key)
          : [];
      }
      return questionsIn(released, rows.of.section);
    case 'RATER_GROUPS':
      return groupsKept(released.groups, rows.groups).map((group) => ({
        type: 'GROUP',
        group,
      }));
    case 'ITEMS':
      return rows.items.flatMap(({ kind, key }) =>
        kind === 'SECTION'
          ? ofSets(released.sections.filter((each) => each.key === key))
          : released.questions
              .filter((each) => each.key === key)
              .map(ofQuestion),
      );
    case 'SCALE_VALUES':
      // On a page about one section the tally is that section's.
      return (
        subject?.over === 'SECTION'
          ? (released.sectionSpreads.get(subject.key) ?? [])
          : released.spread
      ).map((value) => ({ type: 'VALUE', value }));
    case 'SUBJECT':
      return subjectRows(released, subject);
  }
}
