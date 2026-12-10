import type {
  CommentsBlock,
  QuestionFilter,
  QuestionId,
  QuestionResults,
  RaterGroupType,
  ReportGroup,
  SectionId,
} from '@orbit360/contract';
import type { ShapeSection } from '../../results/survey-shape';

/**
 * Which questions and groups a question or comment block shows (). Filters read only the survey version
 * and the template, never a cell, so what a block holds cannot depend on a
 * withheld result. Order is always the version's, and groups'
 * the fixed order, whatever order the template lists them in.
 */

const allows = <T>(chosen: readonly T[] | null, value: T): boolean =>
  chosen === null || chosen.includes(value);

function sectionOf(
  sections: readonly ShapeSection[] | undefined,
  questionId: QuestionId,
): SectionId {
  const section = sections?.find(({ questionIds }) =>
    questionIds.includes(questionId),
  );
  if (!section) {
    throw new RangeError(`The section of question ${questionId} is not known`);
  }
  return section.sectionId;
}

/** The questions a *Question by question* block shows: each passes every filter set. */
export function filteredQuestions(
  questions: readonly QuestionResults[],
  filter: QuestionFilter,
  sections: readonly ShapeSection[] | undefined,
): readonly QuestionResults[] {
  return questions.filter(
    (question) =>
      allows(filter.categories, question.category) &&
      allows(filter.questionTypes, question.type) &&
      (filter.sectionIds === null ||
        filter.sectionIds.includes(sectionOf(sections, question.id))),
  );
}

/** The text questions a *Comments* block shows, in the version's order. */
export function commentQuestions(
  questions: readonly QuestionResults[],
  block: Pick<CommentsBlock, 'questionIds'>,
): readonly QuestionId[] {
  return questions
    .filter(
      (question) =>
        question.type === 'TEXT' && allows(block.questionIds, question.id),
    )
    .map(({ id }) => id);
}

/** The groups a *Comments* block shows: those the cycle uses that the template chose, in the fixed order. */
export function commentGroups(
  groups: readonly ReportGroup[],
  block: Pick<CommentsBlock, 'groups'>,
): readonly RaterGroupType[] {
  return groups
    .map(({ raterGroupType }) => raterGroupType)
    .filter((group) => allows(block.groups, group));
}
