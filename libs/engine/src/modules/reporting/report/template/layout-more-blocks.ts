import type {
  FigureRowView,
  ItemLevel,
  ListedItemView,
  ReportBlock,
  SelfAndOthersBlockView,
  SelfAndOthersItemView,
  StrengthsAndAreasBlockView,
  TextBlockView,
} from '@orbit360/contract';
import type { LayoutContext } from './layout-blocks';
import { noSelfRating, rankedNotes } from './layout-block-words';
import { competencyRow, questionRow, unitsOf } from './layout-figures';
import { gapOf } from './layout-gaps';
import { highestAndLowest } from './layout-ranked';
import { noGapSentence } from './layout-words';
import { strengthsAndAreasByBand } from './layout-by-band';

/**
 * The blocks beyond the standard: strengths and
 * areas to develop by highest and lowest, self and others, and the
 * template's own text. Each works on the rows of its level, which hold only
 * released figures as shown and markers; an item enters a list only with a
 * shown others' figure on the main scale, so no list, count or
 * sentence can depend on a withheld cell. None is left out
 * when empty: each says so in one sentence.
 */

type BlockOf<K extends ReportBlock['kind']> = Extract<ReportBlock, { kind: K }>;

/** The rows of a level: competencies with a main-scale question, or main-scale rating questions, in their defined order. */
export function rowsOfLevel(
  level: ItemLevel,
  context: LayoutContext,
): readonly FigureRowView[] {
  if (level === 'QUESTION') {
    return context.rating
      .filter((question) => question.isOnMainScale)
      .map((question) => questionRow(question, context.rows));
  }
  return (context.sources.combined?.categories ?? [])
    .filter((figures) => figures.questionCount > 0)
    .map((figures) => competencyRow(figures, context.rating, context.rows));
}

const listed = (row: FigureRowView): ListedItemView[] =>
  row.others.outcome === 'RELEASED'
    ? [
        {
          itemKind: row.itemKind,
          key: row.key,
          name: row.name,
          others: row.others,
        },
      ]
    : [];

export function strengthsAndAreasOf(
  block: BlockOf<'STRENGTHS_AND_AREAS'>,
  context: LayoutContext,
): StrengthsAndAreasBlockView {
  const { selection } = block;
  if (selection.kind === 'BY_BAND') {
    return strengthsAndAreasByBand(block, selection, context);
  }
  const lists = highestAndLowest(
    rowsOfLevel(block.level, context).flatMap(listed),
    selection,
    context.places,
    rankedNotes(context.words),
  );
  return {
    kind: 'STRENGTHS_AND_AREAS',
    title: block.title,
    beside: block.beside,
    level: block.level,
    strengths: lists.strengths,
    areas: lists.areas,
    countsPerMap: null,
    note: lists.note,
  };
}

const selfOf = (row: FigureRowView) =>
  row.groups.find(({ raterGroupType }) => raterGroupType === 'SELF');

function gapItem(
  row: FigureRowView,
  context: LayoutContext,
): SelfAndOthersItemView[] {
  const self = selfOf(row);
  if (self?.outcome !== 'RELEASED' || row.others.outcome !== 'RELEASED') {
    return [];
  }
  const { gap: settings } = context.template.definition;
  const gap = gapOf(
    self.text,
    row.others.text,
    context.places,
    settings,
    context.words,
  );
  return gap === null
    ? []
    : [
        {
          itemKind: row.itemKind,
          key: row.key,
          name: row.name,
          self,
          others: row.others,
          gap,
        },
      ];
}

export function selfAndOthersOf(
  block: BlockOf<'SELF_AND_OTHERS'>,
  context: LayoutContext,
): SelfAndOthersBlockView {
  const rows = rowsOfLevel(block.level, context);
  const items = rows.flatMap((row) => gapItem(row, context));
  const selfRated = rows.some((row) => selfOf(row)?.outcome === 'RELEASED');
  const { threshold } = context.template.definition.gap;
  return {
    kind: 'SELF_AND_OTHERS',
    title: block.title,
    beside: block.beside,
    level: block.level,
    items,
    note:
      items.length > 0
        ? null
        : selfRated
          ? noGapSentence(threshold, context.places, context.words)
          : noSelfRating(context.words),
  };
}

/** The template's plain text, exactly as written: characters, never markup. */
export function textOf(block: BlockOf<'TEXT'>): TextBlockView {
  return {
    kind: 'TEXT',
    title: block.title,
    beside: block.beside,
    text: block.text,
  };
}

/** Competencies from the highest shown others' figure to the lowest, ties and absent figures in the defined order. */
export function byOthersFigure(
  rows: readonly FigureRowView[],
  context: LayoutContext,
): FigureRowView[] {
  const unitsOfRow = (row: FigureRowView): number =>
    row.others.outcome === 'RELEASED'
      ? unitsOf(row.others.text, context.places)
      : -1;
  return [...rows].sort((a, b) => unitsOfRow(b) - unitsOfRow(a));
}
