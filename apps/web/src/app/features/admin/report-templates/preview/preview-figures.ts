import type {
  OthersAverage,
  QuestionId,
  RateeReportDetail,
  ReportTemplateDefinition,
} from '@orbit360/contract';

/** One combined figure the preview can explain: what it is, and others' average. */
export interface FigureToExplain {
  readonly key: string;
  readonly name: string;
  readonly others: OthersAverage;
}

/**
 * Every combined figure of a previewed report that has an others' average, in the
 * report's order: the overall average, each of the template's maps, then each
 * competency (or the survey's category), named as the template names them.
 */
export function figuresToExplain(
  report: RateeReportDetail,
  definition: ReportTemplateDefinition,
): readonly FigureToExplain[] {
  const combined = report.combined;
  if (!combined) return [];
  const mapName = (key: string): string =>
    definition.maps?.find((map) => map.key === key)?.name ?? key;
  const competencyName = (key: string): string =>
    definition.scoring.competencies?.find((c) => c.key === key)?.name ?? key;
  const entries = [
    { key: 'overall', name: 'Overall', others: combined.overall.others },
    ...(combined.maps ?? []).map((map) => ({
      key: `map/${map.mapKey}`,
      name: mapName(map.mapKey),
      others: map.others,
    })),
    ...combined.categories.map((category) => ({
      key: `competency/${category.category}`,
      name: competencyName(category.category),
      others: category.others,
    })),
  ];
  return entries.flatMap(({ key, name, others }) =>
    others ? [{ key, name, others }] : [],
  );
}

/** A question's name as the report says it: the template's short label, else its title. */
export function questionNamesOf(
  report: RateeReportDetail,
  definition: ReportTemplateDefinition,
): (id: QuestionId) => string {
  const short = new Map(
    definition.shortLabels.map((s) => [s.questionId, s.label]),
  );
  const titles = new Map(report.questions.map((q) => [q.id, q.title]));
  return (id) => short.get(id) ?? titles.get(id) ?? 'A question';
}
