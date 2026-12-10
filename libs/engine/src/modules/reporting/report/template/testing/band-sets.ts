import type {
  BandSchemeDefinition,
  BandSetDefinition,
} from '@orbit360/contract';

/** TEST SUPPORT ONLY. The bands on the scale of 1 to 5, and a scheme that reads every figure against them. */
export const EFFECTIVENESS: BandSetDefinition = {
  key: 'effectiveness',
  name: 'Effectiveness',
  direction: 'HIGHER_IS_FAVOURABLE',
  bands: [
    { label: 'Development need', lowerBound: 1, meaning: 'AREA_TO_DEVELOP' },
    { label: 'Effective', lowerBound: 3, meaning: 'NEITHER' },
    { label: 'Strength', lowerBound: 4, meaning: 'STRENGTH' },
  ],
};

export const EFFECTIVENESS_SCHEME: BandSchemeDefinition = {
  key: 'main',
  name: 'Effectiveness',
  defaultBandSetKey: 'effectiveness',
  byMap: [],
};
