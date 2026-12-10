import type { DecimalPlaces } from '@orbit360/contract';
import { oneDecimal, toPlaces } from './figures';

/**
 * The one table of an exported file: twenty
 * columns, in this order, the same in both formats. The headings are
 * interface text, so they say reviewee and reviewer.
 *
 * The table holds only columns about the ratee, the question and the result.
 * It has none for a rater's username or identifier, for a time, or for an
 * assignment.
 */

/**
 * One row of a file. A cell that rule does not list as filled is `null`,
 * never nought and never an empty text: the writers have no
 * default to put in its place.
 */
export interface ExportRow {
  readonly cycle: string;
  readonly reviewee: string;
  readonly revieweeUsername: string;
  readonly row: string;
  readonly section: string | null;
  readonly questionNumber: number | null;
  readonly question: string | null;
  readonly category: string | null;
  readonly questionType: string | null;
  readonly raterGroup: string | null;
  readonly reviewer: string | null;
  readonly shown: string;
  readonly whyNotShown: string | null;
  readonly responses: number | null;
  readonly average: number | null;
  readonly median: number | null;
  readonly mostCommon: number | null;
  readonly scale: string | null;
  readonly spread: string | null;
  readonly comment: string | null;
}

export interface Column {
  readonly heading: string;
  readonly key: keyof ExportRow;
  /** Set where the figure is written to one decimal place, as a report shows it. */
  readonly oneDecimal?: true;
  /** Set where the figure is written at the template's decimal places, as the report shows it. */
  readonly templatePlaces?: true;
}

export const COLUMNS: readonly Column[] = [
  { heading: 'Cycle', key: 'cycle' },
  { heading: 'Reviewee', key: 'reviewee' },
  { heading: 'Reviewee username', key: 'revieweeUsername' },
  { heading: 'Row', key: 'row' },
  { heading: 'Section', key: 'section' },
  { heading: 'Question number', key: 'questionNumber' },
  { heading: 'Question', key: 'question' },
  { heading: 'Category', key: 'category' },
  { heading: 'Question type', key: 'questionType' },
  { heading: 'Rater group', key: 'raterGroup' },
  { heading: 'Reviewer', key: 'reviewer' },
  { heading: 'Shown', key: 'shown' },
  { heading: 'Why not shown', key: 'whyNotShown' },
  { heading: 'Responses', key: 'responses' },
  { heading: 'Average', key: 'average', templatePlaces: true },
  { heading: 'Median', key: 'median', oneDecimal: true },
  { heading: 'Most common', key: 'mostCommon' },
  { heading: 'Scale', key: 'scale' },
  { heading: 'Spread', key: 'spread' },
  { heading: 'Comment', key: 'comment' },
];

export const HEADINGS: readonly string[] = COLUMNS.map(
  (column) => column.heading,
);

/** The decimal places a column's figure is written to, or `null` for a figure written as it is. */
export function placesOf(
  column: Column,
  places: DecimalPlaces,
): DecimalPlaces | null {
  if (column.templatePlaces) {
    return places;
  }
  return column.oneDecimal ? 1 : null;
}

/**
 * The cells of a row in the order of the columns. A rounded column's figure
 * is rounded here, once, so that the two formats hold the same value;
 * `places` are the template's (1 under the standard).
 */
export function cellsOf(
  row: ExportRow,
  places: DecimalPlaces = 1,
): (string | number | null)[] {
  return COLUMNS.map((column) => {
    const value = row[column.key];
    const rounding = placesOf(column, places);
    if (typeof value !== 'number' || rounding === null) {
      return value;
    }
    return rounding === 1 ? oneDecimal(value) : toPlaces(value, rounding);
  });
}
