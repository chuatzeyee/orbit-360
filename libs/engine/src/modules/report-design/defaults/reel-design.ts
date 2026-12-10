import type { DesignPage, ReportDesign } from '@orbit360/contract';
import {
  canonicalJsonOf,
  checksumOfJson,
} from '../../report-template/definition/canonical';
import { STANDARD_REPORT_TEMPLATE_DEFINITION } from '../../report-template/standard-template';
import { dataOf } from '../migrate/layout-definition';
import { at, deepFreeze, pageOf, queryOf } from './make';
import { COVER, HOW_TO_READ, OVERALL } from './reel-pages';
import { ORBIT_THEME } from './theme-presets';

/**
 * The reel as a design: the report as seven kinds of page in motion. Its
 * page ids are the keys the reel has always had in the address (`cover`,
 * `section-2`, `comments-4`, `comments-none`), so an address that exists
 * keeps working. Its data settings are the standard template's, unchanged.
 *
 * NEVER EDIT THIS once it is seeded. Like the standard template, its
 * definition, checksum and identifiers are fixed: reel-design.spec.ts holds
 * the checksum written out. A correction is a new template.
 */

const SECTION: DesignPage = pageOf(
  'section',
  '{SUBJECT}',
  'RAISED',
  [
    {
      ...at('section-title', 1, 8, 'WORDS', 1),
      kind: 'HEADING',
      text: '{SUBJECT}',
      level: 'TITLE',
      size: 'L',
      carry: { key: 'section', bySubject: true },
    },
    {
      ...at('section-figure', 9, 4, 'COUNT_UP', 2),
      kind: 'BIG_NUMBER',
      query: queryOf({ source: 'SUBJECT' }, 'MEAN', {
        series: { kind: 'ALL_OTHERS' },
      }),
      label: 'Others, across this section',
      countUp: true,
      basisSentences: false,
    },
    {
      ...at('section-marks', 9, 4, 'FADE', 2),
      kind: 'KEY',
      variant: 'MARKS',
      bandSchemeKey: null,
    },
    {
      ...at('section-questions', 1, 12, 'BARS_GROW', 3),
      kind: 'TABLE',
      query: queryOf({ source: 'QUESTIONS', of: 'SUBJECT' }, 'MEAN', {
        series: { kind: 'RATER_GROUPS', groups: null },
      }),
      extraColumns: ['MEAN_OF_OTHERS'],
      style: 'INLINE_BARS',
      headers: true,
      bandSchemeKey: null,
      perPage: null,
    },
  ],
  {
    chapter: 'By section',
    transition: 'WIPE',
    repeat: {
      over: 'SECTION',
      whenNone: 'SKIP',
      alternate: { field: { kind: 'ROLE', role: 'PAPER' }, transition: 'RISE' },
    },
  },
);

const STANDOUTS: DesignPage = pageOf(
  'standouts',
  'Strengths and areas to grow',
  'TINT',
  [
    {
      ...at('standouts-title', 1, 12, 'WORDS', 1),
      kind: 'HEADING',
      text: 'Strengths and areas to grow',
      level: 'TITLE',
      size: 'L',
    },
    {
      ...at('standouts-top-title', 1, 6, 'RISE', 2),
      kind: 'HEADING',
      text: 'Strengths',
      level: 'SECTION',
      size: 'M',
    },
    {
      ...at('standouts-low-title', 7, 6, 'RISE', 2),
      kind: 'HEADING',
      text: 'Areas to grow',
      level: 'SECTION',
      size: 'M',
    },
    {
      ...at('standouts-top', 1, 6, 'RISE', 3),
      kind: 'TABLE',
      query: queryOf({ source: 'SECTIONS', keys: null }, 'MEAN_OF_OTHERS', {
        pick: { kind: 'TOP', n: 1, by: 'MEAN_OF_OTHERS' },
        sort: { by: 'VALUE', direction: 'DESC' },
      }),
      extraColumns: [],
      style: 'CARDS',
      headers: false,
      bandSchemeKey: null,
      perPage: null,
    },
    {
      ...at('standouts-low', 7, 6, 'RISE', 4),
      kind: 'TABLE',
      query: queryOf({ source: 'SECTIONS', keys: null }, 'MEAN_OF_OTHERS', {
        pick: { kind: 'BOTTOM', n: 1, by: 'MEAN_OF_OTHERS' },
        sort: { by: 'VALUE', direction: 'ASC' },
      }),
      extraColumns: [],
      style: 'CARDS',
      headers: false,
      bandSchemeKey: null,
      perPage: null,
    },
    {
      ...at('standouts-gaps', 1, 12, 'RISE', 6),
      kind: 'TABLE',
      query: queryOf({ source: 'SECTIONS', keys: null }, 'GAP', {
        only: 'GAPS_AT_THRESHOLD',
      }),
      extraColumns: [],
      style: 'CARDS',
      headers: false,
      bandSchemeKey: null,
      perPage: null,
    },
  ],
  { chapter: 'Standouts', transition: 'SPLIT', showWhen: 'HAS_RATINGS' },
);

const COMMENTS: DesignPage = pageOf(
  'comments',
  '{SUBJECT}',
  'PAPER',
  [
    {
      ...at('comments-title', 1, 5, 'WORDS', 1),
      kind: 'HEADING',
      text: '{SUBJECT}',
      level: 'TITLE',
      size: 'L',
    },
    {
      ...at('comments-prompt', 1, 5, 'RISE', 2),
      kind: 'RICH_TEXT',
      doc: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'field', attrs: { name: 'SUBJECT_TEXT' } }],
          },
        ],
      },
    },
    {
      ...at('comments-said', 6, 7, 'RISE', 3),
      kind: 'COMMENTS',
      questions: 'SUBJECT',
      groups: null,
      perPage: null,
    },
  ],
  {
    chapter: 'In their words',
    showWhen: 'HAS_COMMENTS',
    repeat: {
      over: 'QUESTION_WITH_COMMENTS',
      whenNone: 'ONE_PAGE_SAYING_SO',
      alternate: {
        field: { kind: 'ROLE', role: 'RAISED' },
        transition: 'WIPE',
      },
    },
  },
);

const CLOSING: DesignPage = pageOf(
  'closing',
  'Closing',
  'DEEP',
  [
    {
      ...at('closing-title', 1, 7, 'WORDS', 1),
      kind: 'HEADING',
      text: 'That is the whole report',
      level: 'TITLE',
      size: 'L',
    },
    {
      ...at('closing-ring', 8, 5, 'DRAW', 2),
      kind: 'MARK',
      variant: 'PAGES_RING',
      lines: ['The report of', '{RATEE_NAME}', '{RUN_NAME}'],
    },
    {
      ...at('closing-what', 1, 7, 'RISE', 3),
      kind: 'HEADING',
      text: 'What to do with it',
      level: 'LABEL',
      size: 'M',
    },
    {
      ...at('closing-steps', 1, 7, 'RISE', 4),
      kind: 'RICH_TEXT',
      doc: {
        type: 'doc',
        content: [
          {
            type: 'orderedList',
            content: [
              'Note what surprised you, and what did not',
              'Choose one strength to lean on and one habit to work at',
              'Set a date to look at this again, and see what has moved',
            ].map((text) => ({
              type: 'listItem' as const,
              content: [
                {
                  type: 'paragraph' as const,
                  content: [{ type: 'text' as const, text }],
                },
              ],
            })),
          },
        ],
      },
    },
    { ...at('closing-copyright', 1, 12, 'FADE', 8), kind: 'COPYRIGHT' },
  ],
  { align: 'STORY', transition: 'SPLIT', auto: false },
);

export const REEL_REPORT_DESIGN: ReportDesign = deepFreeze({
  schemaVersion: 2,
  data: dataOf(STANDARD_REPORT_TEMPLATE_DEFINITION),
  theme: ORBIT_THEME,
  motion: { pace: 'REGULAR', dwellMs: 6000 },
  pages: [COVER, HOW_TO_READ, OVERALL, SECTION, STANDOUTS, COMMENTS, CLOSING],
});

/** The canonical form a migration stores as the reel's one version. */
export const REEL_REPORT_DESIGN_CANONICAL: string =
  canonicalJsonOf(REEL_REPORT_DESIGN);

/** SHA-256 of the canonical form: the version's content checksum. */
export const REEL_REPORT_DESIGN_CHECKSUM: string =
  checksumOfJson(REEL_REPORT_DESIGN);
