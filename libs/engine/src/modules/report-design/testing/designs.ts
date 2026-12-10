import {
  ANONYMITY_VARIANTS,
  CALCULATIONS,
  FIGURE_TYPES,
  HEADING_LEVELS,
  HEADING_SIZES,
  PAGE_FIELD_ROLES,
  PAGE_TRANSITIONS,
  QUERY_ROW_SOURCES,
  QUERY_SERIES_KINDS,
  RATER_GROUP_TYPES,
  REPEAT_OVERS,
  TABLE_STYLES,
  type Calculation,
  type DesignBlock,
  type DesignPage,
  type DesignQuery,
  type QueryRowSource,
  type QueryRows,
  type QuerySeries,
  type QuerySeriesKind,
  type RaterGroupType,
  type RepeatOver,
  type ReportDesign,
} from '@orbit360/contract';
import { ENTRANCES_FOR } from '../check/motion-rules';
import {
  FIGURE_CALCULATIONS,
  pickCalculationsFor,
  seriesAllowed,
  standaloneFor,
} from '../check/query-rules';
import { BLANK_REPORT_DESIGN } from '../defaults/blank-design';
import { at, pageOf, queryOf } from '../defaults/make';

/**
 * Designs for the specs: one for every row of the query rule table, and
 * designs drawn at random from a seed, so a failure can be run again. The
 * random ones are free to be wrong; a spec keeps those the schema accepts.
 */

/** A small generator of numbers from a seed (mulberry32): the same seed, the same designs. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Draw = () => number;
const one = <T>(draw: Draw, from: readonly T[]): T =>
  from[Math.floor(draw() * from.length)];
const chance = (draw: Draw, of: number): boolean => draw() < of;

const SECTION_KEYS = ['Communication', 'Planning', 'Overall', 'Not a section'];

function groupsOf(draw: Draw): readonly RaterGroupType[] | null {
  if (chance(draw, 0.5)) return null;
  const kept = RATER_GROUP_TYPES.filter(() => chance(draw, 0.6));
  return kept.length > 0 ? kept : ['PEER'];
}

export function rowsOfSource(source: QueryRowSource, draw: Draw): QueryRows {
  switch (source) {
    case 'OVERALL':
    case 'SCALE_VALUES':
    case 'SUBJECT':
      return { source };
    case 'SECTIONS':
      return {
        source,
        keys: chance(draw, 0.6) ? null : [one(draw, SECTION_KEYS)],
      };
    case 'QUESTIONS':
      return {
        source,
        of: one(draw, [
          'ALL',
          'SUBJECT',
          { section: one(draw, SECTION_KEYS) },
        ] as const),
      };
    case 'RATER_GROUPS':
      return { source, groups: groupsOf(draw) };
    case 'ITEMS':
      return {
        source,
        items: SECTION_KEYS.filter(() => chance(draw, 0.6)).map((key) => ({
          kind: 'SECTION' as const,
          key,
        })),
      };
  }
}

export function seriesOfKind(kind: QuerySeriesKind, draw: Draw): QuerySeries {
  return kind === 'RATER_GROUPS' ? { kind, groups: groupsOf(draw) } : { kind };
}

/** A query drawn from the rule table, or now and then from outside it. */
export function queryDrawn(draw: Draw): DesignQuery {
  const source = one(draw, QUERY_ROW_SOURCES);
  const strict = chance(draw, 0.9);
  const offered = CALCULATIONS.filter(
    (each) => seriesAllowed(source, each).length > 0,
  );
  const calculation = strict ? one(draw, offered) : one(draw, CALCULATIONS);
  const kinds = seriesAllowed(source, calculation);
  const kind =
    strict && kinds.length > 0
      ? one(draw, kinds)
      : one(draw, QUERY_SERIES_KINDS);
  const ranks = pickCalculationsFor(source);
  return queryOf(rowsOfSource(source, draw), calculation, {
    series: seriesOfKind(kind, draw),
    pick:
      ranks.length > 0 && chance(draw, 0.3)
        ? {
            kind: one(draw, ['TOP', 'BOTTOM'] as const),
            n: 1 + Math.floor(draw() * 4),
            by: one(draw, ranks),
          }
        : { kind: 'ALL' },
    only: chance(draw, 0.15) ? 'GAPS_AT_THRESHOLD' : 'ALL',
    sort: {
      by: one(draw, ['AS_DEFINED', 'VALUE', 'NAME'] as const),
      direction: one(draw, ['ASC', 'DESC'] as const),
    },
    limit: chance(draw, 0.3) ? 1 + Math.floor(draw() * 5) : null,
    format: {
      decimals: one(draw, [null, 0, 1, 2] as const),
      as:
        calculation === 'SHARE_OF_SCALE' || calculation === 'SHARE_OF_RATINGS'
          ? 'PERCENT'
          : 'NUMBER',
    },
  });
}

const BLOCK_KINDS = [
  'HEADING',
  'RICH_TEXT',
  'TABLE',
  'TABLE',
  'FIGURE',
  'FIGURE',
  'BIG_NUMBER',
  'BIG_NUMBER',
  'SEPARATOR',
  'SPACER',
  'COMMENTS',
  'WHO_RESPONDED',
  'ANONYMITY',
  'PAGE_NUMBER',
  'COPYRIGHT',
  'FACTS',
  'KEY',
  'MARK',
] as const;

const FIELDS = [
  'RATEE_NAME',
  'SUBJECT',
  'SUBJECT_TEXT',
  'RESPONDENTS_SHOWN',
  'GROUP_RESPONSES',
  'COMMENTS_SHOWN',
] as const;

function blockDrawn(id: string, draw: Draw): DesignBlock {
  const kind = one(draw, BLOCK_KINDS);
  const col = 1 + Math.floor(draw() * 9);
  const base = {
    ...at(
      id,
      col,
      1 + Math.floor(draw() * (13 - col)),
      one(draw, ENTRANCES_FOR[kind]),
    ),
    repeat: chance(draw, 0.15) ? one(draw, REPEAT_OVERS) : null,
  };
  switch (kind) {
    case 'HEADING':
      return {
        ...base,
        kind,
        text: `About {${one(draw, FIELDS)}}`,
        level: one(draw, HEADING_LEVELS),
        size: one(draw, HEADING_SIZES),
      };
    case 'RICH_TEXT':
      return {
        ...base,
        kind,
        doc: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'text', text: 'Shown: ' },
                { type: 'field', attrs: { name: one(draw, FIELDS) } },
              ],
            },
          ],
        },
      };
    case 'TABLE': {
      const query = queryDrawn(draw);
      return {
        ...base,
        kind,
        query,
        extraColumns: chance(draw, 0.4)
          ? standaloneFor(query.rows.source)
              .filter(() => chance(draw, 0.3))
              .slice(0, 4)
          : [],
        style: one(draw, TABLE_STYLES),
        headers: chance(draw, 0.5),
        bandSchemeKey: null,
        perPage: chance(draw, 0.2) ? 1 + Math.floor(draw() * 3) : null,
      };
    }
    case 'FIGURE': {
      const type = one(draw, FIGURE_TYPES);
      const drawn = queryDrawn(draw);
      const fits = FIGURE_CALCULATIONS[type].filter(
        (each) => seriesAllowed(drawn.rows.source, each).length > 0,
      );
      const calculation: Calculation =
        fits.length > 0 ? one(draw, fits) : drawn.calculation;
      const kinds = seriesAllowed(drawn.rows.source, calculation);
      return {
        ...base,
        kind,
        query: {
          ...drawn,
          calculation,
          series:
            kinds.length > 0
              ? seriesOfKind(one(draw, kinds), draw)
              : drawn.series,
          format: {
            ...drawn.format,
            as:
              calculation === 'SHARE_OF_SCALE' ||
              calculation === 'SHARE_OF_RATINGS'
                ? 'PERCENT'
                : 'NUMBER',
          },
        },
        type,
        bandSchemeKey: null,
        perPage: null,
      };
    }
    case 'BIG_NUMBER': {
      const drawn = queryDrawn(draw);
      return {
        ...base,
        kind,
        query: {
          ...drawn,
          pick: { kind: 'ALL' },
          rows:
            drawn.rows.source === 'RATER_GROUPS'
              ? {
                  source: 'RATER_GROUPS',
                  groups: [one(draw, RATER_GROUP_TYPES)],
                }
              : drawn.rows.source === 'SECTIONS'
                ? { source: 'SECTIONS', keys: [one(draw, SECTION_KEYS)] }
                : drawn.rows,
        },
        label: 'A figure',
        countUp: chance(draw, 0.5),
        basisSentences: chance(draw, 0.5),
      };
    }
    case 'SEPARATOR':
      return { ...base, kind, style: 'SOLID' };
    case 'SPACER':
      return { ...base, kind, size: 'M' };
    case 'COMMENTS':
      return {
        ...base,
        kind,
        questions: one(draw, ['ALL', 'ALL', 'SUBJECT'] as const),
        groups: groupsOf(draw),
        perPage: chance(draw, 0.3) ? 1 + Math.floor(draw() * 2) : null,
      };
    case 'WHO_RESPONDED':
      return {
        ...base,
        kind,
        style: one(draw, ['TABLE', 'ORBIT'] as const),
        commentCounts: chance(draw, 0.5),
      };
    case 'ANONYMITY':
      return { ...base, kind, variant: one(draw, ANONYMITY_VARIANTS) };
    case 'PAGE_NUMBER':
      return { ...base, kind, format: 'N_OF_M' };
    case 'COPYRIGHT':
      return { ...base, kind };
    case 'FACTS':
      return {
        ...base,
        kind,
        facts: [
          { label: 'Who', field: 'RATEE_NAME' },
          { label: 'What', field: one(draw, FIELDS) },
        ],
      };
    case 'KEY':
      return {
        ...base,
        kind,
        variant: one(draw, ['SCALE', 'MARKS'] as const),
        bandSchemeKey: null,
      };
    case 'MARK':
      return {
        ...base,
        kind,
        variant: 'PAGES_RING',
        lines: chance(draw, 0.5) ? ['The report of', '{RATEE_NAME}'] : [],
      };
  }
}

function pageDrawn(index: number, draw: Draw): DesignPage {
  const over: RepeatOver | null = chance(draw, 0.5)
    ? one(draw, REPEAT_OVERS)
    : null;
  const blocks = Array.from({ length: Math.floor(draw() * 6) }, (_, b) =>
    blockDrawn(`g${index}b${b}`, draw),
  ).map((block) => (over === null ? block : { ...block, repeat: null }));
  return pageOf(
    `g${index}`,
    over === null ? `Page ${index}` : '{SUBJECT}',
    one(draw, PAGE_FIELD_ROLES),
    blocks,
    {
      transition: one(draw, PAGE_TRANSITIONS),
      showWhen: one(draw, ['ALWAYS', 'HAS_RATINGS', 'HAS_COMMENTS'] as const),
      chapter: one(draw, ['', 'One', 'Two']),
      repeat:
        over === null
          ? null
          : {
              over,
              whenNone: one(draw, ['SKIP', 'ONE_PAGE_SAYING_SO'] as const),
              alternate: chance(draw, 0.5)
                ? {
                    field: { kind: 'ROLE', role: 'RAISED' },
                    transition: 'WIPE',
                  }
                : null,
            },
    },
  );
}

/** A design drawn from a seed: up to five pages of up to five blocks, of every kind. */
export function designDrawn(seed: number): ReportDesign {
  const draw = seeded(seed);
  return {
    ...BLANK_REPORT_DESIGN,
    pages: Array.from({ length: 1 + Math.floor(draw() * 5) }, (_, index) =>
      pageDrawn(index, draw),
    ),
  };
}

/** A design of one page holding one table for a row of the rule table, under the repeat it needs. */
export function designOfQuery(query: DesignQuery): ReportDesign {
  const needs =
    query.rows.source === 'SUBJECT' ||
    (query.rows.source === 'QUESTIONS' && query.rows.of === 'SUBJECT');
  return {
    ...BLANK_REPORT_DESIGN,
    pages: [
      pageOf(
        'grid',
        'Grid',
        'PAPER',
        [
          {
            ...at('grid-table', 1, 12),
            kind: 'TABLE',
            query,
            extraColumns: [],
            style: 'ROWS',
            headers: true,
            bandSchemeKey: null,
            perPage: null,
          },
        ],
        {
          repeat: needs
            ? { over: 'SECTION', whenNone: 'SKIP', alternate: null }
            : null,
        },
      ),
    ],
  };
}

/** Every query the rule table allows, once for each source of rows, calculation and series. */
export function gridOfQueries(): readonly DesignQuery[] {
  const draw = seeded(1);
  return QUERY_ROW_SOURCES.flatMap((source) =>
    CALCULATIONS.flatMap((calculation) =>
      seriesAllowed(source, calculation).flatMap((kind) => {
        const rows: QueryRows =
          source === 'ITEMS'
            ? {
                source,
                items: [
                  { kind: 'SECTION', key: 'Communication' },
                  { kind: 'SECTION', key: 'Planning' },
                ],
              }
            : source === 'QUESTIONS'
              ? { source, of: 'ALL' }
              : source === 'SECTIONS' || source === 'RATER_GROUPS'
                ? rowsOfSource(source, () => 0)
                : rowsOfSource(source, draw);
        return [
          queryOf(rows, calculation, {
            series: kind === 'RATER_GROUPS' ? { kind, groups: null } : { kind },
          }),
        ];
      }),
    ),
  );
}
