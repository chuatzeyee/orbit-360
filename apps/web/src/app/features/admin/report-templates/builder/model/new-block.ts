import {
  DESIGN_MOTION_LIMITS,
  type BlockEntrance,
  type DesignBlock,
  type DesignPage,
  type StoredDesignBlockKind,
} from '@orbit360/contract';
import { reportDesignDefaultsMake as make } from '@orbit360/engine';

/**
 * A new block of each kind, with settings that pass the design's checks as
 * they are, the full width of the page. Its entrance is the one that suits
 * its kind, a step after the last block of its page.
 */
const ENTRANCE: Readonly<Record<StoredDesignBlockKind, BlockEntrance>> = {
  HEADING: 'WORDS',
  RICH_TEXT: 'RISE',
  TABLE: 'RISE',
  FIGURE: 'BARS_GROW',
  BIG_NUMBER: 'COUNT_UP',
  SEPARATOR: 'DRAW',
  SPACER: 'NONE',
  COMMENTS: 'RISE',
  WHO_RESPONDED: 'RISE',
  ANONYMITY: 'RISE',
  PAGE_NUMBER: 'FADE',
  COPYRIGHT: 'FADE',
  FACTS: 'RISE',
  KEY: 'RISE',
  MARK: 'DRAW',
};

/** The step a new block of a page comes on at: one after its last, within the limit. */
export function nextOrderOf(page: Pick<DesignPage, 'blocks'>): number {
  const last = Math.max(0, ...page.blocks.map((block) => block.motion.order));
  return Math.min(last + 1, DESIGN_MOTION_LIMITS.orderMax);
}

export function newBlock(
  kind: StoredDesignBlockKind,
  id: string,
  page: Pick<DesignPage, 'blocks'> & Partial<Pick<DesignPage, 'repeat'>>,
): DesignBlock {
  const base = make.at(id, 1, 12, ENTRANCE[kind], nextOrderOf(page));
  switch (kind) {
    case 'HEADING':
      // On a page drawn once for each subject, a heading starts as the subject's name.
      return {
        ...base,
        kind,
        text: page.repeat ? '{SUBJECT}' : 'Heading',
        level: 'SECTION',
        size: 'M',
      };
    case 'RICH_TEXT':
      return { ...base, kind, doc: make.paragraphsOf('Write here') };
    case 'TABLE':
      return {
        ...base,
        kind,
        query: make.queryOf({ source: 'SECTIONS', keys: null }, 'MEAN', {
          series: { kind: 'RATER_GROUPS', groups: null },
        }),
        extraColumns: [],
        style: 'ROWS',
        headers: true,
        bandSchemeKey: null,
        perPage: null,
      };
    case 'FIGURE':
      return {
        ...base,
        kind,
        query: make.queryOf({ source: 'SECTIONS', keys: null }, 'MEAN', {
          series: { kind: 'ALL_OTHERS' },
        }),
        type: 'BARS',
        bandSchemeKey: null,
        perPage: null,
      };
    case 'BIG_NUMBER':
      return {
        ...base,
        kind,
        query: make.queryOf({ source: 'OVERALL' }, 'MEAN_OF_OTHERS'),
        label: 'Overall average',
        countUp: true,
        basisSentences: false,
      };
    case 'SEPARATOR':
      return { ...base, kind, style: 'SOLID' };
    case 'SPACER':
      return { ...base, kind, size: 'M' };
    case 'COMMENTS':
      return { ...base, kind, questions: 'ALL', groups: null, perPage: null };
    case 'WHO_RESPONDED':
      return { ...base, kind, style: 'TABLE', commentCounts: false };
    case 'ANONYMITY':
      return { ...base, kind, variant: 'ACCOUNT' };
    case 'PAGE_NUMBER':
      return { ...base, kind, format: 'N_OF_M' };
    case 'COPYRIGHT':
      return { ...base, kind };
    case 'FACTS':
      return {
        ...base,
        kind,
        facts: [
          { label: 'Cycle', field: 'RUN_NAME' },
          { label: 'Closed', field: 'CLOSED_ON' },
        ],
      };
    case 'KEY':
      return { ...base, kind, variant: 'SCALE', bandSchemeKey: null };
    case 'MARK':
      return { ...base, kind, variant: 'PAGES_RING', lines: [] };
  }
}
