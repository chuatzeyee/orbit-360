import { roundHalfUp, type BandSetDefinition } from '@orbit360/contract';
import { bandOf } from './layout-bands';
import { EFFECTIVENESS } from './testing/band-sets';

/** A shown figure placed in a band. */

describe('bandOf', () => {
  it('Aisha’s 3.8 is "Effective", told in words with its place in the set', () => {
    expect(bandOf('3.8', EFFECTIVENESS, 1)).toEqual({
      bandSetKey: 'effectiveness',
      position: 2,
      label: 'Effective',
      meaning: 'NEITHER',
    });
  });

  it('a figure exactly on a lower bound is in that band', () => {
    expect(bandOf('4.0', EFFECTIVENESS, 1)?.label).toBe('Strength');
    expect(bandOf('3.0', EFFECTIVENESS, 1)?.label).toBe('Effective');
    expect(bandOf('1.0', EFFECTIVENESS, 1)?.label).toBe('Development need');
    expect(bandOf('5.0', EFFECTIVENESS, 1)?.label).toBe('Strength');
  });

  it('79 ÷ 20 = 3.95 reads 4.0 at 1 place and is in the band from 4.0: the band is tested on the figure as shown', () => {
    const shown = roundHalfUp(79, 20, 1);
    expect(shown).toBe('4.0');
    expect(bandOf(shown, EFFECTIVENESS, 1)?.label).toBe('Strength');
    expect(bandOf(roundHalfUp(79, 20, 2), EFFECTIVENESS, 2)?.label).toBe(
      'Effective',
    );
  });

  it('13 ÷ 4 = 3.25 exactly reads 3.3, and the band test uses 3.3', () => {
    const shown = roundHalfUp(13, 4, 1);
    expect(shown).toBe('3.3');
    const finer: BandSetDefinition = {
      ...EFFECTIVENESS,
      bands: [
        EFFECTIVENESS.bands[0],
        { label: 'Effective', lowerBound: 3.3, meaning: 'NEITHER' },
        EFFECTIVENESS.bands[2],
      ],
    };
    expect(bandOf(shown, finer, 1)?.label).toBe('Effective');
  });

  it('a bound finer than the places shown is compared exactly: 3.95 against 3.9 and 4.0', () => {
    const fine: BandSetDefinition = {
      ...EFFECTIVENESS,
      bands: [
        EFFECTIVENESS.bands[0],
        { label: 'Effective', lowerBound: 3.95, meaning: 'NEITHER' },
      ],
    };
    expect(bandOf('3.9', fine, 1)?.label).toBe('Development need');
    expect(bandOf('4.0', fine, 1)?.label).toBe('Effective');
    expect(bandOf('4', fine, 0)?.label).toBe('Effective');
  });

  it('a set read the other way is placed the same way, lowest bound first; its meanings are its own', () => {
    const watchPoints: BandSetDefinition = {
      key: 'watch-points',
      name: 'Watch points',
      direction: 'LOWER_IS_FAVOURABLE',
      bands: [
        { label: 'Seldom seen', lowerBound: 1, meaning: 'NEITHER' },
        { label: 'Always seen', lowerBound: 5, meaning: 'AREA_TO_DEVELOP' },
      ],
    };
    expect(bandOf('8.3', watchPoints, 1)).toEqual({
      bandSetKey: 'watch-points',
      position: 2,
      label: 'Always seen',
      meaning: 'AREA_TO_DEVELOP',
    });
  });

  it('a figure below every band is in none, never placed by default', () => {
    expect(bandOf('0.5', EFFECTIVENESS, 1)).toBeNull();
  });
});
