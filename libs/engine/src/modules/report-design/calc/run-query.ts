import type {
  Calculation,
  DecimalPlaces,
  DesignQuery,
  QueryRowSource,
  RatingScale,
} from '@orbit360/contract';
import {
  NO_QUESTION_IN_BLOCK,
  gapLine,
  noSelfRating,
  rankedNotes,
} from '../../reporting/report/template/layout-block-words';
import { meetsThreshold } from '../../reporting/report/template/layout-gaps';
import { capitalised } from '../../reporting/report/template/layout-labels';
import {
  highestSentence,
  highlightsNote,
  lowestSentence,
  noGapSentence,
  selfAboveSentence,
  selfBelowSentence,
} from '../../reporting/report/template/layout-words';
import { formatFor } from '../check/query-rules';
import {
  responsesShown,
  workGroup,
  workSet,
  workValue,
  type Writing,
} from './calculations';
import { isShown, type Worked } from './format';
import { limitOf, pickOf, sortOf } from './rank';
import type {
  ReleasedOption,
  ReleasedReport,
  ReleasedSet,
} from './released-types';
import { rowsOf, type QueryRow, type Subject } from './rows';
import { columnsOf, type SeriesColumn } from './series';

/**
 * One query worked out: its columns, its rows with a worked result in every
 * cell, and the report's own words about them. Everything is read from the
 * released values and markers the one reader gives (released.ts).
 */
export interface WorkedRow {
  readonly key: string;
  readonly name: string;
  readonly detail: string | null;
  readonly cells: readonly Worked[];
  readonly choices: readonly ReleasedOption[] | null;
  readonly sentence: string | null;
  readonly by: Worked | null;
  readonly first: Worked | null;
  /** The section the row is, or `null`: what a row's name carries to. */
  readonly sectionKey: string | null;
}

export interface QueryResult {
  readonly columns: readonly Pick<SeriesColumn, 'key' | 'label'>[];
  readonly rows: readonly WorkedRow[];
  readonly scale: RatingScale | null;
  /** The line over the rows, where the query has one to say. */
  readonly caption: string | null;
  /** The one sentence where there is no row; `null` otherwise. */
  readonly note: string | null;
}

/** What the rows of a source are called in a sentence. */
const PLURAL: Readonly<Partial<Record<QueryRowSource, string>>> = {
  SECTIONS: 'categories',
  QUESTIONS: 'questions',
  ITEMS: 'items',
};

function valueLabel(
  calculation: Calculation,
  source: QueryRowSource,
  released: ReleasedReport,
): string {
  const { words } = released;
  switch (calculation) {
    case 'MEAN_OF_OTHERS':
      return capitalised(words.others);
    case 'SELF':
      return words.name.SELF;
    case 'GAP':
      return 'Gap';
    case 'LOWEST_GROUP':
      return 'Lowest group';
    case 'HIGHEST_GROUP':
      return 'Highest group';
    case 'GROUP_SPREAD':
      return 'Spread between groups';
    case 'RESPONSE_COUNT':
      if (source === 'RATER_GROUPS' || source === 'SUBJECT') return 'Responses';
      return source === 'OVERALL'
        ? 'Responses from the groups shown'
        : 'Ratings from the groups shown';
    case 'SHARE_OF_SCALE':
      return 'Share of the scale';
    case 'SHARE_OF_RATINGS':
      return 'Share of ratings';
    case 'MEAN':
      return 'Average';
  }
}

function writingOf(query: DesignQuery, released: ReleasedReport): Writing {
  const percent = formatFor(query.calculation) === 'PERCENT';
  const chosen: DecimalPlaces | null = query.format.decimals;
  return {
    places: percent ? released.places : (chosen ?? released.places),
    percentPlaces: percent ? (chosen ?? 0) : 0,
    words: released.words,
  };
}

function cellOf(
  row: QueryRow,
  calculation: Calculation,
  column: SeriesColumn,
  source: QueryRowSource,
  released: ReleasedReport,
  writing: Writing,
): Worked {
  switch (row.type) {
    case 'SET':
      return calculation === 'RESPONSE_COUNT' &&
        source === 'OVERALL' &&
        column.member === null
        ? responsesShown(released.groups)
        : workSet(calculation, row.set, column.member, writing);
    case 'GROUP':
      return workGroup(calculation, row.group, released.overall, writing);
    case 'VALUE':
      return workValue(
        calculation,
        row.value,
        column.member ?? 'OTHERS',
        writing,
      );
    case 'CHOICE':
      return { outcome: 'NO_ANSWER' };
  }
}

/** The gap of a set between self and others, on the figures as the report shows them, where it is at the threshold. */
function gapAtThreshold(
  set: ReleasedSet,
  released: ReleasedReport,
): {
  readonly self: string;
  readonly others: string;
  readonly size: string;
  readonly selfAbove: boolean;
} | null {
  const writing: Writing = {
    places: released.places,
    percentPlaces: 0,
    words: released.words,
  };
  const self = workSet('SELF', set, null, writing);
  const others = workSet('MEAN_OF_OTHERS', set, null, writing);
  const gap = workSet('GAP', set, null, writing);
  if (!isShown(self) || !isShown(others) || !isShown(gap) || gap.units === 0) {
    return null;
  }
  return meetsThreshold(gap.units, released.gap.threshold, released.places)
    ? {
        self: self.text,
        others: others.text,
        size: gap.text,
        selfAbove: self.units > others.units,
      }
    : null;
}

function sentenceOf(
  row: QueryRow,
  query: DesignQuery,
  released: ReleasedReport,
  shown: Worked | null,
  ranked: number,
): string | null {
  if (row.type !== 'SET') return null;
  const { words, gap } = released;
  if (query.calculation === 'GAP' || query.only === 'GAPS_AT_THRESHOLD') {
    const found = gapAtThreshold(row.set, released);
    if (found === null) return null;
    if (query.calculation !== 'GAP') {
      return gapLine(
        found.self,
        found.size,
        found.selfAbove,
        found.others,
        words,
      );
    }
    return found.selfAbove
      ? selfAboveSentence(found.others, found.self, gap.selfAboveWords, words)
      : selfBelowSentence(found.others, found.self, gap.selfBelowWords, words);
  }
  const { pick } = query;
  const plural = PLURAL[query.rows.source];
  if (
    pick.kind !== 'ALL' &&
    pick.n === 1 &&
    pick.by === 'MEAN_OF_OTHERS' &&
    query.calculation === 'MEAN_OF_OTHERS' &&
    plural !== undefined &&
    shown !== null &&
    isShown(shown)
  ) {
    return pick.kind === 'TOP'
      ? highestSentence(shown.text, ranked, plural, words)
      : lowestSentence(shown.text, ranked, plural, words);
  }
  return null;
}

function noteOf(
  query: DesignQuery,
  released: ReleasedReport,
  why: 'NONE' | 'NO_DIFFERENCE' | null,
): string | null {
  const { words } = released;
  if (why !== null) {
    const notes = rankedNotes(words);
    return why === 'NONE' ? notes.none : notes.noDifference;
  }
  if (query.only === 'GAPS_AT_THRESHOLD') {
    const selfShown = released.overall?.members.some(
      ({ raterGroupType, figure }) =>
        raterGroupType === 'SELF' && figure.outcome === 'RELEASED',
    );
    return selfShown
      ? noGapSentence(released.gap.threshold, released.places, words)
      : noSelfRating(words);
  }
  return query.rows.source === 'QUESTIONS' ? NO_QUESTION_IN_BLOCK : null;
}

/** The scale every row of figures is on, where they share one. */
function scaleOf(
  rows: readonly QueryRow[],
  released: ReleasedReport,
): RatingScale | null {
  const scales = rows.flatMap((row) =>
    row.type === 'SET' ? [row.set.scale] : [],
  );
  if (scales.length === 0) return released.mainScale;
  const [first] = scales;
  return first !== null &&
    scales.every(
      (scale) =>
        scale !== null &&
        scale.min === first.min &&
        scale.max === first.max &&
        scale.step === first.step,
    )
    ? first
    : null;
}

const keyOf = (
  row: QueryRow,
): { key: string; name: string; detail: string | null } => {
  switch (row.type) {
    case 'SET':
      return { key: row.set.key, name: row.set.name, detail: row.set.detail };
    case 'CHOICE':
      return {
        key: row.question.key,
        name: row.question.name,
        detail: row.question.detail,
      };
    case 'GROUP':
      return { key: row.group.raterGroupType, name: '', detail: null };
    case 'VALUE':
      return {
        key: String(row.value.value),
        name: String(row.value.value),
        detail: null,
      };
  }
};

/** A query worked out against the released values of one report, at the subject of its repeat. */
export function runQuery(
  query: DesignQuery,
  extraColumns: readonly Calculation[],
  released: ReleasedReport,
  subject: Subject | null,
): QueryResult {
  const { source } = query.rows;
  const writing = writingOf(query, released);
  const columns = columnsOf(
    query.series,
    released.groups,
    released.words,
    valueLabel(query.calculation, source, released),
  );
  const extras: readonly SeriesColumn[] = extraColumns.map((calculation) => ({
    key: calculation,
    label: valueLabel(calculation, source, released),
    member: null,
  }));
  const defined = rowsOf(query.rows, released, subject).filter(
    (row) =>
      query.only !== 'GAPS_AT_THRESHOLD' ||
      (row.type === 'SET' && gapAtThreshold(row.set, released) !== null),
  );
  const worked = defined.map((row) => {
    const cells = [
      ...columns.map((column) =>
        cellOf(row, query.calculation, column, source, released, writing),
      ),
      ...extras.map((column) =>
        cellOf(
          row,
          column.key as Calculation,
          column,
          source,
          released,
          writing,
        ),
      ),
    ];
    const named = keyOf(row);
    return {
      row,
      ...named,
      name:
        row.type === 'GROUP'
          ? released.words.name[row.group.raterGroupType]
          : named.name,
      cells,
      by:
        query.pick.kind === 'ALL' ||
        row.type === 'CHOICE' ||
        row.type === 'VALUE'
          ? null
          : row.type === 'SET'
            ? workSet(query.pick.by, row.set, null, writing)
            : workGroup(query.pick.by, row.group, released.overall, writing),
      first: cells[0] ?? null,
    };
  });
  const picked = pickOf(worked, query.pick);
  const rows = limitOf(sortOf(picked.rows, query.sort), query.limit);
  return {
    columns: [...columns, ...extras].map(({ key, label }) => ({ key, label })),
    rows: rows.map(({ row, key, name, detail, cells, by, first }) => ({
      key,
      name,
      detail,
      cells,
      choices: row.type === 'CHOICE' ? row.question.options : null,
      sentence: sentenceOf(row, query, released, first, picked.ranked),
      by,
      first,
      sectionKey:
        row.type === 'SET' && row.set.kind === 'SECTION' ? row.set.key : null,
    })),
    scale: scaleOf(defined, released),
    caption:
      query.only === 'GAPS_AT_THRESHOLD' && source === 'SECTIONS'
        ? highlightsNote(
            released.gap.threshold,
            released.places,
            released.words,
          )
        : null,
    note: rows.length === 0 ? noteOf(query, released, picked.why) : null,
  };
}
