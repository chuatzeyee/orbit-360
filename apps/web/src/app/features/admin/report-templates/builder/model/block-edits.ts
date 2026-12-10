import {
  DESIGN_LIMITS,
  type DesignBlock,
  type DesignPage,
  type ReportDesign,
  type StoredDesignBlockKind,
} from '@orbit360/contract';
import { type Place, besideOf, placeOf } from '../canvas/grid-moves';
import { freshIds } from './ids';
import { newBlock } from './new-block';

/**
 * The edits of a page's blocks, each a design in and a design out. An edit
 * that cannot be made (a block that is not there, a page that is full) gives
 * the same design back, which the history reads as nothing done.
 */

const pageAt = (design: ReportDesign, page: number): DesignPage | null =>
  design.pages[page] ?? null;

export function blockOf(
  design: ReportDesign,
  page: number,
  id: string | null,
): DesignBlock | null {
  return pageAt(design, page)?.blocks.find((block) => block.id === id) ?? null;
}

function withBlocks(
  design: ReportDesign,
  page: number,
  change: (blocks: readonly DesignBlock[]) => readonly DesignBlock[],
): ReportDesign {
  const held = pageAt(design, page);
  if (!held) return design;
  const blocks = change(held.blocks);
  if (blocks === held.blocks) return design;
  return {
    ...design,
    pages: design.pages.map((each, at) =>
      at === page ? { ...each, blocks } : each,
    ),
  };
}

const blocksIn = (design: ReportDesign): number =>
  design.pages.reduce((sum, page) => sum + page.blocks.length, 0);

/** Whether a page, and the design, have room for one more block. */
export function hasRoom(design: ReportDesign, page: number): boolean {
  const held = pageAt(design, page);
  return (
    held !== null &&
    held.blocks.length < DESIGN_LIMITS.blocksPerPage &&
    blocksIn(design) < DESIGN_LIMITS.blocks
  );
}

export interface Added {
  readonly design: ReportDesign;
  /** The id of the block added; `null` where there was no room. */
  readonly id: string | null;
}

/**
 * A new block of a kind, after the block named or at the end of the page.
 * After a block that leaves room in its row it stands beside it, in the
 * columns left; otherwise it takes the whole width.
 */
export function addBlock(
  design: ReportDesign,
  page: number,
  kind: StoredDesignBlockKind,
  after: string | null,
): Added {
  const held = pageAt(design, page);
  if (!held || !hasRoom(design, page)) return { design, id: null };
  const [id] = freshIds(design, 'block');
  const chosen = held.blocks.find((each) => each.id === after);
  const block = {
    ...newBlock(kind, id, held),
    ...(chosen ? besideOf(chosen) : {}),
  };
  return { design: insert(design, page, block, after), id };
}

function insert(
  design: ReportDesign,
  page: number,
  block: DesignBlock,
  after: string | null,
): ReportDesign {
  return withBlocks(design, page, (blocks) => {
    const at = blocks.findIndex((each) => each.id === after);
    const index = at < 0 ? blocks.length : at + 1;
    return [...blocks.slice(0, index), block, ...blocks.slice(index)];
  });
}

/** A copy of a block straight after it. A carry is not copied: a key stands once on a page. */
export function duplicateBlock(
  design: ReportDesign,
  page: number,
  id: string,
): Added {
  const block = blockOf(design, page, id);
  if (!block || !hasRoom(design, page)) return { design, id: null };
  const [copyId] = freshIds(design, 'block');
  const copy: DesignBlock = { ...block, id: copyId, carry: null };
  return { design: insert(design, page, copy, id), id: copyId };
}

export function removeBlock(
  design: ReportDesign,
  page: number,
  id: string,
): ReportDesign {
  return withBlocks(design, page, (blocks) =>
    blocks.some((block) => block.id === id)
      ? blocks.filter((block) => block.id !== id)
      : blocks,
  );
}

/** A block put at a place in its page's order, counted without it. */
export function moveBlockTo(
  design: ReportDesign,
  page: number,
  id: string,
  index: number,
): ReportDesign {
  return withBlocks(design, page, (blocks) => {
    const from = blocks.findIndex((block) => block.id === id);
    if (from < 0) return blocks;
    const rest = blocks.filter((block) => block.id !== id);
    const to = Math.min(Math.max(index, 0), rest.length);
    if (to === from) return blocks;
    return [...rest.slice(0, to), blocks[from], ...rest.slice(to)];
  });
}

/** A block moved earlier (-1) or later (+1) in its page's order. */
export function moveBlock(
  design: ReportDesign,
  page: number,
  id: string,
  by: -1 | 1,
): ReportDesign {
  const from =
    pageAt(design, page)?.blocks.findIndex((block) => block.id === id) ?? -1;
  return from < 0 ? design : moveBlockTo(design, page, id, from + by);
}

/** One block changed. The change keeps the block's kind and id. */
export function changeBlock(
  design: ReportDesign,
  page: number,
  id: string,
  change: (block: DesignBlock) => DesignBlock,
): ReportDesign {
  return withBlocks(design, page, (blocks) => {
    const at = blocks.findIndex((block) => block.id === id);
    if (at < 0) return blocks;
    const next = change(blocks[at]);
    if (next === blocks[at]) return blocks;
    return blocks.map((block, index) => (index === at ? next : block));
  });
}

/** A block put on a first column and a span, held inside the twelve. */
export function placeBlock(
  design: ReportDesign,
  page: number,
  id: string,
  place: Place,
): ReportDesign {
  const held = placeOf(place.col, place.span);
  return changeBlock(design, page, id, (block) =>
    block.col === held.col && block.span === held.span
      ? block
      : { ...block, ...held },
  );
}
