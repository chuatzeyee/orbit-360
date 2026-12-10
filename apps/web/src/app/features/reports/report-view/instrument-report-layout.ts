// The Instrument composition of a report lays a few kinds of block in fixed places (the
// figures row, the note, the dot plot with "Who responded" and the highlights beside it,
// then "By category" beside the spread) and the rest in the layout's order. Every block
// the server sends is drawn once; none is added.
import type {
  ReportBlockKind,
  ReportBlockView,
  ReportLayout,
} from '@orbit360/contract';

/** One block of the layout and its place in `layout.blocks`, which the tabs lead to. */
export interface Placed<Block extends ReportBlockView = ReportBlockView> {
  readonly block: Block;
  readonly index: number;
}

type Singled<K extends ReportBlockKind> = Placed<
  Extract<ReportBlockView, { kind: K }>
> | null;

/** The blocks with a place of their own, and the rest in order. */
export interface InstrumentPlaces {
  readonly summary: Singled<'SUMMARY'>;
  readonly notice: Singled<'WITHHELD_NOTICE'>;
  readonly byGroup: Singled<'BY_RATER_GROUP'>;
  readonly who: Singled<'WHO_RESPONDED'>;
  readonly highlights: Singled<'HIGHLIGHTS'>;
  readonly byCategory: Singled<'BY_COMPETENCY'>;
  readonly spread: Singled<'SPREAD'>;
  readonly rest: readonly Placed[];
}

function first<K extends ReportBlockKind>(
  placed: readonly Placed[],
  kind: K,
): Singled<K> {
  const found = placed.find(
    (entry): entry is Placed<Extract<ReportBlockView, { kind: K }>> =>
      entry.block.kind === kind,
  );
  return found ?? null;
}

/**
 * Where each block goes. The first block of each singled-out kind takes its fixed place;
 * `BY_RATER_GROUP` only where the composition draws it as the dot plot (the standard
 * template with combined figures), otherwise it stays in the run of the rest.
 */
export function placeBlocks(
  layout: ReportLayout,
  dotPlot: boolean,
): InstrumentPlaces {
  const placed = layout.blocks
    .map((block, index): Placed => ({ block, index }))
    .filter(({ block }) => block.kind !== 'HEAD');
  const singled = {
    summary: first(placed, 'SUMMARY'),
    notice: first(placed, 'WITHHELD_NOTICE'),
    byGroup: dotPlot ? first(placed, 'BY_RATER_GROUP') : null,
    who: first(placed, 'WHO_RESPONDED'),
    highlights: first(placed, 'HIGHLIGHTS'),
    byCategory: first(placed, 'BY_COMPETENCY'),
    spread: first(placed, 'SPREAD'),
  };
  const taken = new Set(
    Object.values(singled).flatMap((entry) => (entry ? [entry.index] : [])),
  );
  return { ...singled, rest: placed.filter(({ index }) => !taken.has(index)) };
}

/** The parts by the index of their first block, for the heading that opens each. */
export function partsByIndex(
  layout: ReportLayout,
): ReadonlyMap<number, string> {
  return new Map(
    layout.parts.map(({ name, firstBlockIndex }) => [firstBlockIndex, name]),
  );
}

/** A part one of the singled-out blocks opens: its heading goes before the row that draws the block. */
export interface PartOpened {
  readonly index: number;
  readonly name: string;
}

/** The parts the given blocks open, in the layout's order, each heading drawn once. */
export function partsOpened(
  parts: ReadonlyMap<number, string>,
  entries: readonly (Placed | null)[],
): readonly PartOpened[] {
  return entries
    .flatMap((entry) => {
      const name = entry ? parts.get(entry.index) : undefined;
      return entry && name ? [{ index: entry.index, name }] : [];
    })
    .sort((a, b) => a.index - b.index);
}
