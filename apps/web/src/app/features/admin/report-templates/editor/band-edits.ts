import {
  RBL_LIMITS as L,
  type BandDefinition,
  type BandDirection,
  type BandSchemeDefinition,
  type BandSetDefinition,
  type ReportTemplateDefinition,
} from '@orbit360/contract';
import { freshKey } from './choices';

/**
 * The edits of a template's band sets and schemes. Each returns a new definition. A new set has three bands from the
 * main scale's lowest value; a set keeps 2 to 5 bands, and the template up to 8 sets
 * and 3 schemes. Whether the bands cover the scale is checked on the server.
 */

type D = ReportTemplateDefinition;

const withSets = (d: D, bandSets: readonly BandSetDefinition[]): D => ({
  ...d,
  bandSets,
});
const withSchemes = (
  d: D,
  bandSchemes: readonly BandSchemeDefinition[],
): D => ({ ...d, bandSchemes });
const mapSet = (
  d: D,
  i: number,
  change: (s: BandSetDefinition) => BandSetDefinition,
): D =>
  withSets(
    d,
    d.bandSets.map((s, k) => (k === i ? change(s) : s)),
  );
const mapScheme = (
  d: D,
  i: number,
  change: (s: BandSchemeDefinition) => BandSchemeDefinition,
): D =>
  withSchemes(
    d,
    d.bandSchemes.map((s, k) => (k === i ? change(s) : s)),
  );

export function addBandSet(d: D, scaleMin: number): D {
  if (d.bandSets.length >= L.bandSets) return d;
  const key = freshKey(
    'bands',
    d.bandSets.map((s) => s.key),
  );
  const bands: readonly BandDefinition[] = [
    { label: '', lowerBound: scaleMin, meaning: 'AREA_TO_DEVELOP' },
    { label: '', lowerBound: scaleMin + 2, meaning: 'NEITHER' },
    { label: '', lowerBound: scaleMin + 3, meaning: 'STRENGTH' },
  ];
  return withSets(d, [
    ...d.bandSets,
    { key, name: '', direction: 'HIGHER_IS_FAVOURABLE', bands },
  ]);
}

/** Removes a set, and every place a scheme reads it for a map. */
export function removeBandSet(d: D, i: number): D {
  const gone = d.bandSets[i];
  if (!gone) return d;
  const schemes = d.bandSchemes.map((s) => ({
    ...s,
    byMap: s.byMap.filter((b) => b.bandSetKey !== gone.key),
  }));
  return withSchemes(
    withSets(
      d,
      d.bandSets.filter((_, k) => k !== i),
    ),
    schemes,
  );
}

export const renameBandSet = (d: D, i: number, name: string): D =>
  mapSet(d, i, (s) => ({ ...s, name }));

export const setDirection = (d: D, i: number, direction: BandDirection): D =>
  mapSet(d, i, (s) => ({ ...s, direction }));

export function setBand(
  d: D,
  i: number,
  j: number,
  change: Partial<BandDefinition>,
): D {
  return mapSet(d, i, (s) => ({
    ...s,
    bands: s.bands.map((b, k) => (k === j ? { ...b, ...change } : b)),
  }));
}

export function addBand(d: D, i: number): D {
  return mapSet(d, i, (s) => {
    if (s.bands.length >= L.bandsMax) return s;
    const top = s.bands.at(-1)?.lowerBound ?? 1;
    return {
      ...s,
      bands: [
        ...s.bands,
        { label: '', lowerBound: top + 1, meaning: 'NEITHER' },
      ],
    };
  });
}

export function removeBand(d: D, i: number, j: number): D {
  return mapSet(d, i, (s) =>
    s.bands.length <= L.bandsMin
      ? s
      : { ...s, bands: s.bands.filter((_, k) => k !== j) },
  );
}

/** A new scheme reads every figure against the first set until a map is given its own. */
export function addScheme(d: D): D {
  const first = d.bandSets[0];
  if (!first || d.bandSchemes.length >= L.bandSchemes) return d;
  const key = freshKey(
    'scheme',
    d.bandSchemes.map((s) => s.key),
  );
  return withSchemes(d, [
    ...d.bandSchemes,
    { key, name: '', defaultBandSetKey: first.key, byMap: [] },
  ]);
}

export const removeScheme = (d: D, i: number): D =>
  withSchemes(
    d,
    d.bandSchemes.filter((_, k) => k !== i),
  );

export const renameScheme = (d: D, i: number, name: string): D =>
  mapScheme(d, i, (s) => ({ ...s, name }));

export const setDefaultSet = (d: D, i: number, key: string): D =>
  mapScheme(d, i, (s) => ({ ...s, defaultBandSetKey: key }));

/** The set a map is read against under a scheme; an empty key gives it the scheme's default. */
export function setMapSet(d: D, i: number, mapKey: string, setKey: string): D {
  return mapScheme(d, i, (s) => {
    const others = s.byMap.filter((b) => b.mapKey !== mapKey);
    return {
      ...s,
      byMap:
        setKey === '' ? others : [...others, { mapKey, bandSetKey: setKey }],
    };
  });
}
