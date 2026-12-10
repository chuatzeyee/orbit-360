// What a page of comments draws: one comment question, and under it the comments of
// each group that has any released, word for word and in the order sent. A group that
// is not shown is absent from the page: no heading, no count and no word about it.
// Which questions and which groups is the template's choice: a report whose layout has
// no block of comments shows none.
import type { RateeReportDetail, RaterGroupType } from '@orbit360/contract';
import { blockOf } from '../../../report-view/layout-find';
import { isAnonymous } from '../../../report-view/stand-ins/group-words';
import { commentQuestionsIn } from '../../scene/chosen';
import { groupNameIn } from '../../scene/figures';
import { COMMENTS_WORDS } from './comments.words';

export interface CommentGroup {
  readonly group: RaterGroupType;
  readonly label: string;
  /** Whether the comments are shown as the group's own: self and the manager. */
  readonly attributed: boolean;
  /** Who wrote them, where the group is one named person; null otherwise. */
  readonly by: string | null;
  readonly comments: readonly string[];
}

export interface CommentsModel {
  readonly title: string;
  /** What was asked; null on the page that says no comment can be shown. */
  readonly prompt: string | null;
  /** The section the question stands in; null where the title already names it. */
  readonly section: string | null;
  readonly groups: readonly CommentGroup[];
  /** The words that stand where comments would; null where there are some. */
  readonly empty: string | null;
  /** The layout's own sentence about what its template leaves out; null for none. */
  readonly leftOut: string | null;
  /** More than a few comments: the page sets them closer. */
  readonly many: boolean;
  /** No more than three: each is set large, so the page does not stand empty. */
  readonly few: boolean;
}

/** More comments than this on one page and the page is set closer. */
const MANY_OVER = 8;
/** No more comments than this and each is set large. */
const FEW_MOST = 3;

export function commentsModel(
  report: RateeReportDetail,
  questionId: string | null,
): CommentsModel {
  const block = blockOf(report.layout, 'COMMENTS');
  const question = commentQuestionsIn(report).find(
    (entry) => entry.id === questionId,
  );
  if (!question) {
    return {
      title: COMMENTS_WORDS.noneTitle,
      prompt: null,
      section: null,
      groups: [],
      empty: COMMENTS_WORDS.none,
      leftOut: block?.leftOut ?? null,
      many: false,
      few: false,
    };
  }
  const allowed = new Set<RaterGroupType>(block?.groups ?? []);
  const groups = question.cells.flatMap((cell): readonly CommentGroup[] => {
    if (
      cell.outcome !== 'RELEASED' ||
      cell.comments.length === 0 ||
      !allowed.has(cell.raterGroupType)
    ) {
      return [];
    }
    const type = cell.raterGroupType;
    const who = report.groups.find((group) => group.raterGroupType === type);
    return [
      {
        group: type,
        label: groupNameIn(report, type),
        attributed: !isAnonymous(type),
        by:
          type === 'MANAGER' && who && 'rater' in who
            ? who.rater.displayName
            : null,
        comments: cell.comments,
      },
    ];
  });
  const count = groups.reduce((sum, group) => sum + group.comments.length, 0);
  return {
    title: question.title,
    prompt: question.text,
    section: question.title
      .toLowerCase()
      .includes(question.category.toLowerCase())
      ? null
      : question.category,
    groups,
    empty: groups.length === 0 ? COMMENTS_WORDS.noneHere : null,
    leftOut: block?.leftOut ?? null,
    many: count > MANY_OVER,
    few: count > 0 && count <= FEW_MOST,
  };
}
