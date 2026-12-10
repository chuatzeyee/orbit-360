import {
  BANDED_DEFINITION,
  STANDARD_DEFINITION,
} from '../testing/templates.testing';
import {
  addBand,
  addBandSet,
  addScheme,
  removeBand,
  removeBandSet,
  setBand,
  setMapSet,
} from './band-edits';

describe('editing band sets and schemes', () => {
  it('adds a set of three bands from the scale’s lowest value, read with higher as favourable', () => {
    const added = addBandSet(STANDARD_DEFINITION, 1);

    expect(added.bandSets).toEqual([
      {
        key: 'bands-1',
        name: '',
        direction: 'HIGHER_IS_FAVOURABLE',
        bands: [
          { label: '', lowerBound: 1, meaning: 'AREA_TO_DEVELOP' },
          { label: '', lowerBound: 3, meaning: 'NEITHER' },
          { label: '', lowerBound: 4, meaning: 'STRENGTH' },
        ],
      },
    ]);
    expect(STANDARD_DEFINITION.bandSets).toEqual([]);
  });

  it('keeps 2 to 5 bands in a set', () => {
    const two = removeBand(BANDED_DEFINITION, 0, 0);
    expect(two.bandSets[0].bands).toHaveLength(2);
    expect(removeBand(two, 0, 0)).toEqual(two);

    const five = addBand(addBand(BANDED_DEFINITION, 0), 0);
    expect(five.bandSets[0].bands).toHaveLength(5);
    expect(addBand(five, 0)).toEqual(five);
  });

  it('changes one band and nothing else', () => {
    const changed = setBand(BANDED_DEFINITION, 0, 1, {
      label: 'Good',
      lowerBound: 3.5,
    });

    expect(changed.bandSets[0].bands[1]).toEqual({
      label: 'Good',
      lowerBound: 3.5,
      meaning: 'NEITHER',
    });
    expect(changed.bandSets[0].bands[0]).toEqual(
      BANDED_DEFINITION.bandSets[0].bands[0],
    );
  });

  it('adds a scheme on the first set, and gives a map its own set', () => {
    const schemed = addScheme(BANDED_DEFINITION);
    expect(schemed.bandSchemes[1]).toEqual({
      key: 'scheme-2',
      name: '',
      defaultBandSetKey: 'set-1',
      byMap: [],
    });
    const mapped = setMapSet(schemed, 1, 'map-1', 'set-1');
    expect(mapped.bandSchemes[1].byMap).toEqual([
      { mapKey: 'map-1', bandSetKey: 'set-1' },
    ]);
    expect(setMapSet(mapped, 1, 'map-1', '').bandSchemes[1].byMap).toEqual([]);
  });

  it('adds no scheme while there is no band set', () => {
    expect(addScheme(STANDARD_DEFINITION)).toBe(STANDARD_DEFINITION);
  });

  it('takes a removed set out of every map of every scheme', () => {
    const mapped = setMapSet(BANDED_DEFINITION, 0, 'map-1', 'set-1');

    expect(removeBandSet(mapped, 0).bandSchemes[0].byMap).toEqual([]);
    expect(removeBandSet(mapped, 0).bandSets).toEqual([]);
  });
});
