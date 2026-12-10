import type {
  CommentCell,
  CommentsBlock,
  GroupCommentCount,
  QuestionId,
  QuestionResults,
  RaterGroupType,
  ReportBlock,
  ReportGroup,
  TextQuestionResults,
} from '@orbit360/contract';
import { commentGroups, commentQuestions } from './layout-filters';
import type { ReportWords } from './layout-labels';

/**
 * Comments by group and the number of each shown group's released comments.
 * A group that is
 * not shown has no count of any kind; a shown group has a count only where
 * its comments on every text question are themselves released, so a count
 * never stands beside a withheld comment. Leaving a group out
 * of the comments is the template's choice and is said so, never as
 * withheld: it is read from the template and the groups the cycle uses,
 * never from a cell.
 */

const cellOf = (
  question: TextQuestionResults,
  raterGroupType: RaterGroupType,
): CommentCell | undefined =>
  question.cells.find((cell) => cell.raterGroupType === raterGroupType);

const textsOf = (
  questions: readonly QuestionResults[],
): readonly TextQuestionResults[] =>
  questions.filter(
    (question): question is TextQuestionResults => question.type === 'TEXT',
  );

/** Whether a group's comments on a text question are shown by some *Comments* block of the template. */
export type CommentShown = (
  questionId: QuestionId,
  raterGroupType: RaterGroupType,
) => boolean;

/**
 * Which comments the template shows: a group's comments on a text question
 * are shown where some *Comments* block of the template shows both (report templates,). Nothing else in a report shows a comment.
 */
export function commentsShownBy(
  groups: readonly ReportGroup[],
  questions: readonly QuestionResults[],
  blocks: readonly ReportBlock[],
): CommentShown {
  const pairs = new Set(
    blocks.flatMap((block) =>
      block.kind !== 'COMMENTS'
        ? []
        : commentQuestions(questions, block).flatMap((questionId) =>
            commentGroups(groups, block).map(
              (group) => `${questionId} ${group}`,
            ),
          ),
    ),
  );
  return (questionId, raterGroupType) =>
    pairs.has(`${questionId} ${raterGroupType}`);
}

function countOf(
  group: ReportGroup,
  texts: readonly TextQuestionResults[],
  shown: CommentShown,
): GroupCommentCount[] {
  if (group.outcome !== 'SHOWN') {
    return [];
  }
  const counted = texts.filter(({ id }) => shown(id, group.raterGroupType));
  const cells = counted.map((question) =>
    cellOf(question, group.raterGroupType),
  );
  if (
    cells.length === 0 ||
    cells.some((cell) => cell === undefined || cell.outcome === 'WITHHELD')
  ) {
    return [];
  }
  const count = cells.reduce(
    (total, cell) =>
      cell?.outcome === 'RELEASED' ? total + cell.answerCount : total,
    0,
  );
  return [{ raterGroupType: group.raterGroupType, count }];
}

/**
 * The released comments of each shown group, in the fixed order, counted
 * over the comments the report shows and nothing else: a
 * group whose comments the template leaves out has no count, and neither has
 * a group whose comments on a shown question are withheld.
 */
export function commentCountsOf(
  groups: readonly ReportGroup[],
  questions: readonly QuestionResults[],
  shown: CommentShown,
): readonly GroupCommentCount[] {
  const texts = textsOf(questions);
  return groups.flatMap((group) => countOf(group, texts, shown));
}

/**
 * The report's questions with only the comments the template shows (report templates,): a text question keeps the cells of the groups
 * some *Comments* block shows for it, and no other, so a comment the
 * template leaves out never reaches the browser or a file. A rating or
 * multiple-choice question is unchanged.
 */
export function commentsSent(
  questions: readonly QuestionResults[],
  shown: CommentShown,
): readonly QuestionResults[] {
  return questions.map((question) =>
    question.type !== 'TEXT'
      ? question
      : {
          ...question,
          cells: question.cells.filter((cell) =>
            shown(question.id, cell.raterGroupType),
          ),
        },
  );
}

/** A list in words: "Self", "Self and Manager", "Self, Manager and Peers". */
function listed(names: readonly string[]): string {
  return names.length <= 1
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The sentence that the template leaves out some groups' comments, or `null` where it shows every group the cycle uses. */
export function commentsLeftOut(
  groups: readonly ReportGroup[],
  block: Pick<CommentsBlock, 'groups'>,
  words: ReportWords,
): string | null {
  const chosen = block.groups;
  if (chosen === null) {
    return null;
  }
  const left = groups
    .map(({ raterGroupType }) => raterGroupType)
    .filter((group) => !chosen.includes(group));
  return left.length === 0
    ? null
    : `This report’s template leaves out comments from ${listed(left.map((group) => words.name[group]))}.`;
}
