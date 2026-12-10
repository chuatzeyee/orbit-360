// What the columns of a table or a figure are, read from their keys: a column a rater
// group, the person's own, and the one figure that leads a row (the others' figure, or
// whatever the query worked out). Cells are read here as shown or not; nothing is
// worked out, rounded or compared.
import {
  RATER_GROUP_TYPES,
  type DataColumnView,
  type DataRowView,
  type DesignCellShown,
  type DesignCellView,
  type RaterGroupType,
} from '@orbit360/contract';
import { numberWord } from '../../report-view/format-figure';
import {
  GROUP_IN_A_SENTENCE,
  isAnonymous,
} from '../../report-view/stand-ins/group-words';
import { notShownReason } from '../../report-view/stand-ins/anonymity-words';

export interface GroupColumn {
  readonly at: number;
  readonly key: RaterGroupType;
  readonly label: string;
}

export interface DataShape {
  /** The column that leads a row; `null` where every column is a rater group. */
  readonly lead: number | null;
  /** The person's own column; `null` where the query has none. */
  readonly self: number | null;
  readonly groups: readonly GroupColumn[];
}

const isGroup = (key: string): key is RaterGroupType =>
  (RATER_GROUP_TYPES as readonly string[]).includes(key);

export function shapeOf(columns: readonly DataColumnView[]): DataShape {
  const groups = columns.flatMap(({ key, label }, at): GroupColumn[] =>
    isGroup(key) ? [{ at, key, label }] : [],
  );
  const lead = columns.findIndex(({ key }) => !isGroup(key) && key !== 'SELF');
  const self = columns.findIndex(({ key }) => key === 'SELF');
  return {
    lead: lead < 0 ? null : lead,
    self: self < 0 ? null : self,
    // A table of groups alone has no line for self beside a lead; with a lead, self is a mark on its track.
    groups,
  };
}

export const isShown = (
  cell: DesignCellView | undefined,
): cell is DesignCellShown => cell?.outcome === 'RELEASED';

/** Where a cell's mark stands; `null` for a cell that is not shown or has no place on a scale. */
export const placeOf = (cell: DesignCellView | undefined): number | null =>
  isShown(cell) ? cell.at : null;

/** What a cell that is not shown is: withheld, or simply not there. */
export const absentOf = (
  cell: DesignCellView | undefined,
): 'WITHHELD' | 'NO_ANSWER' =>
  cell?.outcome === 'WITHHELD' ? 'WITHHELD' : 'NO_ANSWER';

/** A count as the number of ticks to draw; `null` where the text is not a whole number. */
export function ticksOf(text: string): number | null {
  return /^\d{1,4}$/.test(text) ? Number(text) : null;
}

/**
 * Why a group's column is not shown, a sentence a group: the report's words, with the
 * minimum the marker itself carries. Only an anonymous group has such a sentence.
 */
export function reasonsOf(
  columns: readonly DataColumnView[],
  rows: readonly DataRowView[],
): readonly string[] {
  return shapeOf(columns).groups.flatMap(({ at, key }): string[] => {
    if (!isAnonymous(key)) {
      return [];
    }
    const cells = rows.flatMap((row): DesignCellView[] =>
      row.choices
        ? row.choices.flatMap((option) =>
            option.tallies
              .filter((tally) => tally.raterGroupType === key)
              .map((tally) => tally.cell),
          )
        : [row.cells[at]],
    );
    const held = cells.flatMap((cell) =>
      cell?.outcome === 'WITHHELD' && cell.minimum !== null
        ? [cell.minimum]
        : [],
    );
    if (held.length === 0) {
      return [];
    }
    return held.length === cells.length
      ? [notShownReason(key, 'TOO_FEW_RESPONSES', held[0])]
      : [
          `Fewer than ${numberWord(held[0])} ${GROUP_IN_A_SENTENCE[key]} answered some of these questions.`,
        ];
  });
}
