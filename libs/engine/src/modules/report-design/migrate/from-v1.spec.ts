import type {
  DesignBlock,
  ReportBlock,
  ReportTemplateDefinition,
} from '@orbit360/contract';
import { STANDARD_REPORT_TEMPLATE_DEFINITION as STANDARD } from '../../report-template/standard-template';
import {
  canonicalOf,
  checksumOf,
} from '../../report-template/definition/canonical';
import { checkDesign } from '../check/check-design';
import { rowsOf } from '../resolve/rows-of';
import { designOf } from './design-of';
import { designFromV1 } from './from-v1';
import { blocksFromV1 } from './from-v1-blocks';
import { dataOf, layoutDefinitionOf } from './layout-definition';

const withBlocks = (
  blocks: readonly ReportBlock[],
  more: Partial<ReportTemplateDefinition> = {},
): ReportTemplateDefinition => ({
  ...STANDARD,
  blocks: [
    { kind: 'HEAD' },
    ...blocks,
    STANDARD.blocks[STANDARD.blocks.length - 1],
  ],
  ...more,
});

const kindsOf = (blocks: readonly DesignBlock[]): string =>
  blocks.map(({ kind }) => kind).join(' ');

const text = (title: string, beside = false): ReportBlock => ({
  kind: 'TEXT',
  beside,
  title,
  text: 'One line.\n\nAnother line.',
});

describe('a version 1 definition read as a design', () => {
  it('is never changed by the reading: its canonical text and checksum stand', () => {
    const before = canonicalOf(STANDARD);
    const sum = checksumOf(STANDARD);
    designFromV1(STANDARD);
    expect(canonicalOf(STANDARD)).toBe(before);
    expect(checksumOf(STANDARD)).toBe(sum);
  });

  it('carries the data settings across untouched, absent fields left absent', () => {
    const design = designFromV1(STANDARD);
    expect(design.schemaVersion).toBe(2);
    expect(design.data).toEqual(dataOf(STANDARD));
    expect('commentsSayingNothing' in design.data).toBe(false);
    expect('copyrightLine' in design.data).toBe(false);
    const kept = designFromV1({
      ...STANDARD,
      copyrightLine: 'A line',
      minimums: { figures: 5, comments: null },
    });
    expect(kept.data.copyrightLine).toBe('A line');
    expect(kept.data.minimums.figures).toBe(5);
  });

  it('gives a design the schema accepts, for the standard template', () => {
    expect(checkDesign(designFromV1(STANDARD))).toMatchObject({ ok: true });
  });

  it('breaks the standard’s blocks over five pages, in order', () => {
    expect(
      designFromV1(STANDARD).pages.map(({ name, blocks }) => [
        name,
        [...new Set(blocks.map(({ id }) => id.split('-')[0]))].join(' '),
      ]),
    ).toEqual([
      ['Summary', 'b1 b2 b3 b4 b5'],
      ['Figures', 'b6 b7 b8'],
      ['Questions', 'b9'],
      ['Comments', 'b10'],
      ['Anonymity', 'b11'],
    ]);
  });

  it('names its pages after the definition’s parts, where it has them', () => {
    const design = designFromV1(
      withBlocks([text('One'), text('Two'), text('Three')], {
        parts: [
          { name: 'First part', firstBlockIndex: 1, lastBlockIndex: 2 },
          { name: 'Second part', firstBlockIndex: 3, lastBlockIndex: 3 },
        ],
      }),
    );
    expect(design.pages.map(({ name }) => name)).toEqual([
      'Summary',
      'First part',
      'Second part',
      'Anonymity',
    ]);
    expect(checkDesign(design)).toMatchObject({ ok: true });
  });

  it('puts two blocks that stood beside each other on one row, six columns each', () => {
    const { pages } = designFromV1(
      withBlocks([text('Left', true), text('Right')]),
    );
    const blocks = pages[0].blocks.slice(2);
    expect(blocks.map(({ id, col, span }) => `${id} ${col} ${span}`)).toEqual([
      'b2-title 1 6',
      'b3-title 7 6',
      'b2-text 1 6',
      'b3-text 7 6',
    ]);
    expect(rowsOf(blocks)).toEqual([0, 0, 1, 1]);
  });

  it('numbers the entrances in the order of reading', () => {
    for (const page of designFromV1(STANDARD).pages) {
      expect(page.blocks.map(({ motion }) => motion.order)).toEqual(
        page.blocks.map((_, at) => at),
      );
    }
    // Past the end of the stagger, the rest come on together.
    const long = designFromV1(
      withBlocks(Array.from({ length: 14 }, (_, at) => text(`Text ${at + 1}`))),
    );
    expect(long.pages[0].blocks[23].motion.order).toBe(20);
    expect(long.pages[1].blocks[0].motion.order).toBe(0);
  });

  it('runs a long page on as a second, so no page holds more than it may', () => {
    const many = Array.from({ length: 14 }, (_, at) => text(`Text ${at + 1}`));
    const design = designFromV1(withBlocks(many));
    expect(design.pages.map(({ blocks }) => blocks.length)).toEqual([24, 6, 2]);
    expect(checkDesign(design)).toMatchObject({ ok: true });
  });
});

describe('what each block of version 1 becomes', () => {
  const made = (block: ReportBlock) => blocksFromV1(block, 'b2');

  it('the head: the person’s name and the facts of the report', () => {
    const [name, facts] = made({ kind: 'HEAD' });
    expect(name).toMatchObject({ kind: 'HEADING', text: '{RATEE_NAME}' });
    expect(facts).toMatchObject({
      kind: 'FACTS',
      facts: [
        { field: 'RUN_NAME' },
        { field: 'CLOSED_ON' },
        { field: 'REPORT_LINE' },
        { field: 'DIVISION' },
      ],
    });
  });

  it('the summary: a title and four figures of three columns', () => {
    const blocks = made({ kind: 'SUMMARY', beside: false, title: 'Summary' });
    expect(kindsOf(blocks)).toBe(
      'HEADING BIG_NUMBER BIG_NUMBER BIG_NUMBER BIG_NUMBER',
    );
    expect(blocks.slice(1).map(({ col, span }) => `${col}+${span}`)).toEqual([
      '1+3',
      '4+3',
      '7+3',
      '10+3',
    ]);
    expect(blocks[1]).toMatchObject({ basisSentences: true });
  });

  it('the notice and the account: the two kinds of the anonymity block', () => {
    expect(made({ kind: 'WITHHELD_NOTICE', beside: false })).toMatchObject([
      { kind: 'ANONYMITY', variant: 'NOTICE' },
    ]);
    expect(
      made({ kind: 'ANONYMITY_ACCOUNT', beside: false, title: 'How' })[1],
    ).toMatchObject({ kind: 'ANONYMITY', variant: 'ACCOUNT' });
  });

  it('who responded: with its comment counts as set', () => {
    expect(
      made({
        kind: 'WHO_RESPONDED',
        beside: false,
        title: 'Who',
        commentCounts: true,
        commentLabel: 'Comments',
      })[1],
    ).toMatchObject({
      kind: 'WHO_RESPONDED',
      style: 'TABLE',
      commentCounts: true,
    });
  });

  it('by competency: bars of the sections, sorted as the block says', () => {
    const [, bars] = made({
      kind: 'BY_COMPETENCY',
      beside: false,
      title: 'By category',
      order: 'BY_OTHERS_FIGURE',
    });
    expect(bars).toMatchObject({
      kind: 'FIGURE',
      type: 'BARS',
      query: {
        rows: { source: 'SECTIONS', keys: null },
        series: { kind: 'ALL_OTHERS' },
        sort: { by: 'VALUE', direction: 'DESC' },
      },
    });
  });

  it('strengths and areas: the highest and the lowest, as many as the block says', () => {
    const [, strengths, areas] = made({
      kind: 'STRENGTHS_AND_AREAS',
      beside: false,
      title: 'Strengths',
      level: 'QUESTION',
      selection: { kind: 'HIGHEST_AND_LOWEST', strengths: 4, areas: 2 },
    });
    expect(strengths).toMatchObject({
      span: 6,
      query: {
        rows: { source: 'QUESTIONS', of: 'ALL' },
        pick: { kind: 'TOP', n: 4, by: 'MEAN_OF_OTHERS' },
      },
    });
    expect(areas).toMatchObject({
      col: 7,
      query: { pick: { kind: 'BOTTOM', n: 2 } },
    });
  });

  it('question by question: its switches as columns on or off', () => {
    const block: ReportBlock = {
      kind: 'QUESTION_BY_QUESTION',
      beside: false,
      title: 'Questions',
      filter: {
        sectionIds: null,
        categories: null,
        questionTypes: null,
        competencyQuestionsByMap: false,
      },
      showDistributions: false,
      showOthersFigure: true,
      showBand: false,
      showGroupFigures: true,
      bandSchemeKey: null,
    };
    expect(made(block)[1]).toMatchObject({
      kind: 'TABLE',
      style: 'INLINE_BARS',
      query: { series: { kind: 'RATER_GROUPS', groups: null } },
      extraColumns: ['MEAN_OF_OTHERS'],
    });
    expect(made({ ...block, showGroupFigures: false })[1]).toMatchObject({
      query: { series: { kind: 'ALL_OTHERS' } },
      extraColumns: [],
    });
  });

  it('comments: the same questions and groups, never pooled', () => {
    expect(
      made({
        kind: 'COMMENTS',
        beside: false,
        title: 'Comments',
        questionIds: null,
        groups: ['MANAGER'],
      })[1],
    ).toMatchObject({
      kind: 'COMMENTS',
      questions: 'ALL',
      groups: ['MANAGER'],
    });
  });

  it('text: a heading and its lines as paragraphs, as characters and never as markup', () => {
    const [heading, body] = made({
      kind: 'TEXT',
      beside: false,
      title: 'A note',
      text: 'One <b>line</b>.\n\nAnother.',
    });
    expect(heading).toMatchObject({ kind: 'HEADING', text: 'A note' });
    expect(body).toMatchObject({
      kind: 'RICH_TEXT',
      doc: {
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'One <b>line</b>.' }],
          },
          { type: 'paragraph', content: [{ type: 'text', text: 'Another.' }] },
        ],
      },
    });
  });

  it('the band legend: a key of bands for its scheme', () => {
    expect(
      made({
        kind: 'BAND_LEGEND',
        beside: false,
        title: 'Bands',
        bandSchemeKey: 'main',
      })[1],
    ).toMatchObject({ kind: 'KEY', variant: 'BANDS', bandSchemeKey: 'main' });
  });

  it('gives every block an id under the block it came from', () => {
    for (const block of STANDARD.blocks) {
      blocksFromV1(block, 'b7').forEach(({ id }) =>
        expect(id).toMatch(/^b7-[a-z]+$/),
      );
    }
  });
});

describe('the design of a stored definition', () => {
  it('is a design as it is, and a version 1 read as one', () => {
    const design = designFromV1(STANDARD);
    expect(designOf(design)).toBe(design);
    expect(designOf(STANDARD)).toEqual(design);
  });
});

describe('the data settings of a design as version 1 reads them', () => {
  it('are the standard’s blocks with the design’s settings, and back again', () => {
    const data = { ...dataOf(STANDARD), copyrightLine: 'A line' };
    const definition = layoutDefinitionOf(data);
    expect(definition.schemaVersion).toBe(1);
    expect(definition.blocks).toBe(STANDARD.blocks);
    expect(definition.parts).toEqual([]);
    expect(dataOf(definition)).toEqual(data);
  });

  it('gives back the standard template itself from its own settings', () => {
    expect(canonicalOf(layoutDefinitionOf(dataOf(STANDARD)))).toBe(
      canonicalOf(STANDARD),
    );
  });
});
