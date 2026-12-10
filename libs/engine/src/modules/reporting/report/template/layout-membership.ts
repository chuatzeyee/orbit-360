import type {
  BandSetDefinition,
  FigureRowView,
  ItemLevel,
  MapDefinition,
  RatingQuestionResults,
  ReportTemplateDefinition,
} from '@orbit360/contract';
import { bandSetOfScheme } from './layout-bands';

/**
 * Where an item sits in a template (report templates,): each competency with its questions, and each competency's
 * map. Read from the template and the survey version only, never from a
 * cell, so no list, order or count built on it can depend on a withheld
 * result. Under the version's categories a competency is a
 * category and holds its main-scale questions; under the template's own
 * competencies it holds the questions the template names.
 */

/** A competency and the questions in it, in the defined order. */
export interface CompetencyMembers {
  readonly key: string;
  /** The competency's name: the template's, or the category's label. */
  readonly name: string;
  readonly questionIds: readonly string[];
}

/** The competencies in their defined order: the template's own, or the categories in the order each first appears. */
export function competenciesOf(
  definition: Pick<ReportTemplateDefinition, 'scoring'>,
  rating: readonly RatingQuestionResults[],
): readonly CompetencyMembers[] {
  const own = definition.scoring.competencies;
  if (own !== null) {
    return own.map(({ key, name, questions }) => ({
      key,
      name,
      questionIds: questions.map(({ questionId }) => questionId),
    }));
  }
  const onMainScale = rating.filter((question) => question.isOnMainScale);
  const categories = [...new Set(onMainScale.map(({ category }) => category))];
  return categories.map((category) => ({
    key: category,
    name: category,
    questionIds: onMainScale
      .filter((question) => question.category === category)
      .map(({ id }) => id),
  }));
}

/** An item of a level with the competency and map it is under. */
export interface PlacedRow {
  readonly row: FigureRowView;
  readonly competencyKey: string;
  readonly mapKey: string | null;
}

export const mapOfCompetency = (
  maps: readonly MapDefinition[] | null,
  competencyKey: string,
): MapDefinition | null =>
  maps?.find(({ competencyKeys }) => competencyKeys.includes(competencyKey)) ??
  null;

/**
 * The rows of a level under their maps and competencies, in the defined
 * order: map by map where the template has maps, then competency by
 * competency, then the rows' own order. A row in no competency, or under
 * maps in no map, is in no list.
 */
export function placedRows(
  rows: readonly FigureRowView[],
  level: ItemLevel,
  competencies: readonly CompetencyMembers[],
  maps: readonly MapDefinition[] | null,
): readonly PlacedRow[] {
  const competencyOf = (row: FigureRowView): string | null =>
    level === 'COMPETENCY'
      ? (competencies.find(({ key }) => key === row.key)?.key ?? null)
      : (competencies.find(({ questionIds }) => questionIds.includes(row.key))
          ?.key ?? null);
  const placed = rows.flatMap((row, at) => {
    const competencyKey = competencyOf(row);
    if (competencyKey === null) {
      return [];
    }
    const map = mapOfCompetency(maps, competencyKey);
    if (maps !== null && map === null) {
      return [];
    }
    const order = [
      maps === null || map === null ? 0 : maps.indexOf(map),
      map === null
        ? competencies.findIndex(({ key }) => key === competencyKey)
        : map.competencyKeys.indexOf(competencyKey),
      at,
    ];
    return [{ row, competencyKey, mapKey: map?.key ?? null, order }];
  });
  return [...placed]
    .sort((a, b) => compareOrder(a.order, b.order))
    .map(({ row, competencyKey, mapKey }) => ({ row, competencyKey, mapKey }));
}

function compareOrder(a: readonly number[], b: readonly number[]): number {
  const differs = a.findIndex((value, at) => value !== b[at]);
  return differs === -1 ? 0 : a[differs] - b[differs];
}

/** The band set a scheme reads one map's figures against: the map's own where the scheme gives one, else its default set. */
export function bandSetForMap(
  definition: Pick<ReportTemplateDefinition, 'bandSets' | 'bandSchemes'>,
  schemeKey: string,
  mapKey: string | null,
): BandSetDefinition {
  const scheme = definition.bandSchemes.find(({ key }) => key === schemeKey);
  const ownKey = scheme?.byMap.find(
    (entry) => entry.mapKey === mapKey,
  )?.bandSetKey;
  const own = definition.bandSets.find(({ key }) => key === ownKey);
  return own ?? bandSetOfScheme(definition, schemeKey);
}
