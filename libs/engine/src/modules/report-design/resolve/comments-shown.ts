import type {
  QuestionResults,
  RaterGroupType,
  ReportDesign,
  ReportGroup,
} from '@orbit360/contract';
import type { CommentShown } from '../../reporting/report/template/layout-comments';
import { blocksOf } from '../check/walk';

/**
 * Which comments a design shows: a group's comments on a text question are
 * shown where some comments block of the design shows both. The union is
 * read from the design, the questionnaire's text questions and the groups
 * the cycle uses, never from a cell, and `buildReport` sends only these, so
 * a comment a design leaves out never reaches the browser.
 */

type CommentsBlock = Extract<
  ReportDesign['pages'][number]['blocks'][number],
  { kind: 'COMMENTS' }
>;

const commentsBlocks = (
  design: Pick<ReportDesign, 'pages'>,
): readonly CommentsBlock[] =>
  blocksOf(design).flatMap(({ block }) =>
    block.kind === 'COMMENTS' ? [block] : [],
  );

/** Whether a block shows a text question: all of them, each as the subject of its repeat, or those it names. */
const showsQuestion = (block: CommentsBlock, questionId: string): boolean =>
  typeof block.questions === 'string' ||
  (block.questions as readonly string[]).includes(questionId);

const showsGroup = (block: CommentsBlock, group: RaterGroupType): boolean =>
  block.groups === null || block.groups.includes(group);

export function designCommentsShown(
  design: Pick<ReportDesign, 'pages'>,
  groups: readonly Pick<ReportGroup, 'raterGroupType'>[],
  questions: readonly Pick<QuestionResults, 'id' | 'type'>[],
): CommentShown {
  const blocks = commentsBlocks(design);
  const pairs = new Set(
    questions.flatMap((question) =>
      question.type !== 'TEXT'
        ? []
        : groups.flatMap(({ raterGroupType }) =>
            blocks.some(
              (block) =>
                showsQuestion(block, question.id) &&
                showsGroup(block, raterGroupType),
            )
              ? [`${question.id} ${raterGroupType}`]
              : [],
          ),
    ),
  );
  return (questionId, raterGroupType) =>
    pairs.has(`${questionId} ${raterGroupType}`);
}

/**
 * Whether a design shows every comment of every group, whatever the
 * questionnaire: some comments block takes every question and every group.
 * A database that cannot yet filter comments by design may publish only
 * such a design.
 */
export function showsEveryComment(
  design: Pick<ReportDesign, 'pages'>,
): boolean {
  return commentsBlocks(design).some(
    (block) => typeof block.questions === 'string' && block.groups === null,
  );
}
