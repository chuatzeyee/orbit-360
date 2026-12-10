import type { DefinitionProblem, ReportDesign } from '@orbit360/contract';

/**
 * Where a problem is: the page and block it names, and the part of the
 * builder that puts it right. A problem's path is the engine's, into the
 * design (`pages.2.blocks.1.query.calculation`, `theme.palette.custom.light.text`).
 */
export type ProblemPanel =
  | 'NAME'
  | 'THEME'
  | 'PAGE'
  | 'CONTENT'
  | 'QUERY'
  | 'LOOK'
  | 'MOTION'
  | 'DATA'
  | 'DESIGN';

export interface ProblemPlace {
  readonly panel: ProblemPanel;
  /** The page it is on; `null` for a problem of the whole design. */
  readonly page: number | null;
  /** The id of the block it is in; `null` for a problem of a page or of the design. */
  readonly blockId: string | null;
}

const MOTION_PARTS = new Set(['motion', 'carry']);
const LOOK_PARTS = new Set(['style', 'type', 'size', 'headers', 'bandSchemeKey']);
const QUERY_PARTS = new Set(['query', 'extraColumns', 'perPage']);
const PAGE_MOTION = new Set(['transition', 'dwellMs', 'auto']);

function blockPanel(part: string | undefined): ProblemPanel {
  if (part === undefined) return 'CONTENT';
  if (MOTION_PARTS.has(part)) return 'MOTION';
  if (QUERY_PARTS.has(part)) return 'QUERY';
  if (LOOK_PARTS.has(part)) return 'LOOK';
  return 'CONTENT';
}

export function placeOfProblem(
  path: string,
  design: Pick<ReportDesign, 'pages'>,
): ProblemPlace {
  const parts = path.split('.');
  const [root] = parts;
  if (root === 'name') return { panel: 'NAME', page: null, blockId: null };
  if (root === 'theme' || root === 'motion') {
    return { panel: 'THEME', page: null, blockId: null };
  }
  if (root === 'data') return { panel: 'DATA', page: null, blockId: null };
  if (root !== 'pages' || parts[1] === undefined) {
    return { panel: 'DESIGN', page: null, blockId: null };
  }
  const page = Number(parts[1]);
  if (!Number.isInteger(page) || !design.pages[page]) {
    return { panel: 'DESIGN', page: null, blockId: null };
  }
  if (parts[2] !== 'blocks' || parts[3] === undefined) {
    return {
      panel: PAGE_MOTION.has(parts[2] ?? '') ? 'MOTION' : 'PAGE',
      page,
      blockId: null,
    };
  }
  const block = design.pages[page].blocks[Number(parts[3])];
  if (!block) return { panel: 'PAGE', page, blockId: null };
  return { panel: blockPanel(parts[4]), page, blockId: block.id };
}

/** The problems at a block, by where it stands in the design. */
export function problemsOfBlock(
  problems: readonly DefinitionProblem[],
  page: number,
  block: number,
): readonly DefinitionProblem[] {
  const at = `pages.${page}.blocks.${block}`;
  return problems.filter(
    ({ path }) => path === at || path.startsWith(`${at}.`),
  );
}

/** How many problems each page has, its blocks' among them. */
export function countByPage(
  problems: readonly DefinitionProblem[],
  pages: number,
): readonly number[] {
  const counts = Array.from({ length: pages }, () => 0);
  for (const { path } of problems) {
    const found = /^pages\.(\d+)(\.|$)/.exec(path);
    const page = found ? Number(found[1]) : -1;
    if (page >= 0 && page < pages) counts[page] += 1;
  }
  return counts;
}
