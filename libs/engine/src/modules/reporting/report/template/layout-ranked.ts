import type { DecimalPlaces, ListedItemView } from '@orbit360/contract';
import { unitsOf } from './layout-figures';
import { rankedNotes, type RankedNotes } from './layout-block-words';

/**
 * Strengths and areas to develop by highest and lowest (): within one ratee's report only, on the others' figures as
 * shown, compared as whole numbers of the last place so that no binary
 * fraction decides an order. Only items with a shown others' figure are
 * given, so nothing here can depend on a withheld cell.
 */

export interface RankedCounts {
  /** N_s, 1 to 10. */
  readonly strengths: number;
  /** N_a, 1 to 10. */
  readonly areas: number;
}

export interface RankedLists {
  readonly strengths: readonly ListedItemView[];
  readonly areas: readonly ListedItemView[];
  readonly note: string | null;
}

interface Measured {
  readonly item: ListedItemView;
  readonly units: number;
}

/** The areas, from the end of the list, last first, none equal to the lowest strength. */
function areasOf(
  ordered: readonly Measured[],
  strengths: readonly Measured[],
  wanted: number,
): readonly Measured[] {
  const lowestStrength = strengths[strengths.length - 1]?.units;
  const fromEnd = [...ordered].reverse().slice(0, wanted);
  const stop = fromEnd.findIndex(({ units }) => units === lowestStrength);
  return stop === -1 ? fromEnd : fromEnd.slice(0, stop);
}

function noteOf(
  counts: RankedCounts,
  strengths: number,
  areas: number,
  notes: RankedNotes,
): string | null {
  if (strengths > 0 && areas === 0) {
    return notes.noAreas;
  }
  return strengths < counts.strengths || areas < counts.areas
    ? notes.short
    : null;
}

export function highestAndLowest(
  items: readonly ListedItemView[],
  counts: RankedCounts,
  places: DecimalPlaces,
  notes: RankedNotes = rankedNotes(),
): RankedLists {
  if (items.length === 0) {
    return { strengths: [], areas: [], note: notes.none };
  }
  const measured = items.map(
    (item): Measured => ({ item, units: unitsOf(item.others.text, places) }),
  );
  // Highest first, keeping the defined order among equal figures (a stable sort).
  const ordered = [...measured].sort((a, b) => b.units - a.units);
  const k = ordered.length;
  if (k > 1 && ordered[0].units === ordered[k - 1].units) {
    return { strengths: [], areas: [], note: notes.noDifference };
  }
  const strengths = ordered.slice(
    0,
    Math.min(counts.strengths, Math.ceil(k / 2)),
  );
  const areas = areasOf(
    ordered,
    strengths,
    Math.min(counts.areas, k - strengths.length),
  );
  return {
    strengths: strengths.map(({ item }) => item),
    areas: areas.map(({ item }) => item),
    note: noteOf(counts, strengths.length, areas.length, notes),
  };
}
