// The layout of a resolved page. The order of its blocks is the order of reading; where
// a run of blocks falls into groups of columns that share none, the groups stand side by
// side as stacks, each read down before the next, so a tall block beside a short one
// leaves no gap under the short one. A block that crosses the groups ends the run.
// Pure, and the same for the stage, the document and paper.
import type { DesignBlockView } from '@orbit360/contract';

/** What the layout reads of a block. */
export type Placed = Pick<DesignBlockView, 'id' | 'kind' | 'col' | 'span'> &
  Partial<Pick<DesignBlockView, 'stand'>>;

export type LayoutNode<B extends Placed = DesignBlockView> =
  | { readonly kind: 'block'; readonly view: B }
  | { readonly kind: 'split'; readonly stacks: readonly Stack<B>[] };

/**
 * Where a stack stands in its split: at the top; at the top and held there while a
 * longer stack beside it scrolls (text alone); in the middle (a mark alone); or at the
 * foot (a title alone, level with the last line of what stands beside it).
 */
export type StackAlign = 'start' | 'rail' | 'centre' | 'end';

export interface Stack<B extends Placed = DesignBlockView> {
  readonly col: number;
  readonly span: number;
  readonly align: StackAlign;
  readonly nodes: readonly LayoutNode<B>[];
}

interface Group {
  readonly from: number;
  readonly to: number;
}

/** The groups of columns a run of blocks falls into: blocks that share a column are in one group. */
function groupsOf(blocks: readonly Placed[]): readonly Group[] {
  const spans = blocks
    .map(({ col, span }) => ({ from: col, to: col + span - 1 }))
    .sort((a, b) => a.from - b.from);
  return spans.reduce<Group[]>((groups, each) => {
    const last = groups[groups.length - 1];
    if (last && each.from <= last.to) {
      groups[groups.length - 1] = {
        from: last.from,
        to: Math.max(last.to, each.to),
      };
      return groups;
    }
    return [...groups, each];
  }, []);
}

const TEXT = new Set<string>(['HEADING', 'RICH_TEXT', 'FACTS', 'SEPARATOR']);
const MARKS = new Set<string>(['MARK', 'WHO_RESPONDED']);

const STANDS = { TOP: 'start', MIDDLE: 'centre', BOTTOM: 'end' } as const;

function alignOf(blocks: readonly Placed[]): StackAlign {
  // Where the design says where a block of the stack stands, the first that says so decides.
  for (const { stand } of blocks) {
    if (stand !== undefined && stand !== 'FOOT') return STANDS[stand];
  }
  if (blocks.every(({ kind }) => MARKS.has(kind))) {
    return 'centre';
  }
  if (blocks.every(({ kind }) => kind === 'HEADING')) {
    return 'end';
  }
  return blocks.every(({ kind }) => TEXT.has(kind)) ? 'rail' : 'start';
}

function nodesOf<B extends Placed>(blocks: readonly B[]): LayoutNode<B>[] {
  const nodes: LayoutNode<B>[] = [];
  let at = 0;
  while (at < blocks.length) {
    // The longest run from here that still falls into more than one group.
    let end = at;
    for (let to = blocks.length - 1; to > at; to -= 1) {
      if (groupsOf(blocks.slice(at, to + 1)).length > 1) {
        end = to;
        break;
      }
    }
    if (end === at) {
      nodes.push({ kind: 'block', view: blocks[at] });
    } else {
      const run = blocks.slice(at, end + 1);
      nodes.push({
        kind: 'split',
        stacks: groupsOf(run).map(({ from, to }) => {
          const inside = run.filter(({ col }) => col >= from && col <= to);
          return {
            col: from,
            span: to - from + 1,
            align: alignOf(inside),
            nodes: nodesOf(inside),
          };
        }),
      });
    }
    at = end + 1;
  }
  return nodes;
}

/** A page's blocks as one stack over the twelve columns. */
export function layoutOf<B extends Placed>(blocks: readonly B[]): Stack<B> {
  return { col: 1, span: 12, align: 'start', nodes: nodesOf(blocks) };
}

const CLOSING = new Set<string>(['COPYRIGHT', 'PAGE_NUMBER']);

const blocksIn = <B extends Placed>(node: LayoutNode<B>): readonly B[] =>
  node.kind === 'block'
    ? [node.view]
    : node.stacks.flatMap((stack) => stack.nodes.flatMap(blocksIn));

/**
 * The node of a page from which everything is pinned to its foot: the first that holds
 * a block the design pins there; failing that, where the closing run of page numbers and
 * copyright lines begins, if the page ends with one and holds something else before it.
 * `null` where nothing is pinned.
 */
export function footOf<B extends Placed>(page: Stack<B>): number | null {
  const asked = page.nodes.findIndex((node) =>
    blocksIn(node).some(({ stand }) => stand === 'FOOT'),
  );
  if (asked !== -1) return asked;
  let from = page.nodes.length;
  while (
    from > 0 &&
    blocksIn(page.nodes[from - 1]).every(({ kind }) => CLOSING.has(kind))
  ) {
    from -= 1;
  }
  return from > 0 && from < page.nodes.length ? from : null;
}
