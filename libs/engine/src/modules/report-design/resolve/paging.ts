import type {
  CommentsGroupView,
  CommentsView,
  DesignBlock,
  DesignBlockView,
  FigureView,
  TableView,
} from '@orbit360/contract';

/**
 * Paging by count: a block with rows to a page runs a long list over
 * continuation pages. A page has at most one such block (the schema refuses
 * two), and every other block of the page is drawn again on each
 * continuation, so a continuation reads as the same page going on.
 */

const chunksOf = <T>(
  items: readonly T[],
  size: number,
): readonly (readonly T[])[] => {
  const chunks: T[][] = [];
  for (let at = 0; at < items.length; at += size) {
    chunks.push(items.slice(at, at + size));
  }
  return chunks.length === 0 ? [[]] : chunks;
};

interface CommentEntry {
  readonly q: number;
  readonly g: number;
  /** One released comment; `null` for a marker, which stands once. */
  readonly comment: string | null;
}

/** A comments view over its pages: so many comments to each, every group still under its question. */
function commentsParts(
  view: CommentsView,
  size: number,
): readonly CommentsView[] {
  const entries = view.questions.flatMap((question, q) =>
    question.groups.flatMap((group, g): CommentEntry[] =>
      group.outcome === 'RELEASED'
        ? group.comments.map((comment) => ({ q, g, comment }))
        : [{ q, g, comment: null }],
    ),
  );
  return chunksOf(entries, size).map((chunk) => ({
    ...view,
    questions: view.questions.flatMap((question, q) => {
      const groups = question.groups.flatMap(
        (group, g): CommentsGroupView[] => {
          const here = chunk.filter((entry) => entry.q === q && entry.g === g);
          if (here.length === 0) return [];
          return group.outcome === 'RELEASED'
            ? [
                {
                  ...group,
                  comments: here.flatMap(({ comment }) =>
                    comment === null ? [] : [comment],
                  ),
                },
              ]
            : [group];
        },
      );
      return groups.length === 0 ? [] : [{ ...question, groups }];
    }),
  }));
}

function dataParts<View extends TableView | FigureView>(
  view: View,
  size: number,
): readonly View[] {
  return chunksOf(view.rows, size).map((rows) => ({ ...view, rows }));
}

/** The rows to a page a block asks for; `null` where it does not page. */
const perPageOf = (block: DesignBlock): number | null =>
  block.kind === 'TABLE' || block.kind === 'FIGURE' || block.kind === 'COMMENTS'
    ? block.perPage
    : null;

/**
 * The views of one page as one list for each page it runs over: the page
 * itself, then its continuations. `sources` are the design's blocks the
 * views were made from, one for one.
 */
export function pagedViews(
  views: readonly DesignBlockView[],
  sources: readonly DesignBlock[],
): readonly (readonly DesignBlockView[])[] {
  const at = views.findIndex((_, index) => perPageOf(sources[index]) !== null);
  if (at === -1) return [views];
  const view = views[at];
  const size = perPageOf(sources[at]) ?? 1;
  const parts: readonly DesignBlockView[] =
    view.kind === 'COMMENTS'
      ? commentsParts(view, size)
      : view.kind === 'TABLE' || view.kind === 'FIGURE'
        ? dataParts(view, size)
        : [view];
  return parts.map((part) =>
    views.map((each, index) => (index === at ? part : each)),
  );
}
