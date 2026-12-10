import type {
  FigureDisplaySettings,
  MapDefinition,
  NotApplicableValue,
  QuestionId,
  RblOption,
  ReportBlock,
  ReportBlockKind,
  ReportTemplateDefinition,
  ScoringConfiguration,
  TemplateMinimums,
} from '@orbit360/contract';

/**
 * Which settings of a template's definition the report engine applies.
 * Two gates, two lists: the schema gates what is agreed
 * (`RBL_AGREED_OPTIONS`); these checks gate what is built. Every agreed
 * option is now built: DECIMAL_PLACES, BAND_SETS and BAND_ONLY, GROUP_LABELS, FIGURE_MINIMUM, BY_BAND,
 * GROUP_EQUAL, OWN_COMPETENCIES and QUESTION_MEAN
 * at equal weights, MAPS with a band set for each map and
 * SHORT_LABELS. Still refused by name: what is not agreed or is
 * deferred (GROUP_WEIGHTED, QUESTION_WEIGHTS, COMPETENCY_MEAN,
 * REVERSED_QUESTIONS, NOT_APPLICABLE, PERCENT_OF_RANGE, COMMENT_MINIMUM) and
 * the `OVERALL` block. A refusal here ends the request as `INTERNAL_ERROR`,
 * so publishing and binding run these same checks first and refuse with a
 * 4xx naming the setting (`definition/built.ts`). A
 * setting is refused by name rather than silently read as the standard.
 */

/** The settings of steps 2 to 4 of the rule: what `applyCellRules` reads. */
export interface CellRules {
  readonly minimums: TemplateMinimums;
  readonly reversedQuestionIds: readonly QuestionId[];
  readonly notApplicable: readonly NotApplicableValue[];
}

/** The settings of steps 5 to 9 of the rule: what `scoreFigures` reads. */
export interface FigureSettings {
  readonly scoring: ScoringConfiguration;
  readonly display: FigureDisplaySettings;
  /** The template's maps, each with a figure by the rule; `null` or absent for none. */
  readonly maps?: readonly MapDefinition[] | null;
}

/** A setting of a valid definition that the engine does not apply yet. The request ends as `INTERNAL_ERROR`; the message names the setting only. */
export class TemplateSettingNotBuilt extends Error {
  constructor(readonly setting: RblOption) {
    super(`The report template setting ${setting} is not built yet.`);
    this.name = 'TemplateSettingNotBuilt';
  }
}

function refuseIf(condition: boolean, setting: RblOption): void {
  if (condition) {
    throw new TemplateSettingNotBuilt(setting);
  }
}

/** Refuses any cell rule not built: all but the minimum for figures. */
export function checkCellRulesBuilt(rules: CellRules): void {
  refuseIf(rules.minimums.comments !== null, 'COMMENT_MINIMUM');
  refuseIf(rules.reversedQuestionIds.length > 0, 'REVERSED_QUESTIONS');
  refuseIf(rules.notApplicable.length > 0, 'NOT_APPLICABLE');
}

/**
 * Refuses self among others and others with no group,
 * which no definition may hold, and then any scoring or display setting not
 * built yet. A chosen set of the three other groups is applied (it only
 * leaves groups out, each named in `excludedByTemplate`); so are
 * `GROUP_EQUAL`, the template's own competencies and
 * `QUESTION_MEAN` at equal weights. Weights of groups, questions
 * and competencies are not agreed and stay refused by name.
 */
export function checkScoringBuilt(
  scoring: ScoringConfiguration,
  display: FigureDisplaySettings,
): void {
  if ((scoring.othersGroups as readonly string[]).includes('SELF')) {
    throw new RangeError('Self is never among others.');
  }
  if (scoring.othersGroups.length === 0) {
    throw new RangeError('Others must hold at least one group.');
  }
  refuseIf(
    scoring.combineGroups === 'GROUP_WEIGHTED' || scoring.groupWeights !== null,
    'GROUP_WEIGHTED',
  );
  refuseIf(
    (scoring.competencies ?? []).some(({ questions }) =>
      questions.some(({ weight }) => weight !== 1),
    ),
    'QUESTION_WEIGHTS',
  );
  refuseIf(scoring.overall === 'COMPETENCY_MEAN', 'COMPETENCY_MEAN');
  refuseIf(scoring.reversedQuestionIds.length > 0, 'REVERSED_QUESTIONS');
  refuseIf(scoring.notApplicable.length > 0, 'NOT_APPLICABLE');
  refuseIf(display.figures === 'PERCENT_OF_RANGE', 'PERCENT_OF_RANGE');
}

/** The settings of steps 5 to 9 of the rule, read from a definition. */
export function figureSettingsOf(
  definition: ReportTemplateDefinition,
): FigureSettings {
  return {
    scoring: definition.scoring,
    display: definition.display,
    maps: definition.maps,
  };
}

/** The settings of steps 2 to 4 of the rule, read from a definition. */
export function cellRulesOf(definition: ReportTemplateDefinition): CellRules {
  return {
    minimums: definition.minimums,
    reversedQuestionIds: definition.scoring.reversedQuestionIds,
    notApplicable: definition.scoring.notApplicable,
  };
}

/**
 * A block, a block's setting or parts that `layoutBlocks` does not lay out
 * yet (the blocks beyond the standard). The request ends as `INTERNAL_ERROR`; the message names the
 * setting only.
 */
export class LayoutSettingNotBuilt extends Error {
  constructor(readonly setting: string) {
    super(`The report layout setting ${setting} is not built yet.`);
    this.name = 'LayoutSettingNotBuilt';
  }
}

/** The kinds `layoutBlocks` lays out: the standard template's,'s and's legend. */
const BUILT_BLOCK_KINDS: readonly ReportBlockKind[] = [
  'STRENGTHS_AND_AREAS',
  'SELF_AND_OTHERS',
  'TEXT',
  'BAND_LEGEND',
  'HEAD',
  'SUMMARY',
  'WITHHELD_NOTICE',
  'HIGHLIGHTS',
  'WHO_RESPONDED',
  'BY_COMPETENCY',
  'BY_RATER_GROUP',
  'SPREAD',
  'QUESTION_BY_QUESTION',
  'COMMENTS',
  'ANONYMITY_ACCOUNT',
];

/** The name of the first setting of a block the layout does not apply yet, or `null`. */
function unbuiltSettingOf(block: ReportBlock): string | null {
  return BUILT_BLOCK_KINDS.includes(block.kind) ? null : block.kind;
}

/**
 * Refuses, by name, any block the layout does not lay out yet. The gap's
 * threshold and words, the titles, *beside*, the order of the blocks and
 * leaving them out are applied;, strengths and areas by
 * highest and lowest, self and others, text, the order by others' figure,
 * question and comment filters and distributions;, decimals
 * and band sets;, group labels and the word for others,
 * parts, band-only display and `BAND_LEGEND`;, choosing by
 * band, comment counts, questions under their competencies and the figures
 * shown by question;, maps with a band set for each map,
 * short labels and the three levels of *By rater group*. Still refused:
 * `OVERALL`.
 */
export function checkLayoutBuilt(definition: ReportTemplateDefinition): void {
  const unbuilt = definition.blocks
    .map(unbuiltSettingOf)
    .find((setting) => setting !== null);
  if (unbuilt) {
    throw new LayoutSettingNotBuilt(unbuilt);
  }
}
