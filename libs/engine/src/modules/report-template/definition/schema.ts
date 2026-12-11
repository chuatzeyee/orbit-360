import {
  BAND_DIRECTIONS,
  BAND_MEANINGS,
  BAND_SHOWINGS,
  BY_RATER_GROUP_LEVELS,
  COMMENTS_SAYING_NOTHING_CHOICES,
  COMPETENCY_ORDERS,
  FIGURE_DISPLAYS,
  ITEM_LEVELS,
  OTHERS_COMBINATIONS,
  OVERALL_ROLL_UPS,
  QUESTION_ROLL_UPS,
  QUESTION_TYPES,
  RATER_GROUP_TYPES,
  RBL_AGREED_OPTIONS,
  RBL_LIMITS,
  isId,
  type DefinitionProblem,
  type OtherGroupType,
  type QuestionId,
  type RblOption,
  type ReportTemplateDefinition,
  type SectionId,
} from '@orbit360/contract';
import '../../../common/zod';
import * as z from 'zod';
import { GROUP_NAME } from '../../reporting/report/template/layout-words';
import { STANDARD_REPORT_TEMPLATE_DEFINITION } from '../standard-template';

/**
 * The schema of a report template's definition, version 1. One schema checks every
 * definition at every entry: save, publication, preview and binding.
 *
 * Three checks, in order, each naming every field it refuses:
 * 1. the size as sent, at most 256 KB;
 * 2. the shape, strict at every depth, held to the contract's
 *    `ReportTemplateDefinition` by the compiler, with the limits of the rule;
 *    a key the type does not have is refused, so no field can lower a
 *    minimum, make a group identified, pool groups or comments, name a rater,
 *    vary by reader or put self among others;
 * 3. the `RBL_AGREED_OPTIONS` gate: an option that is not switched on is
 *    refused by name, at the place it is used.
 *
 * What depends on more than the definition (the head first, keys that refer
 * to each other, a gap threshold within the scale's width, questions that
 * exist) is completeness and fit, not this schema.
 */

const L = RBL_LIMITS;

/** Keys that blocks, maps, band sets and schemes use to refer to each other. Not in the rule; a working limit. */
const KEY_LENGTH = 64;

const OTHER_GROUP_TYPES = RATER_GROUP_TYPES.filter(
  (group): group is OtherGroupType => group !== 'SELF',
);

const idOf = <T extends string>() =>
  z.custom<T>((value) => isId(value), { message: 'not an identifier' });

const text = (max: number) => z.string().min(1).max(max);
const key = text(KEY_LENGTH);
/** Text on one line: no control character, no line or paragraph separator, no white space at either end. */
const oneLine = (max: number) =>
  text(max).refine(
    (value) => !/[\p{Cc}\u2028\u2029]/u.test(value) && value === value.trim(),
    { message: 'not one line' },
  );
const weight = z.int().min(L.weightMin).max(L.weightMax);
const minimum = z.int().min(L.minimumMin).max(L.minimumMax).nullable();

/** 0.1 or more, in steps of 0.1; the upper end is the scale's width, checked by fit. */
const gapThreshold = z
  .number()
  .min(0.1, { abort: true })
  .refine((value) => isWholeTenths(value), {
    message: 'in steps of 0.1',
  });

function isWholeTenths(value: number): boolean {
  const tenths = value * 10;
  return Math.abs(tenths - Math.round(tenths)) < 1e-9;
}

const beside = { beside: z.boolean() };
const titled = { ...beside, title: text(L.titleLength) };

const questionFilter = z.strictObject({
  sectionIds: z.array(idOf<SectionId>()).nullable(),
  categories: z.array(text(L.nameLength)).nullable(),
  questionTypes: z.array(z.enum(QUESTION_TYPES)).nullable(),
  competencyQuestionsByMap: z.boolean(),
});

const strengthsSelection = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('HIGHEST_AND_LOWEST'),
    strengths: z.int().min(L.strengthsAndAreasMin).max(L.strengthsAndAreasMax),
    areas: z.int().min(L.strengthsAndAreasMin).max(L.strengthsAndAreasMax),
  }),
  z.strictObject({
    kind: z.literal('BY_BAND'),
    bandSchemeKey: key,
    countsPerMap: z.boolean(),
  }),
]);

/**
 * A setting that is given exactly when another asks for it: a comment label
 * only with comment counts, a band scheme only where bands are shown. The
 * problem is put at the dependent setting.
 */
function together<T extends Record<string, unknown>>(
  setting: keyof T & string,
  dependent: keyof T & string,
  asks: (value: T) => boolean,
): z.core.CheckFn<T> {
  return (ctx) => {
    const wanted = asks(ctx.value);
    if (wanted !== (ctx.value[dependent] !== null)) {
      ctx.issues.push({
        code: 'custom',
        input: ctx.value[dependent],
        path: [dependent],
        message: wanted
          ? `This is needed when ${setting} asks for it.`
          : `This must be empty unless ${setting} asks for it.`,
      });
    }
  };
}

const block = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('HEAD') }),
  z.strictObject({ kind: z.literal('SUMMARY'), ...titled }),
  z.strictObject({ kind: z.literal('WITHHELD_NOTICE'), ...beside }),
  z.strictObject({ kind: z.literal('HIGHLIGHTS'), ...titled }),
  z
    .strictObject({
      kind: z.literal('WHO_RESPONDED'),
      ...titled,
      commentCounts: z.boolean(),
      commentLabel: text(L.groupLabelLength).nullable(),
    })
    .check(together('commentCounts', 'commentLabel', (b) => b.commentCounts)),
  z.strictObject({ kind: z.literal('ANONYMITY_ACCOUNT'), ...titled }),
  z.strictObject({
    kind: z.literal('OVERALL'),
    ...titled,
    selfBeside: z.boolean(),
  }),
  z.strictObject({
    kind: z.literal('BY_COMPETENCY'),
    ...titled,
    order: z.enum(COMPETENCY_ORDERS),
  }),
  z
    .strictObject({
      kind: z.literal('BY_RATER_GROUP'),
      ...titled,
      level: z.enum(BY_RATER_GROUP_LEVELS),
      mapKeys: z.array(key).max(L.maps).nullable(),
      showing: z.enum(BAND_SHOWINGS),
      bandSchemeKey: key.nullable(),
    })
    .check(
      together('showing', 'bandSchemeKey', (b) => b.showing !== 'FIGURES'),
    ),
  z.strictObject({ kind: z.literal('SPREAD'), ...titled }),
  z.strictObject({
    kind: z.literal('STRENGTHS_AND_AREAS'),
    ...titled,
    level: z.enum(ITEM_LEVELS),
    selection: strengthsSelection,
  }),
  z.strictObject({
    kind: z.literal('SELF_AND_OTHERS'),
    ...titled,
    level: z.enum(ITEM_LEVELS),
  }),
  z
    .strictObject({
      kind: z.literal('QUESTION_BY_QUESTION'),
      ...titled,
      filter: questionFilter,
      showDistributions: z.boolean(),
      showOthersFigure: z.boolean(),
      showBand: z.boolean(),
      showGroupFigures: z.boolean(),
      bandSchemeKey: key.nullable(),
    })
    .check(together('showBand', 'bandSchemeKey', (b) => b.showBand)),
  z.strictObject({
    kind: z.literal('COMMENTS'),
    ...titled,
    questionIds: z.array(idOf<QuestionId>()).nullable(),
    groups: z.array(z.enum(RATER_GROUP_TYPES)).nullable(),
  }),
  z.strictObject({
    kind: z.literal('TEXT'),
    ...titled,
    text: text(L.textLength),
  }),
  z.strictObject({
    kind: z.literal('BAND_LEGEND'),
    ...titled,
    bandSchemeKey: key,
  }),
]);

const blockIndex = z
  .int()
  .min(0)
  .max(L.blocks - 1);

const scoring = z.strictObject({
  othersGroups: z
    .array(z.enum(OTHER_GROUP_TYPES))
    .min(1)
    .refine((groups) => new Set(groups).size === groups.length, {
      message: 'a group named twice',
    }),
  combineGroups: z.enum(OTHERS_COMBINATIONS),
  groupWeights: z
    .array(
      z.strictObject({
        raterGroupType: z.enum(OTHER_GROUP_TYPES),
        weight,
      }),
    )
    .max(OTHER_GROUP_TYPES.length)
    .nullable(),
  competencies: z
    .array(
      z.strictObject({
        key,
        name: text(L.competencyNameLength),
        questions: z.array(
          z.strictObject({ questionId: idOf<QuestionId>(), weight }),
        ),
        weight,
      }),
    )
    .max(L.competencies)
    .nullable(),
  withinCompetency: z.enum(QUESTION_ROLL_UPS),
  overall: z.enum(OVERALL_ROLL_UPS),
  reversedQuestionIds: z.array(idOf<QuestionId>()),
  notApplicable: z.array(
    z.strictObject({ questionId: idOf<QuestionId>(), value: z.int() }),
  ),
});

/** A label as a reader tells it apart: case and outer spaces ignored. */
const asRead = (label: string): string => label.trim().toLowerCase();

interface Band {
  readonly label: string;
  readonly lowerBound: number;
}

/**
 * bands rise with no overlap (each lower bound above the one
 * before, so a figure on a boundary has one band only) and are told apart in
 * words. That the first starts at the scale's lowest value is fit.
 */
const bandsInOrder: z.core.CheckFn<readonly Band[]> = (ctx) => {
  ctx.value.forEach((band, i) => {
    const before = ctx.value.slice(0, i);
    if (i > 0 && band.lowerBound <= ctx.value[i - 1].lowerBound) {
      ctx.issues.push({
        code: 'custom',
        input: band.lowerBound,
        path: [i, 'lowerBound'],
        message: 'not above the band before',
      });
    }
    if (before.some((other) => asRead(other.label) === asRead(band.label))) {
      ctx.issues.push({
        code: 'custom',
        input: band.label,
        path: [i, 'label'],
        message: 'a label used twice',
      });
    }
  });
};

const bandSet = z.strictObject({
  key,
  name: text(L.mapNameLength),
  direction: z.enum(BAND_DIRECTIONS),
  bands: z
    .array(
      z.strictObject({
        label: text(L.bandLabelLength),
        lowerBound: z.number(),
        meaning: z.enum(BAND_MEANINGS),
      }),
    )
    .min(L.bandsMin)
    .max(L.bandsMax)
    .check(bandsInOrder),
});

interface GroupLabels {
  readonly groups: readonly {
    readonly raterGroupType: (typeof RATER_GROUP_TYPES)[number];
    readonly label: string;
  }[];
  readonly others: string;
}

/**
 * each group labelled at most once, and every group's
 * label as shown (the template's, or the product's name where it gives none)
 * different from every other and from the word for others, so that a label
 * can never make an identified group look anonymous or the reverse.
 */
const labelsApart: z.core.CheckFn<GroupLabels> = (ctx) => {
  const { groups, others } = ctx.value;
  const push = (path: (string | number)[], input: unknown, message: string) =>
    ctx.issues.push({ code: 'custom', input, path, message });
  groups.forEach((group, i) => {
    const earlier = groups.slice(0, i);
    if (earlier.some((g) => g.raterGroupType === group.raterGroupType)) {
      push(
        ['groups', i, 'raterGroupType'],
        group.raterGroupType,
        'a group named twice',
      );
      return;
    }
    const clashes =
      earlier.some((g) => asRead(g.label) === asRead(group.label)) ||
      RATER_GROUP_TYPES.some(
        (type) =>
          type !== group.raterGroupType &&
          !groups.some((g) => g.raterGroupType === type) &&
          asRead(GROUP_NAME[type]) === asRead(group.label),
      );
    if (clashes) {
      push(['groups', i, 'label'], group.label, 'a label used twice');
    }
  });
  const shown = RATER_GROUP_TYPES.map(
    (type) =>
      groups.find((g) => g.raterGroupType === type)?.label ?? GROUP_NAME[type],
  );
  if (shown.some((label) => asRead(label) === asRead(others))) {
    push(['others'], others, 'a label used twice');
  }
};

const bandScheme = z.strictObject({
  key,
  name: text(L.mapNameLength),
  defaultBandSetKey: key,
  byMap: z.array(z.strictObject({ mapKey: key, bandSetKey: key })).max(L.maps),
});

/** The shape of a definition, version 1, with the limits of the rule. */
export const REPORT_TEMPLATE_DEFINITION_SCHEMA: z.ZodType<ReportTemplateDefinition> =
  z.strictObject({
    schemaVersion: z.literal(1),
    blocks: z.array(block).max(L.blocks),
    parts: z
      .array(
        z.strictObject({
          name: text(L.partNameLength),
          firstBlockIndex: blockIndex,
          lastBlockIndex: blockIndex,
        }),
      )
      .max(L.parts),
    scoring,
    display: z.strictObject({
      decimalPlaces: z.literal([0, 1, 2]),
      figures: z.enum(FIGURE_DISPLAYS),
    }),
    gap: z.strictObject({
      threshold: gapThreshold,
      selfAboveWords: text(L.titleLength),
      selfBelowWords: text(L.titleLength),
    }),
    minimums: z.strictObject({ figures: minimum, comments: minimum }),
    bandSets: z.array(bandSet).max(L.bandSets),
    bandSchemes: z.array(bandScheme).max(L.bandSchemes),
    maps: z
      .array(
        z.strictObject({
          key,
          name: text(L.mapNameLength),
          competencyKeys: z.array(key).max(L.competencies),
        }),
      )
      .max(L.maps)
      .nullable(),
    labels: z
      .strictObject({
        groups: z
          .array(
            z.strictObject({
              raterGroupType: z.enum(RATER_GROUP_TYPES),
              label: text(L.groupLabelLength),
            }),
          )
          .max(RATER_GROUP_TYPES.length),
        others: text(L.othersWordLength),
        comments: text(L.groupLabelLength),
      })
      .check(labelsApart)
      .nullable(),
    shortLabels: z.array(
      z.strictObject({
        questionId: idOf<QuestionId>(),
        label: text(L.shortLabelLength),
      }),
    ),
    // Absent in definitions written before an earlier decision, and then `KEEP`.
    commentsSayingNothing: z.enum(COMMENTS_SAYING_NOTHING_CHOICES).optional(),
    // Absent in definitions written before an earlier decision; read by `copyrightLineOf`.
    copyrightLine: oneLine(L.copyrightLineLength).nullable().optional(),
  });

// ─── The check ───────────────────────────────────────────────────────────────

export interface CheckOptions {
  /** The options agreed; `RBL_AGREED_OPTIONS` unless a test says otherwise. */
  readonly agreedOptions?: readonly RblOption[];
}

export type DefinitionCheck =
  | { readonly ok: true; readonly definition: ReportTemplateDefinition }
  | { readonly ok: false; readonly problems: readonly DefinitionProblem[] };

/**
 * Checks a definition as sent: the definition, parsed, or every problem
 * found, each with its path and a plain message. Nothing is repaired.
 */
export function checkDefinition(
  value: unknown,
  options: CheckOptions = {},
): DefinitionCheck {
  const sizeProblem = sizeProblemOf(value);
  if (sizeProblem !== null) {
    return { ok: false, problems: [sizeProblem] };
  }
  const parsed = REPORT_TEMPLATE_DEFINITION_SCHEMA.safeParse(value);
  if (!parsed.success) {
    return {
      ok: false,
      problems: parsed.error.issues.flatMap((issue) =>
        problemsOfIssue(issue, value),
      ),
    };
  }
  const agreed = options.agreedOptions ?? RBL_AGREED_OPTIONS;
  const gated = optionUsesOf(parsed.data)
    .filter((use) => !agreed.includes(use.option))
    .map((use) => ({ path: use.path, message: notAgreedMessage(use.option) }));
  return gated.length === 0
    ? { ok: true, definition: parsed.data }
    : { ok: false, problems: gated };
}

function sizeProblemOf(value: unknown): DefinitionProblem | null {
  const json = jsonOf(value);
  if (json === null) {
    return { path: '', message: 'This is not a report template definition.' };
  }
  return new TextEncoder().encode(json).length > L.definitionBytes
    ? {
        path: '',
        message: `The definition is larger than ${L.definitionBytes / 1024} KB.`,
      }
    : null;
}

function jsonOf(value: unknown): string | null {
  try {
    return JSON.stringify(value) ?? '';
  } catch {
    return null;
  }
}

function notAgreedMessage(option: RblOption): string {
  return `This template uses the option ${option}, which is not agreed yet.`;
}

// ─── The gate ────────────────────────────────────────────────────────────────

interface OptionUse {
  readonly option: RblOption;
  readonly path: string;
}

/** Every option a definition uses, once each, in the order first used. */
export function optionsUsedBy(
  definition: ReportTemplateDefinition,
): readonly RblOption[] {
  return [...new Set(optionUsesOf(definition).map((use) => use.option))];
}

function optionUsesOf(d: ReportTemplateDefinition): readonly OptionUse[] {
  return [
    ...scoringUsesOf(d),
    ...displayUsesOf(d),
    ...bandUsesOf(d),
    ...d.blocks.flatMap((b, i) => blockUsesOf(b, i)),
  ];
}

const use = (option: RblOption, path: string): OptionUse => ({ option, path });
const when = (
  holds: boolean,
  option: RblOption,
  path: string,
): readonly OptionUse[] => (holds ? [use(option, path)] : []);

function scoringUsesOf(d: ReportTemplateDefinition): readonly OptionUse[] {
  const s = d.scoring;
  const allOthers =
    s.othersGroups.length === OTHER_GROUP_TYPES.length &&
    OTHER_GROUP_TYPES.every((group) => s.othersGroups.includes(group));
  return [
    use(s.combineGroups, 'scoring.combineGroups'),
    ...when(!allOthers, 'OTHERS_GROUPS_CHOSEN', 'scoring.othersGroups'),
    ...when(s.groupWeights !== null, 'GROUP_WEIGHTED', 'scoring.groupWeights'),
    ...when(
      s.competencies !== null,
      'OWN_COMPETENCIES',
      'scoring.competencies',
    ),
    ...(s.competencies ?? []).flatMap((c, ci) => [
      ...c.questions.flatMap((q, qi) =>
        when(
          q.weight !== 1,
          'QUESTION_WEIGHTS',
          `scoring.competencies.${ci}.questions.${qi}.weight`,
        ),
      ),
      ...when(
        c.weight !== 1,
        'COMPETENCY_MEAN',
        `scoring.competencies.${ci}.weight`,
      ),
    ]),
    use(s.withinCompetency, 'scoring.withinCompetency'),
    use(s.overall, 'scoring.overall'),
    ...when(
      s.reversedQuestionIds.length > 0,
      'REVERSED_QUESTIONS',
      'scoring.reversedQuestionIds',
    ),
    ...when(
      s.notApplicable.length > 0,
      'NOT_APPLICABLE',
      'scoring.notApplicable',
    ),
    ...when(d.maps !== null, 'MAPS', 'maps'),
    ...when(d.shortLabels.length > 0, 'SHORT_LABELS', 'shortLabels'),
    ...when(d.labels !== null, 'GROUP_LABELS', 'labels'),
    ...when(d.minimums.figures !== null, 'FIGURE_MINIMUM', 'minimums.figures'),
    ...when(
      d.minimums.comments !== null,
      'COMMENT_MINIMUM',
      'minimums.comments',
    ),
  ];
}

function displayUsesOf(d: ReportTemplateDefinition): readonly OptionUse[] {
  const standardGap = STANDARD_REPORT_TEMPLATE_DEFINITION.gap;
  return [
    use(d.display.figures, 'display.figures'),
    ...when(
      d.display.decimalPlaces !==
        STANDARD_REPORT_TEMPLATE_DEFINITION.display.decimalPlaces,
      'DECIMAL_PLACES',
      'display.decimalPlaces',
    ),
    ...when(
      d.gap.threshold !== standardGap.threshold,
      'GAP_SETTINGS',
      'gap.threshold',
    ),
    ...when(
      d.gap.selfAboveWords !== standardGap.selfAboveWords,
      'GAP_SETTINGS',
      'gap.selfAboveWords',
    ),
    ...when(
      d.gap.selfBelowWords !== standardGap.selfBelowWords,
      'GAP_SETTINGS',
      'gap.selfBelowWords',
    ),
    ...when(
      d.commentsSayingNothing === 'LEAVE_OUT',
      'LEAVE_OUT_SAYING_NOTHING',
      'commentsSayingNothing',
    ),
  ];
}

function bandUsesOf(d: ReportTemplateDefinition): readonly OptionUse[] {
  return [
    ...when(d.bandSets.length > 0, 'BAND_SETS', 'bandSets'),
    ...when(d.bandSchemes.length > 0, 'BAND_SETS', 'bandSchemes'),
  ];
}

function blockUsesOf(
  b: ReportTemplateDefinition['blocks'][number],
  index: number,
): readonly OptionUse[] {
  const at = (field: string) => `blocks.${index}.${field}`;
  switch (b.kind) {
    case 'BY_RATER_GROUP':
      return [
        ...when(b.showing === 'BANDS', 'BAND_ONLY', at('showing')),
        ...when(b.showing !== 'FIGURES', 'BAND_SETS', at('showing')),
      ];
    case 'QUESTION_BY_QUESTION':
      return when(b.showBand, 'BAND_SETS', at('showBand'));
    case 'STRENGTHS_AND_AREAS':
      return when(b.selection.kind === 'BY_BAND', 'BY_BAND', at('selection'));
    case 'BAND_LEGEND':
      return [use('BAND_SETS', at('kind'))];
    default:
      return [];
  }
}

// ─── Problems in plain words ─────────────────────────────────────────────────

type Issue = z.core.$ZodIssue;

function problemsOfIssue(
  issue: Issue,
  input: unknown,
): readonly DefinitionProblem[] {
  const path = issue.path.map(String);
  if (issue.code === 'unrecognized_keys') {
    return issue.keys.map((k) => ({
      path: [...path, k].join('.'),
      message: `"${k}" is not a field of a report template.`,
    }));
  }
  return [{ path: path.join('.'), message: messageOf(issue, path, input) }];
}

function messageOf(
  issue: Issue,
  path: readonly string[],
  input: unknown,
): string {
  const field = fieldNameOf(path);
  switch (issue.code) {
    case 'invalid_union':
      return unionMessageOf(issue, path, input, field);
    case 'invalid_type':
      return `${field} must be ${kindInWords(issue.expected)}.`;
    case 'invalid_value':
      return `${field} must be ${oneOf(issue.values)}.`;
    case 'too_small':
      return `${field} must ${sizeInWords('at least', issue.origin, issue.minimum)}.`;
    case 'too_big':
      return `${field} must ${sizeInWords('at most', issue.origin, issue.maximum)}.`;
    case 'custom':
      return customMessageOf(field, issue.message);
    default:
      return `${field} is not a valid value.`;
  }
}

function unionMessageOf(
  issue: Issue & { code: 'invalid_union' },
  path: readonly string[],
  input: unknown,
  field: string,
): string {
  if ('discriminator' in issue && issue.discriminator !== undefined) {
    const value = valueAt(input, path);
    return typeof value === 'string'
      ? `"${value}" is not a kind of ${path.includes('selection') ? 'selection' : 'block'}.`
      : `${field} must say which kind it is.`;
  }
  return `${field} is not a valid value.`;
}

function customMessageOf(field: string, message: string): string {
  switch (message) {
    case 'not an identifier':
      return `${field} must be an identifier.`;
    case 'in steps of 0.1':
      return `${field} must be in steps of 0.1.`;
    case 'a group named twice':
      return `${field} must not name a group twice.`;
    case 'a label used twice':
      return `${field} must differ from every other group's label and from the word for others.`;
    case 'not one line':
      return `${field} must be one line, with no line break and no space at either end.`;
    case 'not above the band before':
      return `${field} must be higher than the band before it.`;
    default:
      return `${field} is not a valid value.`;
  }
}

function fieldNameOf(path: readonly string[]): string {
  const named = [...path].reverse().find((segment) => !/^\d+$/.test(segment));
  return named === undefined ? 'The definition' : `"${named}"`;
}

function kindInWords(expected: string): string {
  const words: Readonly<Record<string, string>> = {
    int: 'a whole number',
    number: 'a number',
    string: 'text',
    boolean: 'true or false',
    array: 'a list',
    object: 'an object',
  };
  return words[expected] ?? `of the kind ${expected}`;
}

function oneOf(values: readonly unknown[]): string {
  const shown = values.map(String);
  const last = shown[shown.length - 1] ?? '';
  return shown.length <= 1
    ? last
    : `one of ${shown.slice(0, -1).join(', ')} or ${last}`;
}

function sizeInWords(
  bound: string,
  origin: string,
  limit: number | bigint,
): string {
  const n = Number(limit);
  switch (origin) {
    case 'string':
      return `have ${bound} ${n} character${n === 1 ? '' : 's'}`;
    case 'array':
    case 'set':
      return `have ${bound} ${n} item${n === 1 ? '' : 's'}`;
    default:
      return `be ${bound} ${n}`;
  }
}

function valueAt(input: unknown, path: readonly string[]): unknown {
  return path.reduce<unknown>(
    (value, segment) =>
      typeof value === 'object' && value !== null
        ? (value as Record<string, unknown>)[segment]
        : undefined,
    input,
  );
}
