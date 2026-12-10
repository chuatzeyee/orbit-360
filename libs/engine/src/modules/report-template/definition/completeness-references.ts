import type {
  CompetencyDefinition,
  DefinitionProblem,
  MapDefinition,
  ReportBlock,
  ReportTemplateDefinition,
} from '@orbit360/contract';
import {
  BLOCK_NAME,
  groupName,
  isBlank,
  problem,
  repeatedIndexes,
} from './problems';

/**
 * The parts of the rule that check a definition's own references:
 * competencies, maps, band sets and schemes, the blocks that
 * name them, group weights, and lists that name a question once.
 */

type Definition = ReportTemplateDefinition;

// ─── Competencies ───────────────────────────────────────────────────────────

/** Every competency named, keyed once, with a question, no question in two. */
export function competencyProblems(
  d: Definition,
): readonly DefinitionProblem[] {
  const competencies = d.scoring.competencies ?? [];
  const repeatedKeys = repeatedIndexes(competencies, (c) => c.key);
  return competencies.flatMap((c, ci) => {
    const at = `scoring.competencies.${ci}`;
    const label = isBlank(c.name) ? `Competency ${ci + 1}` : `"${c.name}"`;
    return [
      ...(isBlank(c.name)
        ? [problem(`${at}.name`, `Competency ${ci + 1} needs a name.`)]
        : []),
      ...(repeatedKeys.includes(ci)
        ? [problem(`${at}.key`, `${label} has the key of another competency.`)]
        : []),
      ...(c.questions.length === 0
        ? [problem(`${at}.questions`, `${label} needs at least one question.`)]
        : []),
      ...questionsAlreadyIn(competencies, ci).map((qi) =>
        problem(
          `${at}.questions.${qi}.questionId`,
          repeatMessage(competencies, ci, qi, label),
        ),
      ),
    ];
  });
}

/** The questions of competency `ci` named earlier in it or in another before it. */
function questionsAlreadyIn(
  competencies: readonly CompetencyDefinition[],
  ci: number,
): readonly number[] {
  return competencies[ci].questions.flatMap((q, qi) =>
    firstHolder(competencies, ci, qi) === null ? [] : [qi],
  );
}

function firstHolder(
  competencies: readonly CompetencyDefinition[],
  ci: number,
  qi: number,
): number | null {
  const id = competencies[ci].questions[qi].questionId;
  const earlier = competencies
    .slice(0, ci + 1)
    .findIndex((c, i) =>
      (i === ci ? c.questions.slice(0, qi) : c.questions).some(
        (q) => q.questionId === id,
      ),
    );
  return earlier === -1 ? null : earlier;
}

function repeatMessage(
  competencies: readonly CompetencyDefinition[],
  ci: number,
  qi: number,
  label: string,
): string {
  const holder = firstHolder(competencies, ci, qi) as number;
  return holder === ci
    ? `${label} names a question twice.`
    : `${label} names a question that is already in "${competencies[holder].name}". A question can be in one competency only.`;
}

// ─── Maps ───────────────────────────────────────────────────────────────────

/** Maps of the template's own competencies, each in one map only. */
export function mapProblems(d: Definition): readonly DefinitionProblem[] {
  if (d.maps === null) return [];
  if (d.scoring.competencies === null) {
    return [
      problem(
        'maps',
        'Maps group the template’s own competencies. Add competencies, or remove the maps.',
      ),
    ];
  }
  const keys = d.scoring.competencies.map((c) => c.key);
  const repeated = repeatedIndexes(d.maps, (m) => m.key);
  return d.maps.flatMap((m, mi) => [
    ...(repeated.includes(mi)
      ? [problem(`maps.${mi}.key`, `Map ${mi + 1} has the key of another map.`)]
      : []),
    ...(isBlank(m.name)
      ? [problem(`maps.${mi}.name`, `Map ${mi + 1} needs a name.`)]
      : []),
    ...mapCompetencyProblems(d.maps as readonly MapDefinition[], mi, keys),
  ]);
}

function mapCompetencyProblems(
  maps: readonly MapDefinition[],
  mi: number,
  competencyKeys: readonly string[],
): readonly DefinitionProblem[] {
  const m = maps[mi];
  const at = `maps.${mi}.competencyKeys`;
  if (m.competencyKeys.length === 0) {
    return [problem(at, `Map ${mi + 1} needs at least one competency.`)];
  }
  return m.competencyKeys.flatMap((key, ki) => {
    if (!competencyKeys.includes(key)) {
      return [
        problem(
          `${at}.${ki}`,
          `Map ${mi + 1} names a competency the template does not have.`,
        ),
      ];
    }
    const earlier = [
      ...maps.slice(0, mi).flatMap((other) => other.competencyKeys),
      ...m.competencyKeys.slice(0, ki),
    ];
    return earlier.includes(key)
      ? [
          problem(
            `${at}.${ki}`,
            `Map ${mi + 1} names a competency that is already in a map. A competency can be in one map only.`,
          ),
        ]
      : [];
  });
}

// ─── Band sets and schemes ──────────────────────────────────────────────────

/** Keys used once; each scheme's band sets and maps exist. */
export function bandProblems(d: Definition): readonly DefinitionProblem[] {
  const setKeys = d.bandSets.map((s) => s.key);
  const mapKeys = (d.maps ?? []).map((m) => m.key);
  const repeatedSchemes = repeatedIndexes(d.bandSchemes, (s) => s.key);
  return [
    ...repeatedIndexes(d.bandSets, (s) => s.key).map((i) =>
      problem(
        `bandSets.${i}.key`,
        `Band set ${i + 1} has the key of another band set.`,
      ),
    ),
    ...d.bandSchemes.flatMap((s, si) => {
      const at = `bandSchemes.${si}`;
      const name = `Band scheme "${s.name}"`;
      const missingSet = `${name} names a band set the template does not have.`;
      return [
        ...(repeatedSchemes.includes(si)
          ? [
              problem(
                `${at}.key`,
                `${name} has the key of another band scheme.`,
              ),
            ]
          : []),
        ...(setKeys.includes(s.defaultBandSetKey)
          ? []
          : [problem(`${at}.defaultBandSetKey`, missingSet)]),
        ...s.byMap.flatMap((entry, ei) => [
          ...(!mapKeys.includes(entry.mapKey)
            ? [
                problem(
                  `${at}.byMap.${ei}.mapKey`,
                  `${name} names a map the template does not have.`,
                ),
              ]
            : s.byMap.slice(0, ei).some((e) => e.mapKey === entry.mapKey)
              ? [
                  problem(
                    `${at}.byMap.${ei}.mapKey`,
                    `${name} names a map twice.`,
                  ),
                ]
              : []),
          ...(setKeys.includes(entry.bandSetKey)
            ? []
            : [problem(`${at}.byMap.${ei}.bandSetKey`, missingSet)]),
        ]),
      ];
    }),
  ];
}

// ─── Blocks that name schemes and maps ──────────────────────────────────────

/** Every block that places figures in bands names a scheme the template defines; maps named exist. */
export function blockReferenceProblems(
  d: Definition,
): readonly DefinitionProblem[] {
  const schemes = d.bandSchemes.map((s) => s.key);
  const maps = d.maps === null ? null : d.maps.map((m) => m.key);
  return d.blocks.flatMap((b, i) =>
    referencesOf(b, `blocks.${i}`, schemes, maps),
  );
}

/** The problem where a block asks for maps and the template has none. */
const mapsMissing = (
  asks: boolean,
  maps: readonly string[] | null,
  path: string,
  message: string,
): readonly DefinitionProblem[] =>
  asks && maps === null ? [problem(path, message)] : [];

function referencesOf(
  b: ReportBlock,
  at: string,
  schemes: readonly string[],
  maps: readonly string[] | null,
): readonly DefinitionProblem[] {
  const name = 'title' in b ? `"${b.title}"` : BLOCK_NAME[b.kind];
  const scheme = (key: string | null, path: string) =>
    key === null || schemes.includes(key)
      ? []
      : [
          problem(
            path,
            `${name} names a band scheme the template does not have.`,
          ),
        ];
  switch (b.kind) {
    case 'BY_RATER_GROUP':
      return [
        ...rateGroupMapProblems(b, at, name, maps),
        ...scheme(b.bandSchemeKey, `${at}.bandSchemeKey`),
      ];
    case 'QUESTION_BY_QUESTION':
      return [
        ...mapsMissing(
          b.filter.competencyQuestionsByMap,
          maps,
          `${at}.filter.competencyQuestionsByMap`,
          `${name} shows questions under their maps, but the template has no maps.`,
        ),
        ...scheme(b.bandSchemeKey, `${at}.bandSchemeKey`),
      ];
    case 'STRENGTHS_AND_AREAS':
      return b.selection.kind === 'BY_BAND'
        ? [
            ...scheme(
              b.selection.bandSchemeKey,
              `${at}.selection.bandSchemeKey`,
            ),
            ...mapsMissing(
              b.selection.countsPerMap,
              maps,
              `${at}.selection.countsPerMap`,
              `${name} counts by map, but the template has no maps.`,
            ),
          ]
        : [];
    case 'BAND_LEGEND':
      return scheme(b.bandSchemeKey, `${at}.bandSchemeKey`);
    default:
      return [];
  }
}

function rateGroupMapProblems(
  b: Extract<ReportBlock, { kind: 'BY_RATER_GROUP' }>,
  at: string,
  name: string,
  maps: readonly string[] | null,
): readonly DefinitionProblem[] {
  if (b.level !== 'MAPS_AND_COMPETENCIES') {
    return b.mapKeys === null
      ? []
      : [
          problem(
            `${at}.mapKeys`,
            `${name} names maps but is not shown by map.`,
          ),
        ];
  }
  if (maps === null) {
    return [
      problem(
        `${at}.level`,
        `${name} is shown by map, but the template has no maps.`,
      ),
    ];
  }
  return (b.mapKeys ?? []).flatMap((key, ki) =>
    maps.includes(key)
      ? []
      : [
          problem(
            `${at}.mapKeys.${ki}`,
            `${name} names a map the template does not have.`,
          ),
        ],
  );
}

// ─── Group weights and lists that name a question once ──────────────────────

/** One weight for each group of others under `GROUP_WEIGHTED`, and none otherwise. */
export function groupWeightProblems(
  d: Definition,
): readonly DefinitionProblem[] {
  const s = d.scoring;
  if (s.combineGroups !== 'GROUP_WEIGHTED') {
    return s.groupWeights === null
      ? []
      : [
          problem(
            'scoring.groupWeights',
            'Group weights are used only when groups are weighted. Remove them, or weight the groups.',
          ),
        ];
  }
  if (s.groupWeights === null) {
    return [
      problem(
        'scoring.groupWeights',
        'Weighted groups need a weight for each group of others.',
      ),
    ];
  }
  const weights = s.groupWeights;
  const unweighted = s.othersGroups.filter(
    (g) => !weights.some((w) => w.raterGroupType === g),
  );
  return [
    ...weights.flatMap((w, wi) =>
      s.othersGroups.includes(w.raterGroupType) &&
      !weights.slice(0, wi).some((e) => e.raterGroupType === w.raterGroupType)
        ? []
        : [
            problem(
              `scoring.groupWeights.${wi}.raterGroupType`,
              `${groupName(w.raterGroupType)} has a weight but is not one of the groups of others, or is weighted twice.`,
            ),
          ],
    ),
    ...(unweighted.length === 0
      ? []
      : [
          problem(
            'scoring.groupWeights',
            `Every group of others needs a weight. ${unweighted.map(groupName).join(' and ')} has none.`,
          ),
        ]),
  ];
}

/** A question reversed once, given one "not applicable" value and one short label. */
export function questionListProblems(
  d: Definition,
): readonly DefinitionProblem[] {
  return [
    ...repeatedIndexes(d.scoring.reversedQuestionIds, (id) => id).map((i) =>
      problem(
        `scoring.reversedQuestionIds.${i}`,
        'This question is already reversed.',
      ),
    ),
    ...repeatedIndexes(d.scoring.notApplicable, (n) => n.questionId).map((i) =>
      problem(
        `scoring.notApplicable.${i}.questionId`,
        'This question already has a value that means not applicable. A question can have one only.',
      ),
    ),
    ...repeatedIndexes(d.shortLabels, (l) => l.questionId).map((i) =>
      problem(
        `shortLabels.${i}.questionId`,
        'This question already has a short label.',
      ),
    ),
  ];
}
