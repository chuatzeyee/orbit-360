import {
  RBL_LIMITS as L,
  type DefinitionProblem,
  type FieldError,
  type ReportTemplateDefinition,
} from '@orbit360/contract';
import type { Panel } from '../words';

/**
 * Problems beside the settings they concern. A problem's path
 * runs into the definition (`blocks.3.title`), as the server's do; the name of the
 * template is `name`. The form finds the plain ones as they are typed; the server finds
 * the rest at every save, and refuses publication with all of them.
 */

/** The editor's places: its panels, and its details (the name and description). */
export type Place = Panel | 'DETAILS';

export interface ProblemPlace {
  readonly panel: Place;
  /** The block concerned, in the block list; `null` for any other setting. */
  readonly block: number | null;
}

const PLACES: readonly (readonly [RegExp, Place])[] = [
  [/^(blocks|parts|commentsSayingNothing|copyrightLine)(\.|$)/, 'BLOCKS'],
  [/^(scoring\.competencies|maps|shortLabels)(\.|$)/, 'COMPETENCIES'],
  [/^(scoring|display|gap|minimums)(\.|$)/, 'FIGURES'],
  [/^(bandSets|bandSchemes)(\.|$)/, 'BANDS'],
  [/^labels(\.|$)/, 'LABELS'],
];

export function placeOf(path: string): ProblemPlace {
  const panel =
    PLACES.find(([pattern]) => pattern.test(path))?.[1] ?? 'DETAILS';
  const block = /^blocks\.(\d+)/.exec(path);
  return { panel, block: block ? Number(block[1]) : null };
}

/** The messages of the problems at a path and beneath it. */
export function problemsAt(
  problems: readonly DefinitionProblem[],
  path: string,
): readonly string[] {
  return problems
    .filter((p) => p.path === path || p.path.startsWith(`${path}.`))
    .map((p) => p.message);
}

/** The messages of the problems at a path and not beneath it: for a message about a whole list, whose items say their own. */
export function problemsExactlyAt(
  problems: readonly DefinitionProblem[],
  path: string,
): readonly string[] {
  return problems.filter((p) => p.path === path).map((p) => p.message);
}

/** How many problems each place holds, for the counts on its tab. */
export function countByPanel(
  problems: readonly DefinitionProblem[],
): Readonly<Record<Place, number>> {
  const counts: Record<Place, number> = {
    DETAILS: 0,
    BLOCKS: 0,
    FIGURES: 0,
    COMPETENCIES: 0,
    BANDS: 0,
    LABELS: 0,
  };
  return problems.reduce(
    (sum, p) => ({
      ...sum,
      [placeOf(p.path).panel]: sum[placeOf(p.path).panel] + 1,
    }),
    counts,
  );
}

/** A refused save's fields (`definition.blocks.2.title`, `name`) as problems in the definition. */
export function serverProblemsOf(
  fields: readonly FieldError[],
): readonly DefinitionProblem[] {
  return fields.map(({ path, message }) => ({
    path: path === 'definition' ? '' : path.replace(/^definition\./, ''),
    message,
  }));
}

const problem = (path: string, message: string): DefinitionProblem => ({
  path,
  message,
});

/** A required text: missing, or longer than allowed; otherwise nothing. */
function textProblems(
  path: string,
  value: string | null,
  max: number,
  missing: string,
  what: string,
): readonly DefinitionProblem[] {
  const text = (value ?? '').trim();
  if (text === '') return [problem(path, missing)];
  if ((value ?? '').length > max) {
    return [problem(path, `${what} can be up to ${max} characters.`)];
  }
  return [];
}

/** What the form itself can tell is wrong, in the order the settings appear. */
export function localProblems(
  name: string,
  definition: ReportTemplateDefinition,
): readonly DefinitionProblem[] {
  return [
    ...textProblems(
      'name',
      name,
      L.nameLength,
      'Give the template a name.',
      'A name',
    ),
    ...definition.blocks.flatMap(blockProblems),
    ...copyrightLineProblems(definition),
    ...competencyProblems(definition),
    ...bandProblems(definition),
    ...labelProblems(definition),
  ];
}

/** A copyright line too long, or with a line break or other control character, as a pasted one may have. */
function copyrightLineProblems(
  definition: ReportTemplateDefinition,
): readonly DefinitionProblem[] {
  const line = definition.copyrightLine ?? '';
  return line.length > L.copyrightLineLength ||
    /[\p{Cc}\u2028\u2029]/u.test(line)
    ? [
        problem(
          'copyrightLine',
          `A copyright line is one line of up to ${L.copyrightLineLength} characters, with no line break.`,
        ),
      ]
    : [];
}

function blockProblems(
  block: ReportTemplateDefinition['blocks'][number],
  index: number,
): readonly DefinitionProblem[] {
  const at = `blocks.${index}`;
  const title =
    'title' in block
      ? textProblems(
          `${at}.title`,
          block.title,
          L.titleLength,
          'Give this block a title.',
          'A title',
        )
      : [];
  switch (block.kind) {
    case 'TEXT':
      return [
        ...title,
        ...textProblems(
          `${at}.text`,
          block.text,
          L.textLength,
          'Write the text this block shows.',
          'The text',
        ),
      ];
    case 'WHO_RESPONDED':
      return block.commentCounts
        ? [
            ...title,
            ...textProblems(
              `${at}.commentLabel`,
              block.commentLabel,
              L.groupLabelLength,
              'Give the comment counts a label.',
              'A label',
            ),
          ]
        : title;
    default:
      return title;
  }
}

function competencyProblems(
  definition: ReportTemplateDefinition,
): readonly DefinitionProblem[] {
  const competencies = (definition.scoring.competencies ?? []).flatMap(
    (c, i) => [
      ...textProblems(
        `scoring.competencies.${i}.name`,
        c.name,
        L.competencyNameLength,
        'Give this competency a name.',
        'A name',
      ),
      ...(c.questions.length === 0
        ? [
            problem(
              `scoring.competencies.${i}.questions`,
              'Choose at least one question for this competency.',
            ),
          ]
        : []),
    ],
  );
  const maps = (definition.maps ?? []).flatMap((m, i) => [
    ...textProblems(
      `maps.${i}.name`,
      m.name,
      L.mapNameLength,
      'Give this map a name.',
      'A name',
    ),
    ...(m.competencyKeys.length === 0
      ? [
          problem(
            `maps.${i}.competencyKeys`,
            'Choose at least one competency for this map.',
          ),
        ]
      : []),
  ]);
  return [...competencies, ...maps];
}

function bandProblems(
  definition: ReportTemplateDefinition,
): readonly DefinitionProblem[] {
  const sets = definition.bandSets.flatMap((set, i) => [
    ...textProblems(
      `bandSets.${i}.name`,
      set.name,
      L.mapNameLength,
      'Give this band set a name.',
      'A name',
    ),
    ...set.bands.flatMap((band, j) =>
      textProblems(
        `bandSets.${i}.bands.${j}.label`,
        band.label,
        L.bandLabelLength,
        'Give this band a label.',
        'A label',
      ),
    ),
  ]);
  const schemes = definition.bandSchemes.flatMap((scheme, i) =>
    textProblems(
      `bandSchemes.${i}.name`,
      scheme.name,
      L.mapNameLength,
      'Give this band scheme a name.',
      'A name',
    ),
  );
  return [...sets, ...schemes];
}

function labelProblems(
  definition: ReportTemplateDefinition,
): readonly DefinitionProblem[] {
  const labels = definition.labels;
  if (!labels) return [];
  return [
    ...labels.groups.flatMap((g, i) =>
      textProblems(
        `labels.groups.${i}.label`,
        g.label,
        L.groupLabelLength,
        'Give this group a label.',
        'A label',
      ),
    ),
    ...textProblems(
      'labels.others',
      labels.others,
      L.othersWordLength,
      'Give the word for others.',
      'The word',
    ),
    ...textProblems(
      'labels.comments',
      labels.comments,
      L.groupLabelLength,
      'Give the word for comments.',
      'The word',
    ),
  ];
}
