import type { DesignPage } from '@orbit360/contract';
import { at, pageOf, queryOf } from './make';

/**
 * The reel's first pages: the cover, how to read the report, the overall
 * picture. Fields, entrances and the order of the stagger are the reel's
 * as it was first made by hand.
 */

const CHAPTER = { start: 'Start', picture: 'The picture' } as const;

export const COVER: DesignPage = pageOf(
  'cover',
  'Cover',
  'PAPER',
  [
    {
      ...at('cover-name', 1, 7, 'WORDS', 1),
      kind: 'HEADING',
      text: '{RATEE_NAME}',
      level: 'TITLE',
      size: 'XL',
      carry: { key: 'name', bySubject: false },
    },
    {
      ...at('cover-rings', 8, 5, 'DRAW', 2),
      kind: 'WHO_RESPONDED',
      style: 'ORBIT',
      commentCounts: false,
    },
    {
      ...at('cover-role', 1, 7, 'RISE', 3),
      kind: 'HEADING',
      text: '{JOB_TITLE}',
      level: 'LABEL',
      size: 'L',
    },
    {
      ...at('cover-facts', 1, 7, 'RISE', 4),
      kind: 'FACTS',
      facts: [
        { label: 'Cycle', field: 'RUN_NAME' },
        { label: 'Closed on', field: 'CLOSED_ON' },
        { label: 'Report', field: 'REPORT_LINE' },
        { label: 'Division', field: 'DIVISION' },
      ],
    },
  ],
  { chapter: CHAPTER.start, align: 'STORY' },
);

export const HOW_TO_READ: DesignPage = pageOf(
  'how-to-read',
  'How to read this',
  'ACCENT',
  [
    {
      ...at('how-title', 1, 12, 'WORDS', 1),
      kind: 'HEADING',
      text: 'How to read this',
      level: 'TITLE',
      size: 'L',
    },
    {
      ...at('how-who-title', 1, 5, 'RISE', 2),
      kind: 'HEADING',
      text: 'Who answered',
      level: 'LABEL',
      size: 'M',
    },
    {
      ...at('how-anonymity-title', 6, 4, 'RISE', 3),
      kind: 'HEADING',
      text: 'How anonymity works',
      level: 'LABEL',
      size: 'M',
    },
    {
      ...at('how-scale-title', 10, 3, 'RISE', 4),
      kind: 'HEADING',
      text: 'The scale',
      level: 'LABEL',
      size: 'M',
    },
    {
      ...at('how-who', 1, 5, 'RISE', 3),
      kind: 'WHO_RESPONDED',
      style: 'TABLE',
      commentCounts: false,
    },
    {
      ...at('how-anonymity', 6, 4, 'RISE', 4),
      kind: 'ANONYMITY',
      variant: 'ACCOUNT',
    },
    {
      ...at('how-scale', 10, 3, 'BARS_GROW', 5),
      kind: 'KEY',
      variant: 'SCALE',
      bandSchemeKey: null,
    },
  ],
  { chapter: CHAPTER.start, align: 'STORY', transition: 'WIPE' },
);

export const OVERALL: DesignPage = pageOf(
  'overall',
  'The overall picture',
  'DEEP',
  [
    {
      ...at('overall-title', 1, 6, 'WORDS', 1),
      kind: 'HEADING',
      text: 'The overall picture',
      level: 'TITLE',
      size: 'L',
    },
    {
      ...at('overall-sections-title', 7, 6, 'RISE', 3),
      kind: 'HEADING',
      text: 'By section',
      level: 'LABEL',
      size: 'M',
    },
    {
      ...at('overall-figure', 1, 6, 'COUNT_UP', 2),
      kind: 'BIG_NUMBER',
      query: queryOf({ source: 'OVERALL' }, 'MEAN_OF_OTHERS'),
      label: 'How others rated',
      countUp: true,
      basisSentences: true,
    },
    {
      ...at('overall-sections', 7, 6, 'BARS_GROW', 4),
      kind: 'TABLE',
      query: queryOf({ source: 'SECTIONS', keys: null }, 'MEAN', {
        series: { kind: 'ALL_OTHERS' },
      }),
      extraColumns: [],
      style: 'INLINE_BARS',
      headers: false,
      bandSchemeKey: null,
      perPage: null,
      carry: { key: 'section', bySubject: true },
    },
    {
      ...at('overall-pair', 1, 5, 'DRAW', 3),
      kind: 'FIGURE',
      query: queryOf({ source: 'OVERALL' }, 'MEAN', {
        series: { kind: 'SELF_AND_OTHERS' },
      }),
      type: 'DOT_PLOT',
      bandSchemeKey: null,
      perPage: null,
    },
  ],
  { chapter: CHAPTER.picture, align: 'STORY', showWhen: 'HAS_RATINGS' },
);
