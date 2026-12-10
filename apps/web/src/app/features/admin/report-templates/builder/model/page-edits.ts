import {
  DESIGN_LIMITS,
  type DesignPage,
  type ReportDesign,
} from '@orbit360/contract';
import { reportDesignDefaultsMake as make } from '@orbit360/engine';
import { freshIds } from './ids';

/**
 * The edits of a design's pages, each a design in and a design out. An edit
 * that cannot be made gives the same design back.
 */

export interface PageAdded {
  readonly design: ReportDesign;
  /** Where the new page stands; `null` where the design is full. */
  readonly index: number | null;
}

const hasRoomForPage = (design: ReportDesign): boolean =>
  design.pages.length < DESIGN_LIMITS.pages;

function insertPage(
  design: ReportDesign,
  page: DesignPage,
  after: number,
): PageAdded {
  const index = Math.min(Math.max(after + 1, 0), design.pages.length);
  return {
    design: {
      ...design,
      pages: [
        ...design.pages.slice(0, index),
        page,
        ...design.pages.slice(index),
      ],
    },
    index,
  };
}

const UNTITLED = 'Untitled page';

/** A name no page has yet: "Untitled page", then "Untitled page 2". */
function freshName(design: ReportDesign): string {
  const names = new Set(design.pages.map((page) => page.name));
  if (!names.has(UNTITLED)) return UNTITLED;
  for (let n = 2; ; n += 1) {
    if (!names.has(`${UNTITLED} ${n}`)) return `${UNTITLED} ${n}`;
  }
}

/** An empty page on paper, after the page named. */
export function addPage(design: ReportDesign, after: number): PageAdded {
  if (!hasRoomForPage(design)) return { design, index: null };
  const [id] = freshIds(design, 'page');
  return insertPage(
    design,
    make.pageOf(id, freshName(design), 'PAPER', []),
    after,
  );
}

/** A copy of a page straight after it, every block with an id of its own and no carry. */
export function duplicatePage(design: ReportDesign, index: number): PageAdded {
  const page = design.pages[index];
  const blocksAfter =
    design.pages.reduce((sum, each) => sum + each.blocks.length, 0) +
    (page?.blocks.length ?? 0);
  if (!page || !hasRoomForPage(design) || blocksAfter > DESIGN_LIMITS.blocks) {
    return { design, index: null };
  }
  const [id] = freshIds(design, 'page');
  const ids = freshIds(design, 'block', page.blocks.length);
  const name = `${page.name} copy`.slice(0, DESIGN_LIMITS.pageNameLength);
  return insertPage(
    design,
    {
      ...page,
      id,
      name,
      blocks: page.blocks.map((block, at) => ({
        ...block,
        id: ids[at],
        carry: null,
      })),
    },
    index,
  );
}

/**
 * A page split in two at a block: that block and every block after it go
 * to a new page straight after, which keeps the page's field, anchor,
 * repeat and every other setting, so that what moved reads as before.
 * Nothing is split at a page's first block.
 */
export function splitPage(
  design: ReportDesign,
  index: number,
  blockId: string,
): PageAdded {
  const page = design.pages[index];
  const from = page?.blocks.findIndex(({ id }) => id === blockId) ?? -1;
  if (!page || from <= 0 || !hasRoomForPage(design)) {
    return { design, index: null };
  }
  const [id] = freshIds(design, 'page');
  const name = `${page.name} continued`.slice(0, DESIGN_LIMITS.pageNameLength);
  const kept: ReportDesign = {
    ...design,
    pages: design.pages.map((each, at) =>
      at === index ? { ...each, blocks: each.blocks.slice(0, from) } : each,
    ),
  };
  return insertPage(
    kept,
    { ...page, id, name, blocks: page.blocks.slice(from) },
    index,
  );
}

/** A page taken out. A design keeps at least one page. */
export function removePage(design: ReportDesign, index: number): ReportDesign {
  if (design.pages.length <= 1 || !design.pages[index]) return design;
  return { ...design, pages: design.pages.filter((_, at) => at !== index) };
}

/** A page moved from one place to another in the order. */
export function movePage(
  design: ReportDesign,
  from: number,
  to: number,
): ReportDesign {
  const page = design.pages[from];
  const target = Math.min(Math.max(to, 0), design.pages.length - 1);
  if (!page || target === from) return design;
  const rest = design.pages.filter((_, at) => at !== from);
  return {
    ...design,
    pages: [...rest.slice(0, target), page, ...rest.slice(target)],
  };
}

/** One page changed. The change keeps its id and its blocks' ids. */
export function changePage(
  design: ReportDesign,
  index: number,
  change: (page: DesignPage) => DesignPage,
): ReportDesign {
  const page = design.pages[index];
  if (!page) return design;
  const next = change(page);
  if (next === page) return design;
  return {
    ...design,
    pages: design.pages.map((each, at) => (at === index ? next : each)),
  };
}
