import type {
  BlockEntrance,
  BlockMotion,
  Calculation,
  DesignBlock,
  DesignPage,
  DesignQuery,
  PageFieldRole,
  ReportRichText,
} from '@orbit360/contract';
import { formatFor } from '../check/query-rules';

/**
 * Small makers for writing a design as code: a block's place and entrance,
 * a query with every choice at its plainest, a page with every setting at
 * its plainest. The starting designs and the reading of version 1 are
 * written with these, so each says only what is its own.
 */

export const motionOf = (entrance: BlockEntrance, order = 0): BlockMotion => ({
  entrance,
  order,
  delayMs: 0,
  durationMs: null,
});

/** What every block has, at a place on the grid. */
export function at(
  id: string,
  col: number,
  span: number,
  entrance: BlockEntrance = 'RISE',
  order = 0,
): Pick<DesignBlock, 'id' | 'col' | 'span' | 'motion' | 'carry' | 'repeat'> {
  return {
    id,
    col,
    span,
    motion: motionOf(entrance, order),
    carry: null,
    repeat: null,
  };
}

/** A query with the rows and the calculation given, and every other choice at its plainest unless given. */
export function queryOf(
  rows: DesignQuery['rows'],
  calculation: Calculation,
  more: Partial<Omit<DesignQuery, 'rows' | 'calculation'>> = {},
): DesignQuery {
  return {
    rows,
    series: { kind: 'NONE' },
    calculation,
    pick: { kind: 'ALL' },
    only: 'ALL',
    sort: { by: 'AS_DEFINED', direction: 'ASC' },
    limit: null,
    format: { decimals: null, as: formatFor(calculation) },
    ...more,
  };
}

/** A page on one of the theme's surfaces, with every other setting at its plainest unless given. */
export function pageOf(
  id: string,
  name: string,
  role: PageFieldRole,
  blocks: readonly DesignBlock[],
  more: Partial<Omit<DesignPage, 'id' | 'name' | 'field' | 'blocks'>> = {},
): DesignPage {
  return {
    id,
    name,
    chapter: '',
    field: { kind: 'ROLE', role },
    align: 'TOP',
    transition: 'RISE',
    dwellMs: null,
    auto: true,
    showWhen: 'ALWAYS',
    repeat: null,
    blocks,
    ...more,
  };
}

/** Plain text as formatted text: a paragraph a line, an empty line left out. */
export function paragraphsOf(text: string): ReportRichText {
  return {
    type: 'doc',
    content: text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line !== '')
      .map((line) => ({
        type: 'paragraph' as const,
        content: [{ type: 'text' as const, text: line }],
      })),
  };
}

/** A value that cannot be changed at any depth, as a starting design must be. */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}
