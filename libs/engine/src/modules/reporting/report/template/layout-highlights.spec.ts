import type { GapSettings } from '@orbit360/contract';
import { highlightsOf, type RatedItem } from './layout-highlights';

/** The highlights of the rule and, on figures as shown. */

const STANDARD_GAP: GapSettings = {
  threshold: 1,
  selfAboveWords: 'Others rate it lower.',
  selfBelowWords: 'Others rate it higher.',
};

const item = (
  name: string,
  others: string,
  self: string | null = null,
): RatedItem => ({
  itemKind: 'COMPETENCY',
  key: name,
  name,
  others,
  self,
});

const standard = (items: readonly RatedItem[]) =>
  highlightsOf(items, { gap: STANDARD_GAP, places: 1, plural: 'categories' });

const kindsAndNames = (items: readonly RatedItem[]) =>
  standard(items).map(({ kind, name }) => `${kind} ${name}`);

describe('highlightsOf', () => {
  it('names the highest and the lowest with today’s sentences', () => {
    expect(
      standard([item('A', '3.2'), item('B', '4.1'), item('C', '2.9')]),
    ).toEqual([
      {
        kind: 'HIGHEST',
        itemKind: 'COMPETENCY',
        key: 'B',
        name: 'B',
        sentence: 'Others average 4.1, the highest of three categories.',
      },
      {
        kind: 'LOWEST',
        itemKind: 'COMPETENCY',
        key: 'C',
        name: 'C',
        sentence: 'Others average 2.9, the lowest of three categories.',
      },
    ]);
  });

  it('has no highest and lowest with one item, or where every figure as shown is equal', () => {
    expect(standard([item('A', '3.2')])).toEqual([]);
    expect(
      standard([item('A', '4.2'), item('B', '4.2'), item('C', '4.2')]),
    ).toEqual([]);
  });

  it('among equal figures, the highest is the first in the defined order and the lowest the last', () => {
    expect(
      kindsAndNames([
        item('A', '4.0'),
        item('B', '3.0'),
        item('C', '4.0'),
        item('D', '3.0'),
      ]),
    ).toEqual(['HIGHEST A', 'LOWEST D']);
  });

  it('a hidden strength and a blind spot at or above the threshold, the widest of each, the first among equal gaps', () => {
    expect(
      standard([
        item('A', '4.0', '3.0'),
        item('B', '4.5', '3.5'),
        item('C', '2.0', '3.5'),
        item('D', '3.0', '4.5'),
      ]).map(({ kind, name, sentence }) => [kind, name, sentence]),
    ).toEqual([
      ['HIGHEST', 'B', 'Others average 4.5, the highest of four categories.'],
      ['LOWEST', 'C', 'Others average 2.0, the lowest of four categories.'],
      ['HIDDEN_STRENGTH', 'A', 'Others 4.0, self 3.0. Others rate it higher.'],
      ['BLIND_SPOT', 'C', 'Self 3.5, others 2.0. Others rate it lower.'],
    ]);
  });

  it('a gap of 0.9 as shown is no highlight; an item with no self-rating has no gap', () => {
    expect(kindsAndNames([item('A', '4.0', '3.1'), item('B', '1.0')])).toEqual([
      'HIGHEST A',
      'LOWEST B',
    ]);
  });

  it('reads the threshold and the words from the template', () => {
    const found = highlightsOf([item('A', '4.0', '3.4')], {
      gap: {
        threshold: 0.5,
        selfAboveWords: 'Self above others',
        selfBelowWords: 'Self below others',
      },
      places: 1,
      plural: 'categories',
    });
    expect(found.map(({ kind, sentence }) => [kind, sentence])).toEqual([
      ['HIDDEN_STRENGTH', 'Others 4.0, self 3.4. Self below others'],
    ]);
  });

  it('tests the gap on the figures as shown at the template’s places', () => {
    const atTwo = (others: string, self: string) =>
      highlightsOf([item('A', others, self)], {
        gap: STANDARD_GAP,
        places: 2,
        plural: 'categories',
      }).map(({ kind }) => kind);
    expect(atTwo('4.00', '3.01')).toEqual([]);
    expect(atTwo('4.00', '3.00')).toEqual(['HIDDEN_STRENGTH']);
    const atNought = highlightsOf([item('A', '3', '4')], {
      gap: STANDARD_GAP,
      places: 0,
      plural: 'categories',
    });
    expect(atNought.map(({ kind }) => kind)).toEqual(['BLIND_SPOT']);
  });
});
