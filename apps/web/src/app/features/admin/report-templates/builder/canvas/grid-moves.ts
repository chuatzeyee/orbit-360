import { DESIGN_LIMITS } from '@orbit360/contract';

/**
 * The arithmetic of the grid, for the pointer and the keyboard alike: a block
 * stands on a first column and a span of the twelve, and every move keeps it
 * inside them. Nothing here knows a pixel but `columnAt`, which turns one
 * into a column.
 */
const COLUMNS = DESIGN_LIMITS.columns;

export interface Place {
  readonly col: number;
  readonly span: number;
}

const clamp = (value: number, least: number, most: number): number =>
  Math.min(Math.max(value, least), most);

/** A place inside the grid, whatever was asked for. */
export function placeOf(col: number, span: number): Place {
  const held = clamp(Math.round(span), 1, COLUMNS);
  return { col: clamp(Math.round(col), 1, COLUMNS - held + 1), span: held };
}

/** Moved by so many columns, keeping its width. */
export const movedBy = ({ col, span }: Place, by: number): Place =>
  placeOf(col + by, span);

/** Put on a first column, as the Column field asks: where the width would run past the twelfth column, the block is narrowed to fit. */
export function atColumn({ span }: Place, col: number): Place {
  const start = clamp(Math.round(col), 1, COLUMNS);
  return { col: start, span: Math.min(span, COLUMNS - start + 1) };
}

export type PlacementName =
  | 'FULL'
  | 'LEFT_HALF'
  | 'RIGHT_HALF'
  | 'LEFT_THIRD'
  | 'MIDDLE_THIRD'
  | 'RIGHT_THIRD';

/** The placements one press gives: the whole width, each half, each third. */
export const PLACEMENTS: readonly {
  readonly name: PlacementName;
  readonly place: Place;
}[] = [
  { name: 'FULL', place: { col: 1, span: 12 } },
  { name: 'LEFT_HALF', place: { col: 1, span: 6 } },
  { name: 'RIGHT_HALF', place: { col: 7, span: 6 } },
  { name: 'LEFT_THIRD', place: { col: 1, span: 4 } },
  { name: 'MIDDLE_THIRD', place: { col: 5, span: 4 } },
  { name: 'RIGHT_THIRD', place: { col: 9, span: 4 } },
];

/** The placement a block is on; `null` where it is on none of them. */
export const placementOf = (place: Place): PlacementName | null =>
  PLACEMENTS.find((each) => samePlace(each.place, place))?.name ?? null;

/**
 * The room beside a block, for the block added after it: the columns its
 * row has left after it, or before it where it ends on the twelfth; the
 * whole width where it leaves none or stands in the middle.
 */
export function besideOf({ col, span }: Place): Place {
  const end = col + span - 1;
  if (end < COLUMNS && col === 1) return { col: end + 1, span: COLUMNS - end };
  if (end === COLUMNS && col > 1) return { col: 1, span: col - 1 };
  return { col: 1, span: COLUMNS };
}

/** Its far edge moved by so many columns: wider or narrower from where it starts. */
export function resizedBy({ col, span }: Place, by: number): Place {
  return { col, span: clamp(span + by, 1, COLUMNS - col + 1) };
}

/** Its near edge moved by so many columns: the far edge stays where it is. */
export function resizedFromStart({ col, span }: Place, by: number): Place {
  const end = col + span - 1;
  const start = clamp(col + by, 1, end);
  return { col: start, span: end - start + 1 };
}

/** The column under a pointer, from the left edge and the width of the twelve. */
export function columnAt(x: number, left: number, width: number): number {
  if (width <= 0) return 1;
  return clamp(Math.floor(((x - left) / width) * COLUMNS) + 1, 1, COLUMNS);
}

/** Where a dragged block lands among the others, from the middle of each as drawn. */
export function indexAtY(middles: readonly number[], y: number): number {
  const before = middles.filter((middle) => middle < y).length;
  return clamp(before, 0, middles.length);
}

/** "columns 7 to 12", "column 3". */
export function placeWords({ col, span }: Place): string {
  return span === 1 ? `column ${col}` : `columns ${col} to ${col + span - 1}`;
}

export const samePlace = (a: Place, b: Place): boolean =>
  a.col === b.col && a.span === b.span;
