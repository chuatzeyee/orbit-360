import type { DesignQuery } from '@orbit360/contract';
import { isShown, type Worked } from './format';

/**
 * Choosing and ordering the rows of a query: the highest or lowest few, an
 * order, a limit. Every comparison is of whole numbers of the last place
 * shown, so no binary fraction decides an order, and only a row with a
 * shown value is ever ranked: a marker has nothing to rank by, so nothing
 * here can depend on a withheld cell.
 */

/** A row with what it is ranked by and sorted by. */
export interface Rankable {
  readonly name: string;
  /** What a pick ranks it by; `null` where the query picks nothing. */
  readonly by: Worked | null;
  /** Its first cell, which a sort by value reads. */
  readonly first: Worked | null;
}

export type PickOutcome<Row> =
  | {
      readonly rows: readonly Row[];
      readonly why: null;
      readonly ranked: number;
    }
  | {
      readonly rows: readonly [];
      readonly why: 'NONE' | 'NO_DIFFERENCE';
      readonly ranked: number;
    };

const unitsOf = (worked: Worked | null): number | null =>
  worked !== null && isShown(worked) ? worked.units : null;

/**
 * The highest or lowest `n` rows by a value, keeping the defined order
 * among equals. Two or more rows that differ are needed. The highest take
 * at most the upper half and the lowest at most the lower, and a lowest row
 * is never one that equals the last of the highest, so the same row cannot
 * be told as both.
 */
export function pickOf<Row extends Rankable>(
  rows: readonly Row[],
  pick: DesignQuery['pick'],
): PickOutcome<Row> {
  if (pick.kind === 'ALL') {
    return { rows, why: null, ranked: rows.length };
  }
  const measured = rows.flatMap((row) => {
    const units = unitsOf(row.by);
    return units === null ? [] : [{ row, units }];
  });
  const count = measured.length;
  if (count === 0) return { rows: [], why: 'NONE', ranked: 0 };
  // Highest first; `sort` is stable, so equals keep their defined order.
  const ordered = [...measured].sort((a, b) => b.units - a.units);
  if (count < 2 || ordered[0].units === ordered[count - 1].units) {
    return { rows: [], why: 'NO_DIFFERENCE', ranked: count };
  }
  const top = ordered.slice(0, Math.min(pick.n, Math.ceil(count / 2)));
  if (pick.kind === 'TOP') {
    return { rows: top.map(({ row }) => row), why: null, ranked: count };
  }
  const lowestOfTop = ordered[Math.min(pick.n, Math.ceil(count / 2)) - 1].units;
  const fromEnd = [...ordered]
    .reverse()
    .slice(0, Math.min(pick.n, Math.floor(count / 2)));
  const stop = fromEnd.findIndex(({ units }) => units === lowestOfTop);
  const bottom = stop === -1 ? fromEnd : fromEnd.slice(0, stop);
  return { rows: bottom.map(({ row }) => row), why: null, ranked: count };
}

/** The rows in the order a query asks for. A row without a shown value comes after every row with one, in its defined order. */
export function sortOf<Row extends Rankable>(
  rows: readonly Row[],
  sort: DesignQuery['sort'],
): readonly Row[] {
  const sign = sort.direction === 'ASC' ? 1 : -1;
  if (sort.by === 'AS_DEFINED') {
    return sort.direction === 'ASC' ? rows : [...rows].reverse();
  }
  if (sort.by === 'NAME') {
    return [...rows].sort((a, b) => sign * a.name.localeCompare(b.name, 'en'));
  }
  const shown = rows.filter((row) => unitsOf(row.first) !== null);
  const rest = rows.filter((row) => unitsOf(row.first) === null);
  return [
    ...[...shown].sort(
      (a, b) => sign * ((unitsOf(a.first) ?? 0) - (unitsOf(b.first) ?? 0)),
    ),
    ...rest,
  ];
}

/** At most `limit` rows from the start; all of them for `null`. */
export const limitOf = <Row>(
  rows: readonly Row[],
  limit: number | null,
): readonly Row[] => (limit === null ? rows : rows.slice(0, limit));
