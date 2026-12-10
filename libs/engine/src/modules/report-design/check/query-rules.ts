import type {
  Calculation,
  DefinitionProblem,
  DesignQuery,
  FigureType,
  QueryFormat,
  QueryRowSource,
  QuerySeriesKind,
  RepeatOver,
} from '@orbit360/contract';
import { CALCULATIONS, DESIGN_LIMITS } from '@orbit360/contract';

/**
 * Which choices of a query go together. This one table is what the schema
 * refuses by and what the builder offers from, so a query that can be made
 * is a query that can be worked out. Every calculation reads released cells
 * only; none of these rules is what keeps a withheld result out, they only
 * keep a query meaningful.
 */

const NONE: readonly QuerySeriesKind[] = ['NONE'];
const MEMBERS: readonly QuerySeriesKind[] = [
  'ALL_OTHERS',
  'SELF_AND_OTHERS',
  'RATER_GROUPS',
];
const ANY: readonly QuerySeriesKind[] = ['NONE', ...MEMBERS];
const SPREAD: readonly QuerySeriesKind[] = ['ALL_OTHERS', 'RATER_GROUPS'];

type SeriesByCalculation = Readonly<
  Partial<Record<Calculation, readonly QuerySeriesKind[]>>
>;

/** Rows that are a set of questions: the overall, a section, a question. */
const OF_A_SET: SeriesByCalculation = {
  MEAN: MEMBERS,
  MEAN_OF_OTHERS: NONE,
  SELF: NONE,
  GAP: NONE,
  LOWEST_GROUP: NONE,
  HIGHEST_GROUP: NONE,
  GROUP_SPREAD: NONE,
  RESPONSE_COUNT: ANY,
  SHARE_OF_SCALE: MEMBERS,
};

/** Rows that are rater groups: the row is the member, so there is no series to add. */
const OF_A_GROUP: SeriesByCalculation = {
  MEAN: NONE,
  RESPONSE_COUNT: NONE,
  SHARE_OF_SCALE: NONE,
};

/** Rows that are the values of the scale. */
const OF_A_VALUE: SeriesByCalculation = {
  SHARE_OF_RATINGS: SPREAD,
  RESPONSE_COUNT: SPREAD,
};

/** The rule table: for each source of rows, the series each calculation may take. A calculation not listed is not offered. */
export const QUERY_RULES: Readonly<
  Record<QueryRowSource, SeriesByCalculation>
> = {
  OVERALL: OF_A_SET,
  SECTIONS: OF_A_SET,
  QUESTIONS: OF_A_SET,
  ITEMS: OF_A_SET,
  // A subject is a section or a rater group; only what both can answer.
  SUBJECT: { MEAN: ['NONE', 'ALL_OTHERS'], RESPONSE_COUNT: NONE },
  RATER_GROUPS: OF_A_GROUP,
  SCALE_VALUES: OF_A_VALUE,
};

/** The series a calculation may take on rows of a source; empty where it is not offered at all. */
export function seriesAllowed(
  source: QueryRowSource,
  calculation: Calculation,
): readonly QuerySeriesKind[] {
  return QUERY_RULES[source][calculation] ?? [];
}

/** The calculations offered for rows of a source, in the catalogue's order. */
export function calculationsFor(
  source: QueryRowSource,
): readonly Calculation[] {
  return CALCULATIONS.filter(
    (calculation) => seriesAllowed(source, calculation).length > 0,
  );
}

/** The calculations that take no series on rows of a source: what an extra column, a pick and a sort by value may use. */
export function standaloneFor(source: QueryRowSource): readonly Calculation[] {
  return CALCULATIONS.filter((calculation) =>
    seriesAllowed(source, calculation).includes('NONE'),
  );
}

/** The calculations rows can be ranked by: those that give a number on its own. */
const RANKABLE: readonly Calculation[] = [
  'MEAN',
  'MEAN_OF_OTHERS',
  'SELF',
  'GAP',
  'GROUP_SPREAD',
  'RESPONSE_COUNT',
  'SHARE_OF_SCALE',
];

export function pickCalculationsFor(
  source: QueryRowSource,
): readonly Calculation[] {
  return standaloneFor(source).filter((calculation) =>
    RANKABLE.includes(calculation),
  );
}

/** How a calculation's result is written: the two shares as a percentage, every other as a number. */
export function formatFor(calculation: Calculation): QueryFormat {
  return calculation === 'SHARE_OF_SCALE' || calculation === 'SHARE_OF_RATINGS'
    ? 'PERCENT'
    : 'NUMBER';
}

/** Whether rows of a source can be kept to those with a gap at the threshold: only rows that have a self and an others' figure. */
export function gapFilterAllowed(source: QueryRowSource): boolean {
  return QUERY_RULES[source] === OF_A_SET;
}

/** The repeats under which rows of the subject mean something. */
const SUBJECT_REPEATS: readonly RepeatOver[] = ['SECTION', 'RATER_GROUP'];

/** The calculations each type of figure can draw. */
export const FIGURE_CALCULATIONS: Readonly<
  Record<FigureType, readonly Calculation[]>
> = {
  BARS: [
    'MEAN',
    'MEAN_OF_OTHERS',
    'SELF',
    'SHARE_OF_SCALE',
    'SHARE_OF_RATINGS',
  ],
  DOT_PLOT: ['MEAN'],
  TALLY: ['RESPONSE_COUNT', 'SHARE_OF_RATINGS'],
  RING: ['MEAN', 'MEAN_OF_OTHERS', 'SELF', 'SHARE_OF_SCALE'],
};

/** Where a query stands: what it feeds, and the repeat it is under. */
export interface QueryPlace {
  readonly kind: 'TABLE' | 'FIGURE' | 'BIG_NUMBER';
  readonly figureType?: FigureType;
  readonly extraColumns?: readonly Calculation[];
  /** The repeat of the block, or else of its page; `null` for neither. */
  readonly repeat: RepeatOver | null;
}

const problem = (path: string, message: string): DefinitionProblem => ({
  path,
  message,
});

/** Whether a query gives one cell, as a big number needs. */
function givesOneCell(query: DesignQuery): boolean {
  const { rows } = query;
  const oneRow =
    rows.source === 'OVERALL' ||
    rows.source === 'SUBJECT' ||
    (rows.source === 'ITEMS' && rows.items.length === 1) ||
    (rows.source === 'SECTIONS' && rows.keys?.length === 1) ||
    (rows.source === 'RATER_GROUPS' && rows.groups?.length === 1);
  const oneColumn =
    query.series.kind === 'NONE' || query.series.kind === 'ALL_OTHERS';
  return oneRow && oneColumn && query.pick.kind === 'ALL';
}

function subjectProblems(
  query: DesignQuery,
  place: QueryPlace,
  path: string,
): readonly DefinitionProblem[] {
  const { rows } = query;
  if (rows.source === 'SUBJECT') {
    return place.repeat !== null && SUBJECT_REPEATS.includes(place.repeat)
      ? []
      : [
          problem(
            `${path}.rows.source`,
            'Rows of the subject need a page or a block that repeats over sections or rater groups.',
          ),
        ];
  }
  if (rows.source === 'QUESTIONS' && rows.of === 'SUBJECT') {
    return place.repeat === 'SECTION'
      ? []
      : [
          problem(
            `${path}.rows.of`,
            'The questions of the subject need a page or a block that repeats over sections.',
          ),
        ];
  }
  return [];
}

function pickProblems(
  query: DesignQuery,
  path: string,
): readonly DefinitionProblem[] {
  const { pick, rows } = query;
  if (pick.kind === 'ALL') return [];
  return pickCalculationsFor(rows.source).includes(pick.by)
    ? []
    : [
        problem(
          `${path}.pick.by`,
          `Rows from ${rows.source} cannot be ranked by ${pick.by}.`,
        ),
      ];
}

function placeProblems(
  query: DesignQuery,
  place: QueryPlace,
  path: string,
): readonly DefinitionProblem[] {
  const found: DefinitionProblem[] = [];
  const blockPath = path.replace(/\.query$/, '');
  if (place.kind === 'BIG_NUMBER' && !givesOneCell(query)) {
    found.push(
      problem(path, 'A big number needs a query that gives one figure.'),
    );
  }
  if (
    place.kind === 'FIGURE' &&
    place.figureType !== undefined &&
    !FIGURE_CALCULATIONS[place.figureType].includes(query.calculation)
  ) {
    found.push(
      problem(
        `${path}.calculation`,
        `A figure of the type ${place.figureType} cannot draw ${query.calculation}.`,
      ),
    );
  }
  const extras = place.extraColumns ?? [];
  if (extras.length > DESIGN_LIMITS.extraColumns) {
    found.push(
      problem(
        `${blockPath}.extraColumns`,
        `A table may have at most ${DESIGN_LIMITS.extraColumns} extra columns.`,
      ),
    );
  }
  const offered = standaloneFor(query.rows.source);
  extras.forEach((calculation, at) => {
    if (
      !offered.includes(calculation) ||
      !gapFilterAllowed(query.rows.source)
    ) {
      found.push(
        problem(
          `${blockPath}.extraColumns.${at}`,
          `Rows from ${query.rows.source} cannot have a column of ${calculation}.`,
        ),
      );
    }
  });
  return found;
}

/** Every problem of one query where it stands. `path` is the query's path in the design, ending `.query`. */
export function queryProblems(
  query: DesignQuery,
  place: QueryPlace,
  path: string,
): readonly DefinitionProblem[] {
  const { rows, series, calculation } = query;
  const allowed = seriesAllowed(rows.source, calculation);
  const found: DefinitionProblem[] = [];
  if (allowed.length === 0) {
    found.push(
      problem(
        `${path}.calculation`,
        `${calculation} cannot be worked out for rows from ${rows.source}.`,
      ),
    );
  } else if (!allowed.includes(series.kind)) {
    found.push(
      problem(
        `${path}.series.kind`,
        `${calculation} for rows from ${rows.source} cannot take the series ${series.kind}.`,
      ),
    );
  }
  if (query.format.as !== formatFor(calculation)) {
    found.push(
      problem(
        `${path}.format.as`,
        `${calculation} is written as ${formatFor(calculation)}.`,
      ),
    );
  }
  if (query.only === 'GAPS_AT_THRESHOLD' && !gapFilterAllowed(rows.source)) {
    found.push(
      problem(
        `${path}.only`,
        `Rows from ${rows.source} have no gap between self and others to keep to.`,
      ),
    );
  }
  return [
    ...found,
    ...subjectProblems(query, place, path),
    ...pickProblems(query, path),
    ...placeProblems(query, place, path),
  ];
}
