import type {
  BandShowing,
  BandView,
  ByRaterGroupBlockView,
  ByRaterGroupLevel,
  FigureRowView,
  GroupFigureView,
  GroupLabels,
  RaterGroupType,
} from '@orbit360/contract';
import { groupLabel } from './group-label';

/** One group's column: its label, and whether the whole group is not shown. */
export interface GroupColumn {
  readonly type: RaterGroupType;
  readonly label: string;
  readonly notShown: boolean;
}

/** One cell as drawn: the figure's text and its band as the block shows them, the not-shown marker, or "No rating". */
export type GroupCell =
  | {
      readonly kind: 'FIGURE';
      readonly text: string | null;
      readonly band: BandView | null;
    }
  | { readonly kind: 'NOT_SHOWN' }
  | { readonly kind: 'NO_RATING' };

/** One row as drawn, the rows under a map or a competency following it. */
export interface DrawnRow {
  readonly key: string;
  readonly name: string;
  /** The row this one is under, said to assistive technology; `null` for a row at the top. */
  readonly under: string | null;
  readonly depth: 0 | 1;
  readonly total: boolean;
  readonly cells: readonly GroupCell[];
}

/** The heading of the first column and the end of the caption, by level. */
export const LEVEL_WORDS: Readonly<
  Record<ByRaterGroupLevel, { readonly column: string; readonly caption: string }>
> = {
  COMPETENCIES: { column: 'Competency', caption: 'each competency, by rater group' },
  MAPS_AND_COMPETENCIES: {
    column: 'Map or competency',
    caption: 'each map, then its competencies, by rater group',
  },
  COMPETENCIES_AND_QUESTIONS: {
    column: 'Competency or question',
    caption: 'each competency, then its questions, by rater group',
  },
};

/** The columns: each group the block's rows carry, in the order they are sent, under the template's labels. */
export function columnsOf(
  block: ByRaterGroupBlockView,
  labels: GroupLabels | null,
): readonly GroupColumn[] {
  return block.total.groups.map((figure) => ({
    type: figure.raterGroupType,
    label: groupLabel(labels, figure.raterGroupType),
    notShown:
      figure.outcome === 'WITHHELD' && figure.reason === 'TOO_FEW_RESPONSES',
  }));
}

/** A cell as the block's setting shows it: the figure, its band, or both; a figure with no band keeps its text. */
export function cellOf(
  figure: GroupFigureView | undefined,
  showing: BandShowing,
): GroupCell {
  if (figure?.outcome === 'RELEASED') {
    const band = showing === 'FIGURES' ? null : figure.band;
    const text = showing === 'BANDS' && band !== null ? null : figure.text;
    return { kind: 'FIGURE', text, band };
  }
  // Only a figure sent as withheld is "Not shown"; one that is absent was
  // never given, which is not a matter of anonymity.
  return figure?.outcome === 'WITHHELD'
    ? { kind: 'NOT_SHOWN' }
    : { kind: 'NO_RATING' };
}

function drawn(
  row: FigureRowView,
  columns: readonly GroupColumn[],
  showing: BandShowing,
  under: FigureRowView | null,
  total = false,
): DrawnRow {
  return {
    key: `${under?.key ?? ''}/${row.itemKind}/${row.key}`,
    name: row.name,
    under: under?.name ?? null,
    depth: under ? 1 : 0,
    total,
    cells: columns.map(({ type }) =>
      cellOf(
        row.groups.find((figure) => figure.raterGroupType === type),
        showing,
      ),
    ),
  };
}

/** A row with a rating question in it; a category of comments only has no figure to give by group. */
const rated = (row: FigureRowView): boolean => row.questionCount > 0;

/** Every row of the block in order: each row, then the rows under it, then all questions together. A row with no rating question is left out. */
export function rowsOf(
  block: ByRaterGroupBlockView,
  columns: readonly GroupColumn[],
): readonly DrawnRow[] {
  const { showing } = block;
  return [
    ...block.rows.filter(rated).flatMap((row) => [
      drawn(row, columns, showing, null),
      ...row.children
        .filter(rated)
        .map((child) => drawn(child, columns, showing, row)),
    ]),
    drawn(block.total, columns, showing, null, true),
  ];
}
