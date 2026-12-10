import type {
  HighlightsBlockView,
  ShownFigure,
  StrengthsAndAreasBlockView,
} from '@orbit360/contract';
import { blockOf } from '../../../report-view/layout-find';
import { NEUE_REPORTS } from '../../testing/neue-reports';
import {
  withAdded,
  withBlock,
  withoutBlock,
} from '../../testing/neue-templates';
import { standoutsModel } from './standouts.model';
import { STANDOUTS_WORDS } from './standouts.words';

const figure = (text: string): ShownFigure => ({
  outcome: 'RELEASED',
  text,
  band: null,
});

const question = NEUE_REPORTS.full.questions.find(
  (entry) => entry.type === 'RATING' && entry.others !== null,
);

const LISTS: StrengthsAndAreasBlockView = {
  kind: 'STRENGTHS_AND_AREAS',
  title: 'Where to build',
  beside: false,
  level: 'QUESTION',
  strengths: [
    {
      itemKind: 'QUESTION',
      key: question?.id ?? '',
      name: 'A question the server listed',
      others: figure('4.6'),
    },
    {
      itemKind: 'COMPETENCY',
      key: 'k-2',
      name: 'A competency of the template',
      others: {
        ...figure('4.4'),
        band: {
          bandSetKey: 'b',
          position: 3,
          label: 'Well established',
          meaning: 'STRENGTH',
        },
      },
    },
  ],
  areas: [],
  countsPerMap: null,
  note: 'The figures do not differ enough to list areas.',
};

const highlightsOf = (
  report: (typeof NEUE_REPORTS)['full'],
): HighlightsBlockView => {
  const block = blockOf(report.layout, 'HIGHLIGHTS');
  if (!block) {
    throw new Error('the fixture has highlights');
  }
  return block;
};

describe('the model of strengths and areas to grow', () => {
  it('draws the highlights the server made, each with its sentence, and ranks nothing itself', () => {
    const report = NEUE_REPORTS.full;
    const block = highlightsOf(report);
    const model = standoutsModel(report);
    const all = [...model.strengths, ...model.grow];
    expect(all).toHaveLength(block.items.length);
    for (const card of block.items) {
      const item = all.find(
        (entry) => entry.key === `${card.kind} ${card.key}`,
      );
      expect(item).toMatchObject({
        name: card.name,
        sentence: card.sentence,
        label: STANDOUTS_WORDS.kinds[card.kind],
        text: null,
      });
    }
    expect(model.title).toBe(STANDOUTS_WORDS.title);
  });

  it('sets the highest and a hidden strength under strengths, the lowest and a blind spot under areas to grow', () => {
    const report = withBlock(NEUE_REPORTS.full, 'HIGHLIGHTS', (block) => ({
      ...block,
      items: (
        ['BLIND_SPOT', 'HIGHEST', 'LOWEST', 'HIDDEN_STRENGTH'] as const
      ).map((kind) => ({
        kind,
        itemKind: 'COMPETENCY',
        key: kind,
        name: `Section ${kind}`,
        sentence: `Sentence ${kind}.`,
      })),
      noGap: null,
    }));
    const model = standoutsModel(report);
    expect(model.strengths.map((item) => item.label)).toEqual([
      STANDOUTS_WORDS.kinds.HIGHEST,
      STANDOUTS_WORDS.kinds.HIDDEN_STRENGTH,
    ]);
    expect(model.grow.map((item) => item.label)).toEqual([
      STANDOUTS_WORDS.kinds.BLIND_SPOT,
      STANDOUTS_WORDS.kinds.LOWEST,
    ]);
    // A gap is on the page, so the server's line on what a gap is stands with it.
    expect(model.notes).toEqual([highlightsOf(report).note]);
  });

  it('says the server sentence that there is no gap, where it sends one', () => {
    const report = withBlock(NEUE_REPORTS.full, 'HIGHLIGHTS', (block) => ({
      ...block,
      items: block.items.filter(
        (card) => card.kind === 'HIGHEST' || card.kind === 'LOWEST',
      ),
      noGap: 'No gap of 1.0 or more between self and others.',
    }));
    expect(standoutsModel(report).notes).toEqual([
      'No gap of 1.0 or more between self and others.',
    ]);
  });

  it('places the mark of a section where its figure stands, and none for an item with no place on a scale', () => {
    const report = NEUE_REPORTS.full;
    const model = standoutsModel(report);
    for (const item of [...model.strengths, ...model.grow]) {
      expect(item.at).toBeGreaterThanOrEqual(0);
      expect(item.at).toBeLessThanOrEqual(1);
    }
    const other = withBlock(report, 'HIGHLIGHTS', (block) => ({
      ...block,
      items: block.items.map((card) => ({ ...card, name: 'Not a section' })),
    }));
    expect(standoutsModel(other).strengths[0].at).toBeNull();
  });

  it('draws the template lists in place of the highlights where the layout has them, as the server listed them', () => {
    const report = withAdded(NEUE_REPORTS.full, LISTS);
    const model = standoutsModel(report);
    expect(model.title).toBe('Where to build');
    expect(model.strengths).toEqual([
      {
        key: `QUESTION ${question?.id}`,
        label: null,
        name: 'A question the server listed',
        text: '4.6',
        band: null,
        sentence: null,
        at: expect.any(Number),
      },
      {
        key: 'COMPETENCY k-2',
        label: null,
        name: 'A competency of the template',
        text: '4.4',
        band: 'Well established',
        sentence: null,
        at: null,
      },
    ]);
    expect(model.grow).toEqual([]);
    expect(model.notes).toEqual([
      'The figures do not differ enough to list areas.',
    ]);
  });

  it('keeps the order the server gave a list, whatever the figures say', () => {
    const report = withAdded(NEUE_REPORTS.full, {
      ...LISTS,
      strengths: [
        { ...LISTS.strengths[0], key: 'a', others: figure('3.0') },
        { ...LISTS.strengths[0], key: 'b', others: figure('4.9') },
        { ...LISTS.strengths[0], key: 'c', others: figure('3.0') },
      ],
    });
    expect(standoutsModel(report).strengths.map((item) => item.text)).toEqual([
      '3.0',
      '4.9',
      '3.0',
    ]);
  });

  it('holds nothing where the layout has neither list', () => {
    const model = standoutsModel(withoutBlock(NEUE_REPORTS.full, 'HIGHLIGHTS'));
    expect(model.strengths).toEqual([]);
    expect(model.grow).toEqual([]);
    expect(model.notes).toEqual([]);
  });

  it('holds nothing of a group that is not shown: every word is one the layout sent', () => {
    const report = NEUE_REPORTS.peersWithheld;
    const sent = JSON.stringify(report.layout);
    const model = standoutsModel(report);
    for (const item of [...model.strengths, ...model.grow]) {
      expect(sent).toContain(JSON.stringify(item.name));
      expect(sent).toContain(JSON.stringify(item.sentence));
    }
  });
});
