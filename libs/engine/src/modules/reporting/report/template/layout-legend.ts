import type {
  BandLegendBlockView,
  BandLegendEntryView,
  BandSetDefinition,
  BandSetLegendView,
  DecimalPlaces,
  ReportBlock,
  ReportTemplateDefinition,
} from '@orbit360/contract';
import { textOfUnits } from './layout-figures';

/**
 * The legend of a band scheme:
 * each band set the scheme reads figures against, the default set first and
 * then each map's in order, every one once, with each band's label, meaning
 * and bounds as figures are shown ("7 to 7.9"); for a set read the other way,
 * the sentence that a higher figure is the less favourable. Drawn from the
 * template, never from a picture; the colour is the client's, by meaning.
 */

type Definition = Pick<ReportTemplateDefinition, 'bandSets' | 'bandSchemes'>;

/** The ends of the main scale; `null` where the report has no main scale. */
export interface ScaleEnds {
  readonly min: number;
  readonly max: number;
}

/** A plain decimal as whole units of 10^-`places`, rounded up: the first figure shown at those places that reaches it. */
function unitsReaching(bound: number, places: DecimalPlaces): number {
  const text = String(bound);
  if (!/^\d+(\.\d+)?$/.test(text)) {
    throw new RangeError(`The band bound ${text} is not a plain decimal`);
  }
  const [whole, fraction = ''] = text.split('.');
  const kept = Number(whole + fraction.slice(0, places).padEnd(places, '0'));
  return /[1-9]/.test(fraction.slice(places)) ? kept + 1 : kept;
}

/** The lowest figure as shown in a band: its bound as written, where figures can show it; else the first figure shown that reaches it. */
function lowerText(bound: number, places: DecimalPlaces): string {
  const written = (String(bound).split('.')[1] ?? '').length;
  return written <= places
    ? String(bound)
    : textOfUnits(unitsReaching(bound, places), places);
}

function boundsOf(
  set: BandSetDefinition,
  index: number,
  places: DecimalPlaces,
  scale: ScaleEnds | null,
): string {
  const band = set.bands[index];
  const lower = lowerText(band.lowerBound, places);
  const next = set.bands[index + 1];
  if (next === undefined) {
    return scale === null ? `${lower} and over` : `${lower} to ${scale.max}`;
  }
  const lastUnits = unitsReaching(next.lowerBound, places) - 1;
  const firstUnits = unitsReaching(band.lowerBound, places);
  return lastUnits <= firstUnits
    ? lower
    : `${lower} to ${textOfUnits(lastUnits, places)}`;
}

function setLegend(
  set: BandSetDefinition,
  places: DecimalPlaces,
  scale: ScaleEnds | null,
): BandSetLegendView {
  return {
    key: set.key,
    name: set.name,
    direction: set.direction,
    directionSentence:
      set.direction === 'LOWER_IS_FAVOURABLE'
        ? `For ${set.name}, a higher figure is the less favourable.`
        : null,
    bands: set.bands.map(
      (band, index): BandLegendEntryView => ({
        position: index + 1,
        label: band.label,
        bounds: boundsOf(set, index, places, scale),
        meaning: band.meaning,
      }),
    ),
  };
}

/** The band sets of a scheme, the default first, each once; a scheme or set the template lacks is a fault. */
export function bandSetsOfScheme(
  definition: Definition,
  schemeKey: string,
): readonly BandSetDefinition[] {
  const scheme = definition.bandSchemes.find(({ key }) => key === schemeKey);
  if (!scheme) {
    throw new RangeError(`The band scheme ${schemeKey} is not in the template`);
  }
  const keys = [
    scheme.defaultBandSetKey,
    ...scheme.byMap.map(({ bandSetKey }) => bandSetKey),
  ].filter((key, at, all) => all.indexOf(key) === at);
  return keys.map((key) => {
    const set = definition.bandSets.find((candidate) => candidate.key === key);
    if (!set) {
      throw new RangeError(`The band set ${key} is not in the template`);
    }
    return set;
  });
}

export function bandLegendOf(
  block: Extract<ReportBlock, { kind: 'BAND_LEGEND' }>,
  definition: Definition,
  places: DecimalPlaces,
  scale: ScaleEnds | null,
): BandLegendBlockView {
  return {
    kind: 'BAND_LEGEND',
    title: block.title,
    beside: block.beside,
    bandSets: bandSetsOfScheme(definition, block.bandSchemeKey).map((set) =>
      setLegend(set, places, scale),
    ),
  };
}
