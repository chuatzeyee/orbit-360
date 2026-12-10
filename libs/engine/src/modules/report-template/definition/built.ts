import {
  isReportBlockKind,
  type DefinitionProblem,
  type RblOption,
  type ReportTemplateDefinition,
} from '@orbit360/contract';
import {
  LayoutSettingNotBuilt,
  TemplateSettingNotBuilt,
  cellRulesOf,
  checkCellRulesBuilt,
  checkLayoutBuilt,
  checkScoringBuilt,
} from '../../reporting/report/template/options-built';
import { problem } from './problems';

/**
 * What the report engine applies, checked where a definition is saved,
 * published or bound. The schema gates what is
 * agreed; the engine's own checks (`options-built.ts`) gate what is built,
 * and refuse by throwing when a report is read, which would end as
 * `INTERNAL_ERROR`. Here the same checks are run on the definition and each
 * refusal becomes a problem that names the setting, so a definition agreed
 * but not built is listed among a draft's problems and refused at
 * publication and binding with a 4xx. Any other error is a fault and is
 * thrown.
 */

/** One of the engine's checks: throws `TemplateSettingNotBuilt` or `LayoutSettingNotBuilt` for a setting it does not apply. */
export type BuiltCheck = (definition: ReportTemplateDefinition) => void;

/** The engine's checks, in the order a report is built. */
export const ENGINE_CHECKS: readonly BuiltCheck[] = [
  (d) => checkCellRulesBuilt(cellRulesOf(d)),
  (d) => checkScoringBuilt(d.scoring, d.display),
  (d) => checkLayoutBuilt(d),
];

/** Where an option is set in a definition, for the problem's path. */
const OPTION_PATH: Partial<Record<RblOption, string>> = {
  FIGURE_MINIMUM: 'minimums.figures',
  COMMENT_MINIMUM: 'minimums.comments',
  REVERSED_QUESTIONS: 'scoring.reversedQuestionIds',
  NOT_APPLICABLE: 'scoring.notApplicable',
  GROUP_EQUAL: 'scoring.combineGroups',
  GROUP_WEIGHTED: 'scoring.combineGroups',
  OWN_COMPETENCIES: 'scoring.competencies',
  QUESTION_MEAN: 'scoring.withinCompetency',
  QUESTION_WEIGHTS: 'scoring.competencies',
  COMPETENCY_MEAN: 'scoring.overall',
  PERCENT_OF_RANGE: 'display.figures',
  MAPS: 'maps',
  GROUP_LABELS: 'labels',
  SHORT_LABELS: 'shortLabels',
};

/** Every setting of the definition the engine does not apply yet, once each, at its path. */
export function builtProblems(
  definition: ReportTemplateDefinition,
  checks: readonly BuiltCheck[] = ENGINE_CHECKS,
): readonly DefinitionProblem[] {
  const found = checks.flatMap((check) => refusalOf(check, definition));
  return found.filter(
    (p, i) => found.findIndex((q) => q.message === p.message) === i,
  );
}

function refusalOf(
  check: BuiltCheck,
  definition: ReportTemplateDefinition,
): readonly DefinitionProblem[] {
  try {
    check(definition);
    return [];
  } catch (error) {
    if (error instanceof TemplateSettingNotBuilt) {
      return [notBuilt(OPTION_PATH[error.setting] ?? '', error.setting)];
    }
    if (error instanceof LayoutSettingNotBuilt) {
      return [notBuilt(layoutPathOf(definition, error.setting), error.setting)];
    }
    throw error;
  }
}

const notBuilt = (path: string, setting: string): DefinitionProblem =>
  problem(
    path,
    `This template uses the setting ${setting}, which is agreed but not built yet.`,
  );

/** The first block of the kind the setting names, `parts` for parts, or the whole definition. */
function layoutPathOf(
  definition: ReportTemplateDefinition,
  setting: string,
): string {
  if (setting === 'parts') return 'parts';
  const kind = setting.split(' ')[0];
  const index = isReportBlockKind(kind)
    ? definition.blocks.findIndex((b) => b.kind === kind)
    : -1;
  return index < 0 ? '' : `blocks.${index}`;
}
