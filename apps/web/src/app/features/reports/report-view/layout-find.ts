import type {
  FigureRowView,
  GroupFigureView,
  RaterGroupType,
  ReportBlockView,
  ReportLayout,
} from '@orbit360/contract';

/** One block of a layout by its kind, or `undefined` where the layout leaves it out. */
export function blockOf<K extends ReportBlockView['kind']>(
  layout: ReportLayout,
  kind: K,
): Extract<ReportBlockView, { kind: K }> | undefined {
  return layout.blocks.find(
    (block): block is Extract<ReportBlockView, { kind: K }> =>
      block.kind === kind,
  );
}

/** The rows of question by question, by the question's identifier. */
export function questionRows(
  layout: ReportLayout,
): ReadonlyMap<string, FigureRowView> {
  const rows = blockOf(layout, 'QUESTION_BY_QUESTION')?.rows ?? [];
  return new Map(rows.map((row) => [row.key, row]));
}

/** The others' figure of a row as the text sent, or `null` where it has none. */
export function othersText(row: FigureRowView | undefined): string | null {
  return row?.others.outcome === 'RELEASED' ? row.others.text : null;
}

/** One group's figure in a row as the text sent, or `null` where it has none. */
export function groupText(
  groups: readonly GroupFigureView[],
  type: RaterGroupType,
): string | null {
  const figure = groups.find((group) => group.raterGroupType === type);
  return figure?.outcome === 'RELEASED' ? figure.text : null;
}
