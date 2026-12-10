import type { DesignBlock, DesignQuery, ReportBlock } from '@orbit360/contract';
import { at, paragraphsOf, queryOf } from '../defaults/make';

/**
 * What each block of version 1 becomes in a design. Each maker gives the
 * blocks of a full row, in order; the page maker (from-v1.ts) halves them
 * where version 1 stood two blocks beside each other.
 *
 * What a design cannot say and so is not carried: the maps level of the
 * rater group block (its rows become the sections), strengths and areas
 * chosen by band (they become the highest and the lowest three), the
 * distributions of the question block, and a question filter (every
 * question is listed). None of these is in the standard template.
 */

/** A block without its identifier's prefix: `id` is the part after the block's own. */
export type Made = DesignBlock;

const SECTIONS = { source: 'SECTIONS', keys: null } as const;
const GROUPS = { kind: 'RATER_GROUPS', groups: null } as const;

function title(id: string, text: string): Made {
  return {
    ...at(`${id}-title`, 1, 12, 'RISE'),
    kind: 'HEADING',
    text,
    level: 'SECTION',
    size: 'M',
  };
}

function table(
  id: string,
  query: DesignQuery,
  more: Partial<{
    extraColumns: readonly ('MEAN_OF_OTHERS' | 'GAP')[];
    style: 'ROWS' | 'CARDS' | 'INLINE_BARS';
    headers: boolean;
    bandSchemeKey: string | null;
    col: number;
    span: number;
  }> = {},
): Made {
  return {
    ...at(id, more.col ?? 1, more.span ?? 12, 'RISE'),
    kind: 'TABLE',
    query,
    extraColumns: more.extraColumns ?? [],
    style: more.style ?? 'ROWS',
    headers: more.headers ?? true,
    bandSchemeKey: more.bandSchemeKey ?? null,
    perPage: null,
  };
}

function bigNumber(
  id: string,
  col: number,
  calculation: 'MEAN_OF_OTHERS' | 'SELF' | 'GAP' | 'RESPONSE_COUNT',
  label: string,
  basisSentences = false,
): Made {
  return {
    ...at(id, col, 3, 'RISE'),
    kind: 'BIG_NUMBER',
    query: queryOf({ source: 'OVERALL' }, calculation),
    label,
    countUp: false,
    basisSentences,
  };
}

const ranked = (
  rows: DesignQuery['rows'],
  kind: 'TOP' | 'BOTTOM',
  n: number,
): DesignQuery =>
  queryOf(rows, 'MEAN_OF_OTHERS', {
    pick: { kind, n, by: 'MEAN_OF_OTHERS' },
    sort: { by: 'VALUE', direction: kind === 'TOP' ? 'DESC' : 'ASC' },
  });

/** The blocks one block of version 1 becomes, with identifiers under `id`. */
export function blocksFromV1(block: ReportBlock, id: string): readonly Made[] {
  switch (block.kind) {
    case 'HEAD':
      return [
        {
          ...at(`${id}-name`, 1, 12, 'RISE'),
          kind: 'HEADING',
          text: '{RATEE_NAME}',
          level: 'TITLE',
          size: 'XL',
        },
        {
          ...at(`${id}-facts`, 1, 12, 'RISE'),
          kind: 'FACTS',
          facts: [
            { label: 'Cycle', field: 'RUN_NAME' },
            { label: 'Closed on', field: 'CLOSED_ON' },
            { label: 'Report', field: 'REPORT_LINE' },
            { label: 'Division', field: 'DIVISION' },
          ],
        },
      ];
    case 'SUMMARY':
      return [
        title(id, block.title),
        bigNumber(
          `${id}-others`,
          1,
          'MEAN_OF_OTHERS',
          'How others rated',
          true,
        ),
        bigNumber(`${id}-self`, 4, 'SELF', 'Self'),
        bigNumber(`${id}-gap`, 7, 'GAP', 'Difference'),
        bigNumber(`${id}-responses`, 10, 'RESPONSE_COUNT', 'Responses'),
      ];
    case 'WITHHELD_NOTICE':
      return [
        {
          ...at(`${id}-notice`, 1, 12, 'RISE'),
          kind: 'ANONYMITY',
          variant: 'NOTICE',
        },
      ];
    case 'HIGHLIGHTS':
      return [
        title(id, block.title),
        table(`${id}-highest`, ranked(SECTIONS, 'TOP', 1), {
          style: 'CARDS',
          headers: false,
          span: 6,
        }),
        table(`${id}-lowest`, ranked(SECTIONS, 'BOTTOM', 1), {
          style: 'CARDS',
          headers: false,
          col: 7,
          span: 6,
        }),
        table(
          `${id}-gaps`,
          queryOf(SECTIONS, 'GAP', { only: 'GAPS_AT_THRESHOLD' }),
          { style: 'CARDS', headers: false },
        ),
      ];
    case 'WHO_RESPONDED':
      return [
        title(id, block.title),
        {
          ...at(`${id}-who`, 1, 12, 'RISE'),
          kind: 'WHO_RESPONDED',
          style: 'TABLE',
          commentCounts: block.commentCounts,
        },
      ];
    case 'ANONYMITY_ACCOUNT':
      return [
        title(id, block.title),
        {
          ...at(`${id}-account`, 1, 12, 'RISE'),
          kind: 'ANONYMITY',
          variant: 'ACCOUNT',
        },
      ];
    case 'OVERALL':
      return [
        title(id, block.title),
        {
          ...bigNumber(
            `${id}-others`,
            1,
            'MEAN_OF_OTHERS',
            'How others rated',
            true,
          ),
          span: block.selfBeside ? 6 : 12,
        },
        ...(block.selfBeside
          ? [
              {
                ...at(`${id}-pair`, 7, 6, 'RISE'),
                kind: 'FIGURE' as const,
                query: queryOf({ source: 'OVERALL' }, 'MEAN', {
                  series: { kind: 'SELF_AND_OTHERS' },
                }),
                type: 'DOT_PLOT' as const,
                bandSchemeKey: null,
                perPage: null,
              },
            ]
          : []),
      ];
    case 'BY_COMPETENCY':
      return [
        title(id, block.title),
        {
          ...at(`${id}-bars`, 1, 12, 'RISE'),
          kind: 'FIGURE',
          query: queryOf(SECTIONS, 'MEAN', {
            series: { kind: 'ALL_OTHERS' },
            sort:
              block.order === 'BY_OTHERS_FIGURE'
                ? { by: 'VALUE', direction: 'DESC' }
                : { by: 'AS_DEFINED', direction: 'ASC' },
          }),
          type: 'BARS',
          bandSchemeKey: null,
          perPage: null,
        },
      ];
    case 'BY_RATER_GROUP':
      return [
        title(id, block.title),
        table(`${id}-groups`, queryOf(SECTIONS, 'MEAN', { series: GROUPS }), {
          extraColumns: ['MEAN_OF_OTHERS'],
          bandSchemeKey: block.bandSchemeKey,
        }),
        table(
          `${id}-total`,
          queryOf({ source: 'OVERALL' }, 'MEAN', { series: GROUPS }),
          {
            extraColumns: ['MEAN_OF_OTHERS'],
            headers: false,
            bandSchemeKey: block.bandSchemeKey,
          },
        ),
      ];
    case 'SPREAD':
      return [
        title(id, block.title),
        {
          ...at(`${id}-tally`, 1, 12, 'RISE'),
          kind: 'FIGURE',
          query: queryOf({ source: 'SCALE_VALUES' }, 'SHARE_OF_RATINGS', {
            series: { kind: 'ALL_OTHERS' },
          }),
          type: 'TALLY',
          bandSchemeKey: null,
          perPage: null,
        },
      ];
    case 'STRENGTHS_AND_AREAS': {
      const rows: DesignQuery['rows'] =
        block.level === 'QUESTION'
          ? { source: 'QUESTIONS', of: 'ALL' }
          : SECTIONS;
      const { selection } = block;
      const [strengths, areas] =
        selection.kind === 'HIGHEST_AND_LOWEST'
          ? [selection.strengths, selection.areas]
          : [3, 3];
      return [
        title(id, block.title),
        table(`${id}-strengths`, ranked(rows, 'TOP', strengths), {
          style: 'CARDS',
          headers: false,
          span: 6,
        }),
        table(`${id}-areas`, ranked(rows, 'BOTTOM', areas), {
          style: 'CARDS',
          headers: false,
          col: 7,
          span: 6,
        }),
      ];
    }
    case 'SELF_AND_OTHERS':
      return [
        title(id, block.title),
        table(
          `${id}-pairs`,
          queryOf(
            block.level === 'QUESTION'
              ? { source: 'QUESTIONS', of: 'ALL' }
              : SECTIONS,
            'MEAN',
            { series: { kind: 'SELF_AND_OTHERS' } },
          ),
          { extraColumns: ['GAP'], style: 'INLINE_BARS' },
        ),
      ];
    case 'QUESTION_BY_QUESTION':
      return [
        title(id, block.title),
        table(
          `${id}-questions`,
          queryOf({ source: 'QUESTIONS', of: 'ALL' }, 'MEAN', {
            series: block.showGroupFigures ? GROUPS : { kind: 'ALL_OTHERS' },
          }),
          {
            extraColumns:
              block.showGroupFigures && block.showOthersFigure
                ? ['MEAN_OF_OTHERS']
                : [],
            style: 'INLINE_BARS',
            bandSchemeKey: block.showBand ? block.bandSchemeKey : null,
          },
        ),
      ];
    case 'COMMENTS':
      return [
        title(id, block.title),
        {
          ...at(`${id}-said`, 1, 12, 'RISE'),
          kind: 'COMMENTS',
          questions: block.questionIds ?? 'ALL',
          groups: block.groups,
          perPage: null,
        },
      ];
    case 'TEXT':
      return [
        title(id, block.title),
        {
          ...at(`${id}-text`, 1, 12, 'RISE'),
          kind: 'RICH_TEXT',
          doc: paragraphsOf(block.text),
        },
      ];
    case 'BAND_LEGEND':
      return [
        title(id, block.title),
        {
          ...at(`${id}-bands`, 1, 12, 'RISE'),
          kind: 'KEY',
          variant: 'BANDS',
          bandSchemeKey: block.bandSchemeKey,
        },
      ];
  }
}
