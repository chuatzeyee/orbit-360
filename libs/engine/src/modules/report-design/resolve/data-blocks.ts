import type {
  BandView,
  BigNumberDesignBlock,
  BigNumberView,
  Calculation,
  DataRowView,
  DataScaleView,
  DesignCellView,
  FigureDesignBlock,
  FigureView,
  RatingScale,
  TableDesignBlock,
  TableView,
} from '@orbit360/contract';
import { bandOf } from '../../reporting/report/template/layout-bands';
import { isShown, scaleWords, type Worked } from '../calc/format';
import type { ReleasedOption, ReleasedReport } from '../calc/released-types';
import { runQuery, type QueryResult, type WorkedRow } from '../calc/run-query';
import { carryKey, type BlockContext, type ViewBase } from './context';

/**
 * A table, a figure and a big number as views: the query worked out, each
 * cell as text or as a marker. A band stands beside a figure only where the
 * figure is shown; a marker never has one.
 */

/** The calculations whose result is a figure on the scale, and so can fall in a band. */
const BANDED: readonly Calculation[] = ['MEAN', 'MEAN_OF_OTHERS', 'SELF'];

function bandFor(
  text: string,
  schemeKey: string | null,
  released: ReleasedReport,
): BandView | null {
  if (schemeKey === null) return null;
  const scheme = released.bands.bandSchemes.find(
    ({ key }) => key === schemeKey,
  );
  const set = released.bands.bandSets.find(
    ({ key }) => key === scheme?.defaultBandSetKey,
  );
  return set === undefined ? null : bandOf(text, set, released.places);
}

/** A worked result as the cell a renderer draws. Only a shown result has text. */
export function cellViewOf(
  worked: Worked,
  band: BandView | null = null,
): DesignCellView {
  if (isShown(worked)) {
    return {
      outcome: 'RELEASED',
      text: worked.text,
      at: worked.at,
      label: worked.label,
      band,
    };
  }
  return worked.outcome === 'WITHHELD'
    ? { outcome: 'WITHHELD', minimum: worked.minimum }
    : { outcome: 'NO_ANSWER' };
}

const scaleViewOf = (scale: RatingScale | null): DataScaleView | null =>
  scale === null
    ? null
    : {
        min: scale.min,
        max: scale.max,
        minLabel: scale.minLabel ?? null,
        maxLabel: scale.maxLabel ?? null,
        words: scaleWords(scale),
      };

function choicesOf(
  options: readonly ReleasedOption[] | null,
  released: ReleasedReport,
): DataRowView['choices'] {
  return (
    options?.map(({ label, tallies }) => ({
      label,
      tallies: tallies.map(({ raterGroupType, count }) => ({
        raterGroupType,
        label: released.words.name[raterGroupType],
        cell:
          count.outcome === 'RELEASED'
            ? {
                outcome: 'RELEASED' as const,
                text: String(count.count),
                at: null,
                label: null,
                band: null,
              }
            : cellViewOf(count),
      })),
    })) ?? null
  );
}

interface DataBlock {
  readonly query: TableDesignBlock['query'];
  readonly bandSchemeKey: string | null;
  readonly carry: TableDesignBlock['carry'];
}

function rowViewOf(
  row: WorkedRow,
  block: DataBlock,
  banded: (column: number) => boolean,
  context: BlockContext,
): DataRowView {
  const { released } = context;
  return {
    key: row.key,
    name: row.name,
    detail: row.detail,
    cells: row.cells.map((worked, column) =>
      cellViewOf(
        worked,
        isShown(worked) && banded(column)
          ? bandFor(worked.text, block.bandSchemeKey, released)
          : null,
      ),
    ),
    choices: choicesOf(row.choices, released),
    sentence: row.sentence,
    carry: carryKey(block.carry, row.sectionKey),
    page:
      row.sectionKey === null
        ? null
        : (context.sectionPages.get(row.sectionKey) ?? null),
  };
}

function dataOf(
  block: DataBlock,
  extraColumns: readonly Calculation[],
  context: BlockContext,
): Pick<TableView, 'columns' | 'rows' | 'scale' | 'caption' | 'note'> {
  const result: QueryResult = runQuery(
    block.query,
    extraColumns,
    context.released,
    context.subject,
  );
  const first = result.columns.length - extraColumns.length;
  const banded = (column: number): boolean =>
    BANDED.includes(
      column < first ? block.query.calculation : extraColumns[column - first],
    );
  return {
    columns: result.columns,
    rows: result.rows.map((row) => rowViewOf(row, block, banded, context)),
    scale: scaleViewOf(result.scale),
    caption: result.caption,
    note: result.note,
  };
}

export function tableViewOf(
  block: TableDesignBlock,
  base: ViewBase,
  context: BlockContext,
): TableView {
  return {
    ...base,
    kind: 'TABLE',
    style: block.style,
    headers: block.headers,
    ...dataOf(block, block.extraColumns, context),
  };
}

export function figureViewOf(
  block: FigureDesignBlock,
  base: ViewBase,
  context: BlockContext,
): FigureView {
  return {
    ...base,
    kind: 'FIGURE',
    type: block.type,
    ...dataOf(block, [], context),
  };
}

/**
 * A big number: the one cell its query gives. Where the query has no row
 * (the questionnaire has no rating question), it is no answer. The
 * sentences are the report's own, for the overall figure only: whom it
 * covers and what is not included.
 */
export function bigNumberViewOf(
  block: BigNumberDesignBlock,
  base: ViewBase,
  context: BlockContext,
): BigNumberView {
  const { released } = context;
  const result = runQuery(block.query, [], released, context.subject);
  const worked: Worked = result.rows[0]?.cells[0] ?? { outcome: 'NO_ANSWER' };
  const overall = block.query.rows.source === 'OVERALL';
  const self = released.overall?.members.find(
    ({ raterGroupType }) => raterGroupType === 'SELF',
  );
  const selfText =
    self?.figure.outcome === 'RELEASED'
      ? (runQuery(
          {
            ...block.query,
            calculation: 'SELF',
            series: { kind: 'NONE' },
            format: { decimals: null, as: 'NUMBER' },
          },
          [],
          released,
          null,
        ).rows[0]?.cells[0] ?? null)
      : null;
  return {
    ...base,
    kind: 'BIG_NUMBER',
    label: block.label,
    cell: cellViewOf(worked),
    countUp: block.countUp,
    scaleWords:
      isShown(worked) && worked.at !== null && result.scale !== null
        ? scaleWords(result.scale)
        : null,
    sentences:
      block.basisSentences && overall
        ? released.overallSentences(
            selfText !== null && isShown(selfText) ? selfText.text : null,
          )
        : [],
  };
}
