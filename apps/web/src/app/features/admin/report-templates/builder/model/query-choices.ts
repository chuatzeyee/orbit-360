import {
  QUERY_ROW_SOURCES,
  type Calculation,
  type DesignQuery,
  type FigureType,
  type QueryRowSource,
  type QueryRows,
  type QuerySeries,
  type QuerySeriesKind,
  type RepeatOver,
} from '@orbit360/contract';
import { reportDesignCheckQueryRules as rules } from '@orbit360/engine';

/**
 * What the query builder offers, read from the engine's one table of rules,
 * and the settling of a query after a choice: every other choice is kept
 * where it still goes with the new one, and takes the first that does where
 * it does not. So a query made here is a query that can be worked out.
 */

/** Where a query stands: what it feeds, the repeat it is under, and the sections that can be named. */
export interface QueryPlace {
  readonly kind: 'TABLE' | 'FIGURE' | 'BIG_NUMBER';
  readonly figureType?: FigureType;
  /** The repeat of the block, or else of its page. */
  readonly repeat: RepeatOver | null;
  /** The keys of the sections of the questionnaire a design is for; empty for a design for any questionnaire. */
  readonly sections: readonly string[];
}

const ONE_CELL: readonly QuerySeriesKind[] = ['NONE', 'ALL_OTHERS'];
const SUBJECT_REPEATS: readonly RepeatOver[] = ['SECTION', 'RATER_GROUP'];

/** The series a calculation may take on rows of a source, where the query stands. */
export function seriesOffered(
  source: QueryRowSource,
  calculation: Calculation,
  place: QueryPlace,
): readonly QuerySeriesKind[] {
  const allowed = rules.seriesAllowed(source, calculation);
  return place.kind === 'BIG_NUMBER'
    ? allowed.filter((kind) => ONE_CELL.includes(kind))
    : allowed;
}

/** The calculations offered for rows of a source, where the query stands. */
export function calculationsOffered(
  source: QueryRowSource,
  place: QueryPlace,
): readonly Calculation[] {
  const drawn =
    place.kind === 'FIGURE' && place.figureType !== undefined
      ? rules.FIGURE_CALCULATIONS[place.figureType]
      : null;
  return rules
    .calculationsFor(source)
    .filter((calculation) => drawn === null || drawn.includes(calculation))
    .filter(
      (calculation) => seriesOffered(source, calculation, place).length > 0,
    );
}

function sourceFits(source: QueryRowSource, place: QueryPlace): boolean {
  if (calculationsOffered(source, place).length === 0) return false;
  switch (source) {
    case 'SUBJECT':
      return place.repeat !== null && SUBJECT_REPEATS.includes(place.repeat);
    // Chosen items are kept where a design has them and are not offered anew.
    case 'ITEMS':
      return false;
    case 'SECTIONS':
      // A big number shows one section, which must be named.
      return place.kind !== 'BIG_NUMBER' || place.sections.length > 0;
    case 'QUESTIONS':
    case 'SCALE_VALUES':
      return place.kind !== 'BIG_NUMBER';
    default:
      return true;
  }
}

/** The sources of rows offered where the query stands. */
export function sourcesOffered(place: QueryPlace): readonly QueryRowSource[] {
  return QUERY_ROW_SOURCES.filter((source) => sourceFits(source, place));
}

/** The rows a source starts with, where the query stands. */
export function rowsFor(source: QueryRowSource, place: QueryPlace): QueryRows {
  const one = place.kind === 'BIG_NUMBER';
  switch (source) {
    case 'SECTIONS':
      return { source, keys: one ? place.sections.slice(0, 1) : null };
    case 'QUESTIONS':
      return { source, of: place.repeat === 'SECTION' ? 'SUBJECT' : 'ALL' };
    case 'RATER_GROUPS':
      return { source, groups: one ? ['MANAGER'] : null };
    case 'ITEMS':
      return { source, items: [] };
    default:
      return { source };
  }
}

/** Rows as they may stand where the query is: the subject only under a repeat over sections, one row for a big number. */
function settledRows(rows: QueryRows, place: QueryPlace): QueryRows {
  if (rows.source === 'ITEMS' && rows.items.length > 0) return rows;
  if (!sourceFits(rows.source, place)) {
    const [first] = sourcesOffered(place);
    return rowsFor(first ?? 'OVERALL', place);
  }
  if (
    rows.source === 'QUESTIONS' &&
    rows.of === 'SUBJECT' &&
    place.repeat !== 'SECTION'
  ) {
    return { source: 'QUESTIONS', of: 'ALL' };
  }
  if (place.kind === 'BIG_NUMBER') {
    if (rows.source === 'SECTIONS' && rows.keys?.length !== 1) {
      return rowsFor('SECTIONS', place);
    }
    if (rows.source === 'RATER_GROUPS' && rows.groups?.length !== 1) {
      return rowsFor('RATER_GROUPS', place);
    }
  }
  return rows;
}

const seriesOf = (kind: QuerySeriesKind): QuerySeries =>
  kind === 'RATER_GROUPS' ? { kind, groups: null } : { kind };

/** A query with every choice made to go with its rows and its place. The same query back where nothing had to give. */
export function settled(query: DesignQuery, place: QueryPlace): DesignQuery {
  const rows = settledRows(query.rows, place);
  const calculations = calculationsOffered(rows.source, place);
  const calculation = calculations.includes(query.calculation)
    ? query.calculation
    : (calculations[0] ?? query.calculation);
  const kinds = seriesOffered(rows.source, calculation, place);
  const series = kinds.includes(query.series.kind)
    ? query.series
    : seriesOf(kinds[0] ?? 'NONE');
  const rankable = rules.pickCalculationsFor(rows.source);
  const pick =
    query.pick.kind === 'ALL' ||
    place.kind === 'BIG_NUMBER' ||
    !rankable.includes(query.pick.by)
      ? ({ kind: 'ALL' } as const)
      : query.pick;
  const next: DesignQuery = {
    ...query,
    rows,
    series,
    calculation,
    pick: query.pick.kind === 'ALL' ? query.pick : pick,
    only: rules.gapFilterAllowed(rows.source) ? query.only : 'ALL',
    format: { ...query.format, as: rules.formatFor(calculation) },
  };
  return JSON.stringify(next) === JSON.stringify(query) ? query : next;
}

/** The calculations a table may add as columns of their own. */
export function extrasOffered(source: QueryRowSource): readonly Calculation[] {
  return rules.gapFilterAllowed(source) ? rules.standaloneFor(source) : [];
}

/** The calculations rows of a source can be ranked by, for the first and the last so many. */
export const ranksOffered = (source: QueryRowSource): readonly Calculation[] =>
  rules.pickCalculationsFor(source);

/** Whether rows of a source can be kept to those with a gap at the threshold. */
export const gapFilterOffered = (source: QueryRowSource): boolean =>
  rules.gapFilterAllowed(source);

/** What the engine's rules say of a query where it stands. */
export function problemsOf(
  query: DesignQuery,
  place: QueryPlace,
  extraColumns: readonly Calculation[] = [],
): readonly string[] {
  return rules
    .queryProblems(
      query,
      {
        kind: place.kind,
        figureType: place.figureType,
        extraColumns,
        repeat: place.repeat,
      },
      'query',
    )
    .map(({ message }) => message);
}
