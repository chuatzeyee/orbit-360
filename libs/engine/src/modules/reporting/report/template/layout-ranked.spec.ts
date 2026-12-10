import type { ListedItemView } from '@orbit360/contract';
import { highestAndLowest } from './layout-ranked';

/** The rule for *Strengths and areas to develop*. */

const item = (key: string, text: string): ListedItemView => ({
  itemKind: 'QUESTION',
  key,
  name: `Question ${key}`,
  others: { outcome: 'RELEASED', text, band: null },
});

const keys = (items: readonly ListedItemView[]) => items.map(({ key }) => key);

describe('highestAndLowest', () => {
  it('one question with an others’ figure, set to 2 and 2: it is a strength once, and one sentence says there are too few for areas', () => {
    const lists = highestAndLowest(
      [item('a', '4.2')],
      { strengths: 2, areas: 2 },
      1,
    );
    expect(keys(lists.strengths)).toEqual(['a']);
    expect(lists.areas).toEqual([]);
    expect(lists.note).toBe(
      'There are not enough figures to list areas to develop.',
    );
  });

  it('four questions all at 4.2: nothing is listed and the block says the figures do not differ', () => {
    const lists = highestAndLowest(
      ['a', 'b', 'c', 'd'].map((key) => item(key, '4.2')),
      { strengths: 2, areas: 2 },
      1,
    );
    expect(lists.strengths).toEqual([]);
    expect(lists.areas).toEqual([]);
    expect(lists.note).toBe(
      'The figures from others do not differ, so nothing is listed.',
    );
  });

  it('no item with an others’ figure: one sentence, never nought', () => {
    expect(highestAndLowest([], { strengths: 1, areas: 1 }, 1)).toEqual({
      strengths: [],
      areas: [],
      note: 'There is no figure from others to list.',
    });
  });

  it('with 1 and 1 it is today’s highest and lowest: the first of the highest, the last of the lowest', () => {
    const lists = highestAndLowest(
      [item('a', '3.0'), item('b', '4.5'), item('c', '4.5'), item('d', '3.0')],
      { strengths: 1, areas: 1 },
      1,
    );
    expect(keys(lists.strengths)).toEqual(['b']);
    expect(keys(lists.areas)).toEqual(['d']);
    expect(lists.note).toBeNull();
  });

  it('strengths are at most half, rounded up; areas come from the end, last first, never one equal to the lowest strength', () => {
    const lists = highestAndLowest(
      [
        item('a', '4.2'),
        item('b', '4.2'),
        item('c', '4.2'),
        item('d', '3.0'),
        item('e', '2.0'),
      ],
      { strengths: 4, areas: 4 },
      1,
    );
    expect(keys(lists.strengths)).toEqual(['a', 'b', 'c']);
    expect(keys(lists.areas)).toEqual(['e', 'd']);
    expect(lists.note).toBe(
      'There are not enough figures that differ to fill both lists.',
    );
    const stopped = highestAndLowest(
      [item('a', '4.2'), item('b', '4.2'), item('c', '4.2'), item('d', '3.0')],
      { strengths: 2, areas: 2 },
      1,
    );
    expect(keys(stopped.strengths)).toEqual(['a', 'b']);
    expect(keys(stopped.areas)).toEqual(['d']);
  });

  it('compares the figures as shown: 3.25 shown 3.3 and 3.3 are equal', () => {
    const lists = highestAndLowest(
      [item('a', '3.3'), item('b', '3.3')],
      { strengths: 1, areas: 1 },
      1,
    );
    expect(lists.strengths).toEqual([]);
    expect(lists.areas).toEqual([]);
  });

  it('works at 0 and 2 places', () => {
    expect(
      keys(
        highestAndLowest(
          [item('a', '3'), item('b', '4')],
          { strengths: 1, areas: 1 },
          0,
        ).strengths,
      ),
    ).toEqual(['b']);
    expect(
      keys(
        highestAndLowest(
          [item('a', '3.25'), item('b', '3.24')],
          { strengths: 1, areas: 1 },
          2,
        ).areas,
      ),
    ).toEqual(['b']);
  });
});
