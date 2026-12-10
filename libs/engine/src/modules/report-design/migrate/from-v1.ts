import type {
  DesignBlock,
  DesignPage,
  ReportBlock,
  ReportDesign,
  ReportTemplateDefinition,
} from '@orbit360/contract';
import { DESIGN_LIMITS, DESIGN_MOTION_LIMITS } from '@orbit360/contract';
import { pageOf } from '../defaults/make';
import { ORBIT_THEME } from '../defaults/theme-presets';
import { blocksFromV1 } from './from-v1-blocks';
import { dataOf } from './layout-definition';

/**
 * A version 1 definition read as a design. Pure, and never stored in the
 * place of what it read: a version 1 stays version 1 in storage for ever.
 * The data settings cross untouched; the blocks cross one for one, in
 * order, on to pages named after the definition's parts, or after the fixed
 * page breaks below where a block is in no part.
 */

/** The page a block starts where it is in no part; a kind not listed stays on the page before it. */
const PAGE_OF: Readonly<Partial<Record<ReportBlock['kind'], string>>> = {
  HEAD: 'Summary',
  SUMMARY: 'Summary',
  HIGHLIGHTS: 'Summary',
  WHO_RESPONDED: 'Summary',
  OVERALL: 'Summary',
  BY_COMPETENCY: 'Figures',
  BY_RATER_GROUP: 'Figures',
  SPREAD: 'Figures',
  STRENGTHS_AND_AREAS: 'Figures',
  SELF_AND_OTHERS: 'Figures',
  QUESTION_BY_QUESTION: 'Questions',
  COMMENTS: 'Comments',
  ANONYMITY_ACCOUNT: 'Anonymity',
};

function pageNames(definition: ReportTemplateDefinition): readonly string[] {
  const names: string[] = [];
  definition.blocks.forEach((block, index) => {
    const part = definition.parts.find(
      ({ firstBlockIndex, lastBlockIndex }) =>
        index >= firstBlockIndex && index <= lastBlockIndex,
    );
    names.push(
      part?.name ?? PAGE_OF[block.kind] ?? names[index - 1] ?? 'Summary',
    );
  });
  return names;
}

/** One side of a row of two: every block takes the half, in order. */
const halved = (blocks: readonly DesignBlock[], col: 1 | 7): DesignBlock[] =>
  blocks.map((block) => ({ ...block, col, span: 6 }));

/** Two runs of blocks side by side: a row holds one of each while both last. */
function beside(
  left: readonly DesignBlock[],
  right: readonly DesignBlock[],
): readonly DesignBlock[] {
  const [first, second] = [halved(left, 1), halved(right, 7)];
  return Array.from(
    { length: Math.max(first.length, second.length) },
    (_, row) =>
      [first[row], second[row]].filter((block) => block !== undefined),
  ).flat();
}

function blocksOfPage(
  definition: ReportTemplateDefinition,
  indexes: readonly number[],
): readonly DesignBlock[] {
  const made = indexes.map((index) => ({
    block: definition.blocks[index],
    blocks: blocksFromV1(definition.blocks[index], `b${index + 1}`),
  }));
  const out: DesignBlock[] = [];
  for (let at = 0; at < made.length; at += 1) {
    const { block, blocks } = made[at];
    const next = made[at + 1];
    if (block.kind !== 'HEAD' && block.beside && next !== undefined) {
      out.push(...beside(blocks, next.blocks));
      at += 1;
    } else {
      out.push(...blocks);
    }
  }
  return out;
}

/** The entrances of a page numbered in the order of reading, as far as the stagger goes. */
const inOrder = (blocks: readonly DesignBlock[]): readonly DesignBlock[] =>
  blocks.map((block, order) => ({
    ...block,
    motion: {
      ...block.motion,
      order: Math.min(order, DESIGN_MOTION_LIMITS.orderMax),
    },
  }));

/** Pages of at most the blocks a page may hold: a long page goes on as a second. */
function split(
  blocks: readonly DesignBlock[],
): readonly (readonly DesignBlock[])[] {
  const size = DESIGN_LIMITS.blocksPerPage;
  return Array.from({ length: Math.ceil(blocks.length / size) || 1 }, (_, at) =>
    blocks.slice(at * size, (at + 1) * size),
  );
}

export function designFromV1(
  definition: ReportTemplateDefinition,
): ReportDesign {
  const names = pageNames(definition);
  const runs: { name: string; indexes: number[] }[] = [];
  names.forEach((name, index) => {
    const last = runs[runs.length - 1];
    if (last !== undefined && last.name === name) last.indexes.push(index);
    else runs.push({ name, indexes: [index] });
  });
  const pages: DesignPage[] = runs
    .flatMap(({ name, indexes }) =>
      split(blocksOfPage(definition, indexes)).map((blocks) => ({
        name,
        blocks: inOrder(blocks),
      })),
    )
    .map(({ name, blocks }, index) =>
      pageOf(
        `p${index + 1}`,
        name.trim().slice(0, 80) || 'Page',
        'PAPER',
        blocks,
        {
          transition: 'CUT',
        },
      ),
    );
  return {
    schemaVersion: 2,
    data: dataOf(definition),
    theme: ORBIT_THEME,
    motion: { pace: 'REGULAR', dwellMs: 6000 },
    pages: pages.slice(0, DESIGN_LIMITS.pages),
  };
}
