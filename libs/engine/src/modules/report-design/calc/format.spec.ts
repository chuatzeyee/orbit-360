import { exactFraction } from '@orbit360/contract';
import {
  countShown,
  figureShown,
  markerOf,
  percentShown,
  placeOnScale,
  scaleWords,
  textOfUnits,
  unitsOfText,
} from './format';

const SCALE = {
  min: 1,
  max: 5,
  step: 1,
  minLabel: 'Never',
  maxLabel: 'Always',
};

describe('a result as it is shown', () => {
  it('rounds a figure once, half up, from its exact fraction', () => {
    const figure = {
      outcome: 'RELEASED',
      exact: exactFraction(51, 16),
      count: 16,
    } as const;
    expect(figureShown(figure, 1, SCALE)).toEqual({
      outcome: 'RELEASED',
      text: '3.2',
      at: 0.55,
      label: null,
      units: 32,
    });
    // 3.25 exactly rounds up, never to even.
    expect(
      figureShown({ ...figure, exact: exactFraction(13, 4) }, 1, SCALE).text,
    ).toBe('3.3');
    expect(figureShown(figure, 2, null)).toMatchObject({
      text: '3.19',
      at: null,
    });
  });

  it('places a figure on its scale from 0 to 1, from the figure as shown', () => {
    expect(placeOnScale('1.0', SCALE)).toBe(0);
    expect(placeOnScale('5.0', SCALE)).toBe(1);
    expect(placeOnScale('3.0', SCALE)).toBe(0.5);
    expect(placeOnScale('3.0', null)).toBeNull();
  });

  it('reads a figure as shown back as a whole number of its last place', () => {
    expect(unitsOfText('3.8')).toBe(38);
    expect(unitsOfText('46%')).toBe(46);
    expect(textOfUnits(13, 1)).toBe('1.3');
    expect(textOfUnits(4, 0)).toBe('4');
  });

  it('writes a count as it is and a share as a percentage rounded once', () => {
    expect(countShown(6)).toMatchObject({ text: '6', units: 6, at: null });
    expect(percentShown(11, 24, 0)).toMatchObject({ text: '46%' });
    expect(percentShown(1, 8, 0).text).toBe('13%');
    expect(percentShown(1, 3, 1).text).toBe('33.3%');
  });

  it('says the top of a scale in words', () => {
    expect(scaleWords({ ...SCALE, max: 10 })).toBe('out of 10');
  });
});

describe('the marker of a result that cannot be worked out', () => {
  it('is withheld where any input is withheld, with the minimum they share', () => {
    expect(
      markerOf([{ outcome: 'NO_ANSWER' }, { outcome: 'WITHHELD', minimum: 3 }]),
    ).toEqual({ outcome: 'WITHHELD', minimum: 3 });
    expect(
      markerOf([
        { outcome: 'WITHHELD', minimum: 3 },
        { outcome: 'WITHHELD', minimum: 5 },
      ]),
    ).toEqual({ outcome: 'WITHHELD', minimum: null });
  });

  it('is no answer where nothing is withheld', () => {
    expect(markerOf([{ outcome: 'NO_ANSWER' }])).toEqual({
      outcome: 'NO_ANSWER',
    });
    expect(markerOf([])).toEqual({ outcome: 'NO_ANSWER' });
  });

  it('never holds a number of responses', () => {
    const marker = markerOf([{ outcome: 'WITHHELD', minimum: 3 }]);
    expect(Object.keys(marker).sort()).toEqual(['minimum', 'outcome']);
  });
});
