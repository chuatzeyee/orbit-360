import { rowsOf } from './rows-of';

const rows = (...blocks: readonly [number, number][]) =>
  rowsOf(blocks.map(([col, span]) => ({ col, span })));

describe('the rows of a page’s grid', () => {
  it('has none for no block, and one for one', () => {
    expect(rows()).toEqual([]);
    expect(rows([1, 12])).toEqual([0]);
  });

  it('keeps blocks on one row while each starts to the right of the last', () => {
    expect(rows([1, 3], [4, 3], [7, 3], [10, 3])).toEqual([0, 0, 0, 0]);
    expect(rows([1, 6], [7, 6], [1, 12])).toEqual([0, 0, 1]);
  });

  it('opens a new row for a block that starts at or before the end of the last', () => {
    expect(rows([1, 6], [6, 6])).toEqual([0, 1]);
    expect(rows([7, 6], [1, 6])).toEqual([0, 1]);
  });

  it('never puts a block to the left of the one before it on the same row', () => {
    // The order of the list is the order of reading on the page.
    expect(rows([1, 12], [4, 3], [1, 3])).toEqual([0, 1, 2]);
  });

  it('leaves a gap where a block starts further right', () => {
    expect(rows([1, 2], [9, 4])).toEqual([0, 0]);
  });

  it('never overlaps two blocks, whatever the list', () => {
    const blocks: [number, number][] = [];
    for (let seed = 1; seed <= 300; seed += 1) {
      const col = 1 + ((seed * 7) % 12);
      blocks.push([col, 1 + ((seed * 5) % (13 - col))]);
    }
    const placed = rows(...blocks);
    const taken = new Set<string>();
    placed.forEach((row, at) => {
      const [col, span] = blocks[at];
      for (let c = col; c < col + span; c += 1) {
        expect(taken.has(`${row}:${c}`)).toBe(false);
        taken.add(`${row}:${c}`);
      }
    });
    // Rows only ever go down the page.
    placed.forEach((row, at) =>
      expect(row).toBeGreaterThanOrEqual(placed[at - 1] ?? 0),
    );
  });
});
