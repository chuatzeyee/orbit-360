import {
  PLACEMENTS,
  atColumn,
  besideOf,
  columnAt,
  placementOf,
  indexAtY,
  movedBy,
  placeOf,
  placeWords,
  resizedBy,
  resizedFromStart,
} from './grid-moves';

describe('grid moves', () => {
  it('keeps a place inside the twelve columns', () => {
    expect(placeOf(0, 4)).toEqual({ col: 1, span: 4 });
    expect(placeOf(11, 4)).toEqual({ col: 9, span: 4 });
    expect(placeOf(3, 40)).toEqual({ col: 1, span: 12 });
    expect(placeOf(3, 0)).toEqual({ col: 3, span: 1 });
  });

  it('moves a block by columns and stops at either edge', () => {
    expect(movedBy({ col: 3, span: 4 }, 1)).toEqual({ col: 4, span: 4 });
    expect(movedBy({ col: 3, span: 4 }, -9)).toEqual({ col: 1, span: 4 });
    expect(movedBy({ col: 8, span: 4 }, 3)).toEqual({ col: 9, span: 4 });
  });

  it('resizes from the far edge between one column and the last', () => {
    expect(resizedBy({ col: 3, span: 4 }, 2)).toEqual({ col: 3, span: 6 });
    expect(resizedBy({ col: 3, span: 4 }, 20)).toEqual({ col: 3, span: 10 });
    expect(resizedBy({ col: 3, span: 4 }, -20)).toEqual({ col: 3, span: 1 });
  });

  it('resizes from the near edge and keeps the far edge', () => {
    expect(resizedFromStart({ col: 5, span: 4 }, -2)).toEqual({
      col: 3,
      span: 6,
    });
    expect(resizedFromStart({ col: 5, span: 4 }, 9)).toEqual({
      col: 8,
      span: 1,
    });
    expect(resizedFromStart({ col: 5, span: 4 }, -9)).toEqual({
      col: 1,
      span: 8,
    });
  });

  it('finds the column under a pointer', () => {
    expect(columnAt(0, 0, 1200)).toBe(1);
    expect(columnAt(99, 0, 1200)).toBe(1);
    expect(columnAt(100, 0, 1200)).toBe(2);
    expect(columnAt(1199, 0, 1200)).toBe(12);
    expect(columnAt(5000, 0, 1200)).toBe(12);
    expect(columnAt(-10, 0, 1200)).toBe(1);
    expect(columnAt(50, 0, 0)).toBe(1);
  });

  it('finds where a dragged block lands', () => {
    expect(indexAtY([100, 200, 300], 50)).toBe(0);
    expect(indexAtY([100, 200, 300], 250)).toBe(2);
    expect(indexAtY([100, 200, 300], 900)).toBe(3);
  });

  it('says a place in words', () => {
    expect(placeWords({ col: 7, span: 6 })).toBe('columns 7 to 12');
    expect(placeWords({ col: 3, span: 1 })).toBe('column 3');
  });

  it('puts a block on a column, narrowing it to fit where it would run past the twelfth', () => {
    expect(atColumn({ col: 1, span: 12 }, 8)).toEqual({ col: 8, span: 5 });
    expect(atColumn({ col: 1, span: 4 }, 8)).toEqual({ col: 8, span: 4 });
    expect(atColumn({ col: 5, span: 6 }, 1)).toEqual({ col: 1, span: 6 });
    expect(atColumn({ col: 1, span: 12 }, 40)).toEqual({ col: 12, span: 1 });
    expect(atColumn({ col: 3, span: 2 }, 0)).toEqual({ col: 1, span: 2 });
  });

  it('has a placement for each half and each third, and names the one a block is on', () => {
    expect(PLACEMENTS.map(({ name }) => name)).toEqual([
      'FULL',
      'LEFT_HALF',
      'RIGHT_HALF',
      'LEFT_THIRD',
      'MIDDLE_THIRD',
      'RIGHT_THIRD',
    ]);
    expect(PLACEMENTS.map(({ place }) => `${place.col}+${place.span}`)).toEqual(
      ['1+12', '1+6', '7+6', '1+4', '5+4', '9+4'],
    );
    expect(placementOf({ col: 7, span: 6 })).toBe('RIGHT_HALF');
    expect(placementOf({ col: 2, span: 6 })).toBeNull();
  });

  it('finds the room beside a block: what is left of its row, or the whole width', () => {
    expect(besideOf({ col: 1, span: 6 })).toEqual({ col: 7, span: 6 });
    expect(besideOf({ col: 1, span: 4 })).toEqual({ col: 5, span: 8 });
    expect(besideOf({ col: 5, span: 8 })).toEqual({ col: 1, span: 4 });
    expect(besideOf({ col: 1, span: 12 })).toEqual({ col: 1, span: 12 });
    expect(besideOf({ col: 3, span: 8 })).toEqual({ col: 1, span: 12 });
  });
});
