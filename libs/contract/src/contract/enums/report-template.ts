/**
 * Orbit wire contract: enumerations of report templates. Re-exported by
 * enums.ts, whose comment gives the rules every enumeration follows.
 */

/**
 * Scope of a report template. `GENERAL`: names no question and
 * no section and can be bound to a cycle of any survey; in v1 only the
 * standard template. `SURVEY`: for one survey, naming its questions and
 * sections by identifier. Derived from `report_templates.scope_survey_id`.
 */
export const REPORT_TEMPLATE_SCOPES = [
  'GENERAL',
  'SURVEY',
] as const;
export type ReportTemplateScope = (typeof REPORT_TEMPLATE_SCOPES)[number];
export function isReportTemplateScope(value: unknown): value is ReportTemplateScope {
  return (
    typeof value === 'string' &&
    (REPORT_TEMPLATE_SCOPES as readonly string[]).includes(value)
  );
}

/**
 * State of a report template. `NEVER_PUBLISHED`: a draft only.
 * `PUBLISHED`: at least one version, with or without a draft. `ARCHIVED`:
 * hidden from new bindings (deferred). Derived.
 */
export const REPORT_TEMPLATE_STATES = [
  'NEVER_PUBLISHED',
  'PUBLISHED',
  'ARCHIVED',
] as const;
export type ReportTemplateState = (typeof REPORT_TEMPLATE_STATES)[number];
export function isReportTemplateState(value: unknown): value is ReportTemplateState {
  return (
    typeof value === 'string' &&
    (REPORT_TEMPLATE_STATES as readonly string[]).includes(value)
  );
}

/**
 * Kind of a block of a report template and of a report's layout (report templates). `HEAD` is always first; `WHO_RESPONDED` and `ANONYMITY_ACCOUNT` are in
 * every template; `SUMMARY`, `WITHHELD_NOTICE` and `HIGHLIGHTS` are today's
 * summary row, withheld banner and highlights; `TEXT` and `BAND_LEGEND` are
 * for templates beyond the standard. Held
 * inside a template's definition, not in a column.
 */
export const REPORT_BLOCK_KINDS = [
  'HEAD',
  'SUMMARY',
  'WITHHELD_NOTICE',
  'HIGHLIGHTS',
  'WHO_RESPONDED',
  'ANONYMITY_ACCOUNT',
  'OVERALL',
  'BY_COMPETENCY',
  'BY_RATER_GROUP',
  'SPREAD',
  'STRENGTHS_AND_AREAS',
  'SELF_AND_OTHERS',
  'QUESTION_BY_QUESTION',
  'COMMENTS',
  'TEXT',
  'BAND_LEGEND',
] as const;
export type ReportBlockKind = (typeof REPORT_BLOCK_KINDS)[number];
export function isReportBlockKind(value: unknown): value is ReportBlockKind {
  return (
    typeof value === 'string' &&
    (REPORT_BLOCK_KINDS as readonly string[]).includes(value)
  );
}

/**
 * How the groups that make up others are combined into one figure (report templates). `POOLED`: every included rating counts once (the
 * standard). `GROUP_EQUAL`: the mean of the groups' figures. `GROUP_WEIGHTED`:
 * their mean at the template's weights. The last two wait on an earlier decision. Held
 * inside a template's definition.
 */
export const OTHERS_COMBINATIONS = [
  'POOLED',
  'GROUP_EQUAL',
  'GROUP_WEIGHTED',
] as const;
export type OthersCombination = (typeof OTHERS_COMBINATIONS)[number];
export function isOthersCombination(value: unknown): value is OthersCombination {
  return (
    typeof value === 'string' &&
    (OTHERS_COMBINATIONS as readonly string[]).includes(value)
  );
}

/**
 * How a competency's questions are combined. `POOLED`:
 * every rating on the questions counts once (the standard).
 * `QUESTION_MEAN`: the mean of the questions' figures at the template's
 * weights. Held inside a template's definition.
 */
export const QUESTION_ROLL_UPS = [
  'POOLED',
  'QUESTION_MEAN',
] as const;
export type QuestionRollUp = (typeof QUESTION_ROLL_UPS)[number];
export function isQuestionRollUp(value: unknown): value is QuestionRollUp {
  return (
    typeof value === 'string' &&
    (QUESTION_ROLL_UPS as readonly string[]).includes(value)
  );
}

/**
 * How the overall figure is worked out.
 * `SAME_AS_COMPETENCY`: the competencies' roll-up over every competency
 * question (the standard). `COMPETENCY_MEAN`: the mean of the competencies'
 * figures (deferred). Held inside a template's definition.
 */
export const OVERALL_ROLL_UPS = [
  'SAME_AS_COMPETENCY',
  'COMPETENCY_MEAN',
] as const;
export type OverallRollUp = (typeof OVERALL_ROLL_UPS)[number];
export function isOverallRollUp(value: unknown): value is OverallRollUp {
  return (
    typeof value === 'string' &&
    (OVERALL_ROLL_UPS as readonly string[]).includes(value)
  );
}

/**
 * How figures are shown. `NATIVE`: on the scale's own values
 * (the standard). `PERCENT_OF_RANGE`: as a percentage of the scale's range
 * (deferred). Held inside a template's definition.
 */
export const FIGURE_DISPLAYS = [
  'NATIVE',
  'PERCENT_OF_RANGE',
] as const;
export type FigureDisplay = (typeof FIGURE_DISPLAYS)[number];
export function isFigureDisplay(value: unknown): value is FigureDisplay {
  return (
    typeof value === 'string' &&
    (FIGURE_DISPLAYS as readonly string[]).includes(value)
  );
}

/**
 * The order of the competencies in a `BY_COMPETENCY` block:
 * as defined (the standard), or by others' figure, highest first (the rule
 * for ties). Held inside a template's definition.
 */
export const COMPETENCY_ORDERS = [
  'AS_DEFINED',
  'BY_OTHERS_FIGURE',
] as const;
export type CompetencyOrder = (typeof COMPETENCY_ORDERS)[number];
export function isCompetencyOrder(value: unknown): value is CompetencyOrder {
  return (
    typeof value === 'string' &&
    (COMPETENCY_ORDERS as readonly string[]).includes(value)
  );
}

/**
 * What the rows of a `BY_RATER_GROUP` block are:
 * competencies (the standard); maps, each with its competencies; or
 * competencies, each with its questions. Held inside a template's definition.
 */
export const BY_RATER_GROUP_LEVELS = [
  'COMPETENCIES',
  'MAPS_AND_COMPETENCIES',
  'COMPETENCIES_AND_QUESTIONS',
] as const;
export type ByRaterGroupLevel = (typeof BY_RATER_GROUP_LEVELS)[number];
export function isByRaterGroupLevel(value: unknown): value is ByRaterGroupLevel {
  return (
    typeof value === 'string' &&
    (BY_RATER_GROUP_LEVELS as readonly string[]).includes(value)
  );
}

/**
 * Whether a block shows figures, their bands, or both. A band is always told in words as well as colour. Held inside
 * a template's definition.
 */
export const BAND_SHOWINGS = [
  'FIGURES',
  'BANDS',
  'FIGURES_AND_BANDS',
] as const;
export type BandShowing = (typeof BAND_SHOWINGS)[number];
export function isBandShowing(value: unknown): value is BandShowing {
  return (
    typeof value === 'string' &&
    (BAND_SHOWINGS as readonly string[]).includes(value)
  );
}

/**
 * The items a `STRENGTHS_AND_AREAS` or `SELF_AND_OTHERS` block lists (report templates): competencies, or questions on the main scale. Held inside a
 * template's definition.
 */
export const ITEM_LEVELS = [
  'COMPETENCY',
  'QUESTION',
] as const;
export type ItemLevel = (typeof ITEM_LEVELS)[number];
export function isItemLevel(value: unknown): value is ItemLevel {
  return (
    typeof value === 'string' &&
    (ITEM_LEVELS as readonly string[]).includes(value)
  );
}

/**
 * How a `STRENGTHS_AND_AREAS` block chooses its items.
 * `HIGHEST_AND_LOWEST`: the highest and lowest others' figures, as many as
 * the template says. `BY_BAND`: every item in a band that marks a strength
 * or an area to develop. Held inside a template's definition.
 */
export const STRENGTHS_SELECTIONS = [
  'HIGHEST_AND_LOWEST',
  'BY_BAND',
] as const;
export type StrengthsSelection = (typeof STRENGTHS_SELECTIONS)[number];
export function isStrengthsSelection(value: unknown): value is StrengthsSelection {
  return (
    typeof value === 'string' &&
    (STRENGTHS_SELECTIONS as readonly string[]).includes(value)
  );
}

/**
 * Which way a band set is read: whether a higher figure is
 * the more favourable, or the less, as for a count of open defects.
 * Held inside a template's definition.
 */
export const BAND_DIRECTIONS = [
  'HIGHER_IS_FAVOURABLE',
  'LOWER_IS_FAVOURABLE',
] as const;
export type BandDirection = (typeof BAND_DIRECTIONS)[number];
export function isBandDirection(value: unknown): value is BandDirection {
  return (
    typeof value === 'string' &&
    (BAND_DIRECTIONS as readonly string[]).includes(value)
  );
}

/**
 * What a band marks for `STRENGTHS_AND_AREAS` chosen by band (report templates): a strength, an area to develop, or neither. Held inside a
 * template's definition.
 */
export const BAND_MEANINGS = [
  'STRENGTH',
  'AREA_TO_DEVELOP',
  'NEITHER',
] as const;
export type BandMeaning = (typeof BAND_MEANINGS)[number];
export function isBandMeaning(value: unknown): value is BandMeaning {
  return (
    typeof value === 'string' &&
    (BAND_MEANINGS as readonly string[]).includes(value)
  );
}

/**
 * Kind of one highlight of a `HIGHLIGHTS` block (report templates):
 * the item others rate highest, lowest, the widest gap where others rate it
 * above self (a hidden strength), and where self is above others (a blind
 * spot). Derived.
 */
export const HIGHLIGHT_KINDS = [
  'HIGHEST',
  'LOWEST',
  'HIDDEN_STRENGTH',
  'BLIND_SPOT',
] as const;
export type HighlightKind = (typeof HIGHLIGHT_KINDS)[number];
export function isHighlightKind(value: unknown): value is HighlightKind {
  return (
    typeof value === 'string' &&
    (HIGHLIGHT_KINDS as readonly string[]).includes(value)
  );
}

/**
 * Which way a gap between self and others runs: the
 * self-rating above the others' figure, or below it. Derived.
 */
export const GAP_DIRECTIONS = [
  'SELF_ABOVE',
  'SELF_BELOW',
] as const;
export type GapDirection = (typeof GAP_DIRECTIONS)[number];
export function isGapDirection(value: unknown): value is GapDirection {
  return (
    typeof value === 'string' &&
    (GAP_DIRECTIONS as readonly string[]).includes(value)
  );
}

/**
 * What one row of figures in a report's layout is about (report templates): the overall figure, a map, a competency (a category of the survey
 * under the standard template), or one question. Derived.
 */
export const FIGURE_ITEM_KINDS = [
  'OVERALL',
  'MAP',
  'COMPETENCY',
  'QUESTION',
] as const;
export type FigureItemKind = (typeof FIGURE_ITEM_KINDS)[number];
export function isFigureItemKind(value: unknown): value is FigureItemKind {
  return (
    typeof value === 'string' &&
    (FIGURE_ITEM_KINDS as readonly string[]).includes(value)
  );
}

/**
 * Where a preview's results come from:
 * example data, which writes nothing, or the stored results of a closed
 * cycle, read through the access decision. Derived.
 */
export const REPORT_PREVIEW_SOURCES = [
  'EXAMPLE',
  'CYCLE',
] as const;
export type ReportPreviewSource = (typeof REPORT_PREVIEW_SOURCES)[number];
export function isReportPreviewSource(value: unknown): value is ReportPreviewSource {
  return (
    typeof value === 'string' &&
    (REPORT_PREVIEW_SOURCES as readonly string[]).includes(value)
  );
}

/**
 * The example data a preview can use: a questionnaire of five sections and
 * a long one of eight, the example cycles A and B, and a case with two
 * scales. Derived.
 */
export const REPORT_EXAMPLES = [
  'FIVE_SECTIONS',
  'EIGHT_SECTIONS',
  'CYCLE_A',
  'CYCLE_B',
  'TWO_SCALES',
] as const;
export type ReportExample = (typeof REPORT_EXAMPLES)[number];
export function isReportExample(value: unknown): value is ReportExample {
  return (
    typeof value === 'string' &&
    (REPORT_EXAMPLES as readonly string[]).includes(value)
  );
}
