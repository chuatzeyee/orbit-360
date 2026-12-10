import type {
  BandMeaning,
  ByBandSelection,
  ListedItemView,
  MapCountsView,
  ReportBlock,
  StrengthsAndAreasBlockView,
} from '@orbit360/contract';
import type { LayoutContext } from './layout-blocks';
import { bandOf } from './layout-bands';
import { noBandedFigure, rankedNotes } from './layout-block-words';
import {
  bandSetForMap,
  competenciesOf,
  placedRows,
  type PlacedRow,
} from './layout-membership';
import { rowsOfLevel } from './layout-more-blocks';

/**
 * Strengths and areas to develop chosen by band (): every item whose others' figure, as shown, is
 * in a band its set marks as a strength, and every one in a band marked as
 * an area to develop, all of them, under their maps and competencies in the
 * defined order. The figure tested is the one the report shows and colours,
 * so a list, a count and a colour never disagree. An item
 * with no shown others' figure is in neither list and in no count, never
 * read as nought. Nothing is assumed of a set read the other way:
 * a band is a strength only where its set marks it so.
 */

type StrengthsBlock = Extract<ReportBlock, { kind: 'STRENGTHS_AND_AREAS' }>;

interface Marked {
  readonly item: ListedItemView;
  readonly mapKey: string | null;
  readonly meaning: BandMeaning;
}

function marked(
  placed: PlacedRow,
  selection: ByBandSelection,
  context: LayoutContext,
): Marked[] {
  const { row, mapKey } = placed;
  if (row.others.outcome !== 'RELEASED') {
    return [];
  }
  const set = bandSetForMap(
    context.template.definition,
    selection.bandSchemeKey,
    mapKey,
  );
  const band = bandOf(row.others.text, set, context.places);
  if (band === null) {
    return [];
  }
  return [
    {
      item: {
        itemKind: row.itemKind,
        key: row.key,
        name: row.name,
        others: { ...row.others, band },
      },
      mapKey,
      meaning: band.meaning,
    },
  ];
}

function countsPerMap(
  items: readonly Marked[],
  selection: ByBandSelection,
  context: LayoutContext,
): MapCountsView[] | null {
  const { maps } = context.template.definition;
  if (!selection.countsPerMap || maps === null) {
    return null;
  }
  const count = (mapKey: string, meaning: BandMeaning): number =>
    items.filter((item) => item.mapKey === mapKey && item.meaning === meaning)
      .length;
  return maps.map(({ key, name }) => ({
    mapKey: key,
    name,
    strengths: count(key, 'STRENGTH'),
    areas: count(key, 'AREA_TO_DEVELOP'),
  }));
}

export function strengthsAndAreasByBand(
  block: StrengthsBlock,
  selection: ByBandSelection,
  context: LayoutContext,
): StrengthsAndAreasBlockView {
  const { definition } = context.template;
  const placed = placedRows(
    rowsOfLevel(block.level, context),
    block.level,
    competenciesOf(definition, context.rating),
    definition.maps,
  );
  const items = placed.flatMap((row) => marked(row, selection, context));
  const of = (meaning: BandMeaning): ListedItemView[] =>
    items.filter((item) => item.meaning === meaning).map(({ item }) => item);
  const strengths = of('STRENGTH');
  const areas = of('AREA_TO_DEVELOP');
  const anyShown = placed.some(({ row }) => row.others.outcome === 'RELEASED');
  return {
    kind: 'STRENGTHS_AND_AREAS',
    title: block.title,
    beside: block.beside,
    level: block.level,
    strengths,
    areas,
    countsPerMap: countsPerMap(items, selection, context),
    note: !anyShown
      ? rankedNotes(context.words).none
      : strengths.length + areas.length === 0
        ? noBandedFigure(context.words)
        : null,
  };
}
