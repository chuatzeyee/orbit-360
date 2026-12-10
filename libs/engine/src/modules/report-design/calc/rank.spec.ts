import type { Worked } from './format';
import { limitOf, pickOf, sortOf, type Rankable } from './rank';

const shown = (units: number): Worked => ({
  outcome: 'RELEASED',
  text: String(units / 10),
  at: null,
  label: null,
  units,
});
const WITHHELD: Worked = { outcome: 'WITHHELD', minimum: 3 };

const row = (name: string, value: Worked | null): Rankable => ({
  name,
  by: value,
  first: value,
});

const names = (rows: readonly Rankable[]): string =>
  rows.map(({ name }) => name).join(' ');

describe('picking the highest and the lowest rows', () => {
  const rows = [
    row('a', shown(30)),
    row('b', shown(45)),
    row('c', WITHHELD),
    row('d', shown(38)),
    row('e', shown(45)),
    row('f', shown(20)),
  ];

  it('takes every row where the query picks nothing', () => {
    expect(pickOf(rows, { kind: 'ALL' })).toEqual({
      rows,
      why: null,
      ranked: 6,
    });
  });

  it('ranks the rows with a shown value only, equals in their defined order', () => {
    const top = pickOf(rows, { kind: 'TOP', n: 2, by: 'MEAN_OF_OTHERS' });
    expect(names(top.rows)).toBe('b e');
    expect(top.ranked).toBe(5);
    expect(
      names(pickOf(rows, { kind: 'BOTTOM', n: 2, by: 'MEAN_OF_OTHERS' }).rows),
    ).toBe('f a');
  });

  it('gives the highest at most the upper half and the lowest at most the lower', () => {
    expect(
      names(pickOf(rows, { kind: 'TOP', n: 10, by: 'MEAN_OF_OTHERS' }).rows),
    ).toBe('b e d');
    expect(
      names(pickOf(rows, { kind: 'BOTTOM', n: 10, by: 'MEAN_OF_OTHERS' }).rows),
    ).toBe('f a');
  });

  it('never tells one row as both: a lowest row does not equal the last of the highest', () => {
    const tied = [
      row('a', shown(40)),
      row('b', shown(30)),
      row('c', shown(30)),
      row('d', shown(30)),
    ];
    expect(
      names(pickOf(tied, { kind: 'TOP', n: 2, by: 'MEAN_OF_OTHERS' }).rows),
    ).toBe('a b');
    expect(
      names(pickOf(tied, { kind: 'BOTTOM', n: 2, by: 'MEAN_OF_OTHERS' }).rows),
    ).toBe('');
  });

  it('lists nothing where no row has a value, or where they do not differ, and says which', () => {
    expect(
      pickOf([row('a', WITHHELD)], { kind: 'TOP', n: 1, by: 'SELF' }),
    ).toEqual({
      rows: [],
      why: 'NONE',
      ranked: 0,
    });
    expect(
      pickOf([row('a', shown(30)), row('b', shown(30))], {
        kind: 'TOP',
        n: 1,
        by: 'SELF',
      }),
    ).toEqual({ rows: [], why: 'NO_DIFFERENCE', ranked: 2 });
    expect(
      pickOf([row('a', shown(30))], { kind: 'BOTTOM', n: 1, by: 'SELF' }).why,
    ).toBe('NO_DIFFERENCE');
  });
});

describe('sorting and limiting rows', () => {
  const rows = [
    row('b', shown(30)),
    row('c', WITHHELD),
    row('a', shown(45)),
    row('d', null),
  ];

  it('keeps or reverses the defined order', () => {
    expect(names(sortOf(rows, { by: 'AS_DEFINED', direction: 'ASC' }))).toBe(
      'b c a d',
    );
    expect(names(sortOf(rows, { by: 'AS_DEFINED', direction: 'DESC' }))).toBe(
      'd a c b',
    );
  });

  it('sorts by name', () => {
    expect(names(sortOf(rows, { by: 'NAME', direction: 'DESC' }))).toBe(
      'd c b a',
    );
  });

  it('sorts by value, a row without one after every row with one, whichever way', () => {
    expect(names(sortOf(rows, { by: 'VALUE', direction: 'ASC' }))).toBe(
      'b a c d',
    );
    expect(names(sortOf(rows, { by: 'VALUE', direction: 'DESC' }))).toBe(
      'a b c d',
    );
  });

  it('does not change the rows it is given', () => {
    const before = names(rows);
    sortOf(rows, { by: 'VALUE', direction: 'DESC' });
    expect(names(rows)).toBe(before);
  });

  it('keeps at most the limit from the start', () => {
    expect(names(limitOf(rows, 2))).toBe('b c');
    expect(limitOf(rows, null)).toBe(rows);
  });
});
