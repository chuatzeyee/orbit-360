import type { DecimalPlaces } from '@orbit360/contract';
import { COLUMNS, HEADINGS, placesOf, type ExportRow } from './columns';
import { figureText } from './figures';

/** The mark that tells a spreadsheet program the file is UTF-8. */
export const BYTE_ORDER_MARK = '\uFEFF';
const LINE_END = '\r\n';
const MUST_BE_QUOTED = /[",\r\n]/;

/** One row of a file with the decimal places its Average is written at. */
export interface PlacedRow {
  readonly row: ExportRow;
  readonly places: DecimalPlaces;
}

/**
 * A CSV file as text: one table; the byte-order mark and the header row
 * always, so a file with no data row still has both; commas; a field quoted
 * only when it must be, a quotation mark inside it doubled; every line ended
 * by a carriage return and a line feed.
 */
export function csvTextOf(rows: Iterable<PlacedRow>): string {
  const lines = [lineOf(HEADINGS)];
  for (const { row, places } of rows) {
    lines.push(lineOf(fieldsOf(row, places)));
  }
  return BYTE_ORDER_MARK + lines.map((line) => line + LINE_END).join('');
}

function lineOf(fields: readonly string[]): string {
  return fields
    .map((field) =>
      MUST_BE_QUOTED.test(field) ? `"${field.replaceAll('"', '""')}"` : field,
    )
    .join(',');
}

/** A figure with a full stop and no thousands separator, never the machine's locale. */
function fieldsOf(row: ExportRow, places: DecimalPlaces): string[] {
  return COLUMNS.map((column) => {
    const value = row[column.key];
    if (typeof value === 'number') {
      const rounding = placesOf(column, places);
      return rounding === null ? String(value) : figureText(value, rounding);
    }
    return value ?? '';
  });
}
