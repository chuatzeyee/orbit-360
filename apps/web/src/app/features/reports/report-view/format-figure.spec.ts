import type { RatingScale } from '@orbit360/contract';
import {
  numberWord,
  scaleEnds,
  scaleWords,
} from './format-figure';

const scale = (extra: Partial<RatingScale> = {}): RatingScale => ({
  min: 1,
  max: 5,
  step: 1,
  minLabel: null,
  maxLabel: null,
  ...extra,
});

describe('scaleWords', () => {
  it('says "out of 5" for a scale that starts at 1 in whole steps', () => {
    expect(scaleWords(scale())).toBe('out of 5');
    expect(scaleWords(scale({ max: 10 }))).toBe('out of 10');
  });

  it('states both ends of any other scale', () => {
    expect(scaleWords(scale({ min: 0, max: 10 }))).toBe(
      'on a scale of 0 to 10',
    );
    expect(scaleWords(scale({ step: 0.5 }))).toBe('on a scale of 1 to 5');
  });
});

describe('scaleEnds', () => {
  it('states the lowest and the highest value with the labels the survey version gives them', () => {
    expect(scaleEnds(scale({ minLabel: 'Never', maxLabel: 'Always' }))).toBe(
      '1 is Never, 5 is Always.',
    );
  });

  it('states the two values alone where the version gives no label for either end', () => {
    expect(scaleEnds(scale({ max: 10 }))).toBe('The scale runs from 1 to 10.');
    expect(scaleEnds(scale({ minLabel: 'Never' }))).toBe(
      'The scale runs from 1 to 5.',
    );
  });
});

describe('numberWord', () => {
  it('writes a number from one to ten as a word', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(numberWord)).toEqual([
      'one',
      'two',
      'three',
      'four',
      'five',
      'six',
      'seven',
      'eight',
      'nine',
      'ten',
    ]);
  });

  it('writes any other number in figures', () => {
    expect(numberWord(11)).toBe('11');
    expect(numberWord(0)).toBe('0');
    expect(numberWord(124)).toBe('124');
  });
});
