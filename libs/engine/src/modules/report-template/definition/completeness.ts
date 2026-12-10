import type {
  DefinitionProblem,
  ReportBlock,
  ReportBlockKind,
  ReportTemplateDefinition,
  ReportTemplateScope,
  SurveyDefinition,
} from '@orbit360/contract';
import {
  bandProblems,
  blockReferenceProblems,
  competencyProblems,
  groupWeightProblems,
  mapProblems,
  questionListProblems,
} from './completeness-references';
import { fitProblems } from './fit';
import { BLOCK_NAME, isBlank, problem } from './problems';

/**
 * Completeness for publishing. Runs on a definition the schema has accepted,
 * which already holds the limits of the rule, the agreed options, group
 * labels apart and bands rising. Every problem is returned, each with its
 * path and in plain words; nothing is repaired.
 *
 * What depends on the survey version (questions, sections and categories
 * that exist, main scale, bands covering the scale, "not applicable" ends)
 * is fit (fit.ts); `publicationProblems` runs both, fit against the survey's
 * latest published version, which is the one recorded as checked against.
 */

/** The kinds a template may hold more than once. */
const REPEATABLE: readonly ReportBlockKind[] = [
  'BY_RATER_GROUP',
  'QUESTION_BY_QUESTION',
  'COMMENTS',
  'TEXT',
  'BAND_LEGEND',
];

/** Every problem of the rule that the definition and its scope show by themselves. */
export function completenessProblems(
  definition: ReportTemplateDefinition,
  scope: ReportTemplateScope,
): readonly DefinitionProblem[] {
  return [
    ...blockOrderProblems(definition.blocks),
    ...blockReferenceProblems(definition),
    ...partProblems(definition),
    ...competencyProblems(definition),
    ...groupWeightProblems(definition),
    ...questionListProblems(definition),
    ...mapProblems(definition),
    ...bandProblems(definition),
    ...(scope === 'GENERAL' ? generalScopeProblems(definition) : []),
  ];
}

/**
 * Every problem that stands between a draft and publication: completeness,
 * then, for a template for one survey, fit to that survey's latest published
 * version (`null` where it has none). No cycle is in view, so no group is
 * checked against one.
 */
export function publicationProblems(
  definition: ReportTemplateDefinition,
  scope: ReportTemplateScope,
  latestSurveyVersion: SurveyDefinition | null,
): readonly DefinitionProblem[] {
  const complete = completenessProblems(definition, scope);
  if (scope === 'GENERAL') return complete;
  if (latestSurveyVersion === null) {
    return [
      ...complete,
      problem(
        '',
        'The survey has no published version to check this template against.',
      ),
    ];
  }
  return [
    ...complete,
    ...fitProblems(definition, {
      survey: latestSurveyVersion,
      checkedAgainst: null,
      groupsInUse: null,
    }),
  ];
}

// ─── Blocks ─────────────────────────────────────────────────────────────────

/** The head first, Who responded present, the account of anonymity last, and no kind repeated that cannot be. */
function blockOrderProblems(
  blocks: readonly ReportBlock[],
): readonly DefinitionProblem[] {
  const last = blocks.length - 1;
  const kinds = blocks.map((b) => b.kind);
  return [
    ...(kinds[0] === 'HEAD'
      ? []
      : [problem('blocks.0', 'The head must be the first block.')]),
    ...(kinds.includes('WHO_RESPONDED')
      ? []
      : [
          problem(
            'blocks',
            'Every template must have the block Who responded.',
          ),
        ]),
    ...(kinds.includes('ANONYMITY_ACCOUNT')
      ? []
      : [
          problem(
            'blocks',
            'Every template must have the block How anonymity works, last.',
          ),
        ]),
    ...kinds.flatMap((kind, i) => placeProblems(kinds, i, last)),
  ];
}

/** The block at `i`: a kind repeated that cannot be, the head anywhere but first, or the account anywhere but last. */
function placeProblems(
  kinds: readonly ReportBlock['kind'][],
  i: number,
  last: number,
): readonly DefinitionProblem[] {
  const kind = kinds[i];
  if (i > 0 && kinds.slice(0, i).includes(kind) && !REPEATABLE.includes(kind)) {
    return [
      problem(
        `blocks.${i}`,
        `${BLOCK_NAME[kind]} can be in a template only once.`,
      ),
    ];
  }
  if (kind === 'HEAD' && i > 0) {
    return [problem(`blocks.${i}`, 'The head can only be the first block.')];
  }
  return kind === 'ANONYMITY_ACCOUNT' && i !== last
    ? [problem(`blocks.${i}`, 'How anonymity works must be the last block.')]
    : [];
}

// ─── Parts ──────────────────────────────────────────────────────────────────

/** Named runs of blocks, in order, apart, never holding the head. */
function partProblems(
  d: ReportTemplateDefinition,
): readonly DefinitionProblem[] {
  const last = d.blocks.length - 1;
  return d.parts.flatMap((p, pi) => {
    const at = `parts.${pi}`;
    const before = d.parts[pi - 1];
    const label = isBlank(p.name) ? `Part ${pi + 1}` : `Part "${p.name}"`;
    return [
      ...(isBlank(p.name)
        ? [problem(`${at}.name`, `Part ${pi + 1} needs a name.`)]
        : []),
      ...(p.firstBlockIndex === 0
        ? [problem(`${at}.firstBlockIndex`, `${label} cannot hold the head.`)]
        : before !== undefined && p.firstBlockIndex <= before.lastBlockIndex
          ? [
              problem(
                `${at}.firstBlockIndex`,
                `${label} must start after the part before it ends.`,
              ),
            ]
          : []),
      ...(p.lastBlockIndex > last
        ? [
            problem(
              `${at}.lastBlockIndex`,
              `${label} ends after the last block.`,
            ),
          ]
        : p.lastBlockIndex < p.firstBlockIndex
          ? [problem(`${at}.lastBlockIndex`, `${label} ends before it starts.`)]
          : []),
    ];
  });
}

// ─── Scope ──────────────────────────────────────────────────────────────────

const NAMES_QUESTIONS =
  'A general template cannot name questions or sections; only a template for one survey can.';

/** A general template names no question and no section. */
function generalScopeProblems(
  d: ReportTemplateDefinition,
): readonly DefinitionProblem[] {
  const s = d.scoring;
  const naming: readonly (readonly [boolean, string])[] = [
    ...d.blocks.map((b, i) => [namesQuestions(b), namedField(b, i)] as const),
    [s.competencies !== null, 'scoring.competencies'],
    [s.reversedQuestionIds.length > 0, 'scoring.reversedQuestionIds'],
    [s.notApplicable.length > 0, 'scoring.notApplicable'],
    [d.maps !== null, 'maps'],
    [d.shortLabels.length > 0, 'shortLabels'],
  ];
  return naming
    .filter(([names]) => names)
    .map(([, path]) => problem(path, NAMES_QUESTIONS));
}

function namesQuestions(b: ReportBlock): boolean {
  if (b.kind === 'QUESTION_BY_QUESTION') return b.filter.sectionIds !== null;
  if (b.kind === 'COMMENTS') return b.questionIds !== null;
  return false;
}

function namedField(b: ReportBlock, i: number): string {
  return b.kind === 'COMMENTS'
    ? `blocks.${i}.questionIds`
    : `blocks.${i}.filter.sectionIds`;
}
