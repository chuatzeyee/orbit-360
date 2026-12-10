import type {
  FigureRowView,
  RatingQuestionResults,
  ReportBlock,
} from '@orbit360/contract';
import type { LayoutContext } from './layout-blocks';
import { competencyRow, mapRow, questionRow } from './layout-figures';
import { mapOfCompetency } from './layout-membership';

/**
 * The rows of maps, competencies and their questions (). Which rows exist and in what order
 * is read from the template and the survey version only, never from a cell;
 * each figure is the rule's for its set, and a map
 * or competency with no released rating keeps its row with the not-shown
 * marker or "No rating".
 */

type ByRaterGroupBlock = Extract<ReportBlock, { kind: 'BY_RATER_GROUP' }>;

/** Each competency's row, in the defined order; `null` where the version has no rating question. */
export function competencyRowsOf(
  context: LayoutContext,
): FigureRowView[] | null {
  const { combined } = context.sources;
  return combined === null
    ? null
    : combined.categories.map((figures) =>
        competencyRow(figures, context.rating, context.rows),
      );
}

/** A competency's main-scale questions, in its order, each as a row. */
function questionRowsOf(
  competencyKey: string,
  context: LayoutContext,
  shown: ReadonlyMap<string, RatingQuestionResults> = mainScaleById(context),
): FigureRowView[] {
  const member = context.rows.competencies.find(
    ({ key }) => key === competencyKey,
  );
  return (member?.questionIds ?? []).flatMap((id) => {
    const question = shown.get(id);
    return question ? [questionRow(question, context.rows)] : [];
  });
}

const mainScaleById = (
  context: LayoutContext,
): ReadonlyMap<string, RatingQuestionResults> =>
  new Map(
    context.rating
      .filter((question) => question.isOnMainScale)
      .map((question) => [question.id as string, question]),
  );

/**
 * Competency rows under their maps: each map in `mapKeys` (every map, in
 * the template's order, for `null`) with its competencies as children, and
 * with every map, the competencies in no map after them. A
 * map none of whose competencies has a row is left out.
 */
export function underMaps(
  competencies: readonly FigureRowView[],
  context: LayoutContext,
  mapKeys: readonly string[] | null,
): FigureRowView[] {
  const { maps } = context.rows;
  const mapFigures = context.sources.combined?.maps ?? [];
  if (maps === null) {
    return [...competencies];
  }
  const chosen = (mapKeys ?? maps.map(({ key }) => key)).flatMap(
    (key) => maps.find((map) => map.key === key) ?? [],
  );
  const mapRows = chosen.flatMap((map): FigureRowView[] => {
    const figures = mapFigures.find(({ mapKey }) => mapKey === map.key);
    const children = map.competencyKeys.flatMap(
      (key) => competencies.find((row) => row.key === key) ?? [],
    );
    return figures && children.length > 0
      ? [mapRow(figures, context.rating, context.rows, children)]
      : [];
  });
  const inNoMap =
    mapKeys === null
      ? competencies.filter((row) => mapOfCompetency(maps, row.key) === null)
      : [];
  return [...mapRows, ...inNoMap];
}

/** The rows of *By rater group* at its level. */
export function byRaterGroupRows(
  block: ByRaterGroupBlock,
  context: LayoutContext,
): FigureRowView[] | null {
  const rows = competencyRowsOf(context);
  if (rows === null) {
    return null;
  }
  switch (block.level) {
    case 'MAPS_AND_COMPETENCIES':
      return underMaps(rows, context, block.mapKeys);
    case 'COMPETENCIES_AND_QUESTIONS': {
      const shown = mainScaleById(context);
      return rows.map((row) => ({
        ...row,
        children: questionRowsOf(row.key, context, shown),
      }));
    }
    default:
      return rows;
  }
}

/** The map a row is read under, for the band set of its map: its own key, its competency's map, or none. */
export function mapKeyOfRow(
  row: FigureRowView,
  context: LayoutContext,
): string | null {
  const { maps, competencies } = context.rows;
  switch (row.itemKind) {
    case 'MAP':
      return row.key;
    case 'COMPETENCY':
      return mapOfCompetency(maps, row.key)?.key ?? null;
    case 'QUESTION': {
      const competency = competencies.find(({ questionIds }) =>
        questionIds.includes(row.key),
      );
      return competency
        ? (mapOfCompetency(maps, competency.key)?.key ?? null)
        : null;
    }
    default:
      return null;
  }
}
