import {
  FIGURE_DISPLAYS,
  OTHERS_COMBINATIONS,
  OVERALL_ROLL_UPS,
  QUESTION_ROLL_UPS,
  RBL_AGREED_OPTIONS,
  REPORT_BLOCK_KINDS,
  type RblOption,
  type ReportBlockKind,
  type ReportTemplateDefinition,
} from '@orbit360/contract';

/**
 * What the editor offers: an option only once its ruling is agreed
 * (`RBL_AGREED_OPTIONS`) and the report engine applies it. The engine's own list is on
 * the server (`options-built.ts`), which also lists anything not built among a draft's
 * problems; the editor keeps the short list of what is agreed and not built here, so
 * that it is never offered. Today that is the *Overall average* block alone.
 */
const AGREED_NOT_BUILT: readonly RblOption[] = [];
const KINDS_NOT_BUILT: readonly ReportBlockKind[] = ['OVERALL'];

/** In every template, placed by the product: never added, removed or chosen. */
export const FIXED_KINDS: readonly ReportBlockKind[] = [
  'HEAD',
  'WHO_RESPONDED',
  'ANONYMITY_ACCOUNT',
];

/** The kinds a template may hold more than once. */
export const REPEATABLE_KINDS: readonly ReportBlockKind[] = [
  'BY_RATER_GROUP',
  'QUESTION_BY_QUESTION',
  'COMMENTS',
  'TEXT',
  'BAND_LEGEND',
];

/** Whether the editor may offer an option. */
export function isOffered(option: RblOption): boolean {
  return (
    RBL_AGREED_OPTIONS.includes(option) && !AGREED_NOT_BUILT.includes(option)
  );
}

/** The settings whose values wait on rulings, and their values in the contract's order. */
const CHOICES = {
  combineGroups: OTHERS_COMBINATIONS,
  withinCompetency: QUESTION_ROLL_UPS,
  overall: OVERALL_ROLL_UPS,
  figures: FIGURE_DISPLAYS,
} as const;
export type GatedSetting = keyof typeof CHOICES;
type ChoiceOf<S extends GatedSetting> = (typeof CHOICES)[S][number];

/** The values of a setting the editor offers: those whose option is offered. */
export function offeredChoices<S extends GatedSetting>(
  setting: S,
): readonly ChoiceOf<S>[] {
  const all = CHOICES[setting] as readonly ChoiceOf<S>[];
  return all.filter((value) => isOffered(value as RblOption));
}

/**
 * The kinds that may be added to this definition: none of the fixed three, none not
 * built, a kind held once only while it is absent, and the band legend only once there
 * is a band scheme for it to explain.
 */
export function addableKinds(
  definition: ReportTemplateDefinition,
): readonly ReportBlockKind[] {
  const present = new Set(definition.blocks.map((block) => block.kind));
  return REPORT_BLOCK_KINDS.filter(
    (kind) =>
      !FIXED_KINDS.includes(kind) &&
      !KINDS_NOT_BUILT.includes(kind) &&
      (REPEATABLE_KINDS.includes(kind) || !present.has(kind)) &&
      (kind !== 'BAND_LEGEND' || definition.bandSchemes.length > 0),
  );
}
