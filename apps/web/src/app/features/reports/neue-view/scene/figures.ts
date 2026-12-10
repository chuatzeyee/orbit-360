// What the scenes share when they read a figure of the report. A printed figure is the
// text the server sent in the layout, and a figure the layout does not hold is not
// printed. An unrounded number only places a mark on a track
// or orders a list: nothing here turns one into text.
import type {
  RateeReportDetail,
  RaterGroupType,
  RatingScale,
} from '@orbit360/contract';
import { groupLabel } from '../../report-view/blocks/group-label';
import { blockOf, othersText } from '../../report-view/layout-find';

/** Where a value stands between the two ends of its scale, from 0 to 1; null where the scale has no length. */
export function shareOf(
  value: number,
  scale: Pick<RatingScale, 'min' | 'max'>,
): number | null {
  const span = scale.max - scale.min;
  if (!(span > 0) || Number.isNaN(value)) {
    return null;
  }
  return Math.min(1, Math.max(0, (value - scale.min) / span));
}

/** How many values a scale has: a tick each on its track. */
export const stepsOf = ({ min, max, step }: RatingScale): number =>
  step > 0 ? Math.round((max - min) / step) + 1 : 0;

/** A rater group's name as this report says it: the template's label where it sets one. */
export const groupNameIn = (
  report: RateeReportDetail,
  type: RaterGroupType,
): string => groupLabel(report.template.labels, type);

export interface CategoryFigure {
  readonly name: string;
  /** The others' figure of the category as the server's text; null where it has none. */
  readonly text: string | null;
  /** Where that figure stands on the main scale; null with the text. */
  readonly at: number | null;
}

/**
 * The figure of each category the layout prints, in the layout's order: the rows of its
 * block by competency, or of its block by rater group. A category the layout has no row
 * for has no figure here: the template left it out.
 */
export function categoryFigures(
  report: RateeReportDetail,
): readonly CategoryFigure[] {
  const combined = report.combined;
  if (combined === null) {
    return [];
  }
  const rows =
    blockOf(report.layout, 'BY_COMPETENCY')?.rows ??
    blockOf(report.layout, 'BY_RATER_GROUP')?.rows ??
    [];
  const byName = new Map(
    combined.categories.map((figures) => [figures.category, figures]),
  );
  return rows
    .filter((row) => byName.has(row.name))
    .map((row): CategoryFigure => {
      const others = byName.get(row.name)?.others ?? null;
      const text = othersText(row);
      return {
        name: row.name,
        text,
        at:
          text === null || others === null
            ? null
            : shareOf(others.average, combined.mainScale),
      };
    });
}
