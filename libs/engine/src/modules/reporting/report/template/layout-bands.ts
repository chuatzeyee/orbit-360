import type {
  BandSetDefinition,
  BandView,
  CombinedFigureView,
  DecimalPlaces,
  FigureRowView,
  GroupFigureView,
  ReportTemplateDefinition,
} from '@orbit360/contract';
import { unitsOf } from './layout-figures';

/**
 * Bands: a figure as shown, after
 * rounding, is in the band whose lower bound it reaches and the next band's
 * it does not; a figure exactly on a bound is in that band. Bands are
 * compared in whole numbers, so 3.95 shown 4.0 is in the band from 4.0.
 * Only main-scale figures are placed; a figure that does not
 * exist is a marker and in no band. The band is always told by its label;
 * the client adds the colour.
 */

/** A decimal written as a whole number of 10^-`places`: "3.95" at 3 places is 3950. */
function scaled(decimal: string, places: number): number {
  const [whole, fraction = ''] = decimal.split('.');
  if (fraction.length > places) {
    throw new RangeError(`${decimal} has more than ${places} places`);
  }
  return Number(whole + fraction.padEnd(places, '0'));
}

const placesIn = (decimal: string): number =>
  (decimal.split('.')[1] ?? '').length;

/** Whether a figure as shown reaches a lower bound. */
function reaches(shown: string, places: DecimalPlaces, bound: number): boolean {
  const boundText = String(bound);
  if (!/^\d+(\.\d+)?$/.test(boundText)) {
    throw new RangeError(`The band bound ${boundText} is not a plain decimal`);
  }
  const finest = Math.max(places, placesIn(boundText));
  const figure = unitsOf(shown, places) * 10 ** (finest - places);
  return figure >= scaled(boundText, finest);
}

/** The band of a figure as shown, or `null` where it is below every band. */
export function bandOf(
  shown: string,
  set: BandSetDefinition,
  places: DecimalPlaces,
): BandView | null {
  const index = set.bands.reduce(
    (found, band, at) => (reaches(shown, places, band.lowerBound) ? at : found),
    -1,
  );
  if (index === -1) {
    return null;
  }
  const band = set.bands[index];
  return {
    bandSetKey: set.key,
    position: index + 1,
    label: band.label,
    meaning: band.meaning,
  };
}

/** The band set a block's scheme reads every figure against: its default set (a set for each map waits for maps). */
export function bandSetOfScheme(
  definition: Pick<ReportTemplateDefinition, 'bandSets' | 'bandSchemes'>,
  schemeKey: string,
): BandSetDefinition {
  const scheme = definition.bandSchemes.find(({ key }) => key === schemeKey);
  const set = definition.bandSets.find(
    ({ key }) => key === scheme?.defaultBandSetKey,
  );
  if (!scheme || !set) {
    throw new RangeError(
      `The band scheme ${schemeKey} or its band set is not in the template`,
    );
  }
  return set;
}

/** How a block's rows are placed in bands. */
export interface RowBands {
  readonly set: BandSetDefinition;
  readonly places: DecimalPlaces;
}

function bandedOthers(
  others: CombinedFigureView,
  bands: RowBands,
): CombinedFigureView {
  return others.outcome === 'RELEASED'
    ? { ...others, band: bandOf(others.text, bands.set, bands.places) }
    : others;
}

function bandedGroup(group: GroupFigureView, bands: RowBands): GroupFigureView {
  return group.outcome === 'RELEASED'
    ? { ...group, band: bandOf(group.text, bands.set, bands.places) }
    : group;
}

/**
 * A row with every shown figure placed in its band, and its children's.
 * `onMainScale` says whether the row's figures are on the main scale; a row
 * that is not is returned as it is.
 */
export function bandedRow(
  row: FigureRowView,
  bands: RowBands,
  onMainScale: (row: FigureRowView) => boolean,
): FigureRowView {
  if (!onMainScale(row)) {
    return row;
  }
  return {
    ...row,
    others: bandedOthers(row.others, bands),
    groups: row.groups.map((group) => bandedGroup(group, bands)),
    children: row.children.map((child) => bandedRow(child, bands, onMainScale)),
  };
}
