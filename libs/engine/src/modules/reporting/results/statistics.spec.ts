import {
  average,
  distributionOver,
  isNonEmpty,
  middleValue,
  mostCommonValue,
  scaleValues,
} from './statistics';

const ONE_TO_FIVE = { min: 1, max: 5, step: 1 };

describe('statistics that cannot say nought for nothing', () => {
  it('ratings of 3, 4, 4 and 5 give an average of 4.0, a middle value of 4.0, a most common value of 4 and one 3, two 4s and one 5', () => {
    const ratings = [3, 4, 4, 5] as const;

    expect(average(ratings)).toBe(4);
    expect(middleValue(ratings)).toBe(4);
    expect(mostCommonValue(ratings)).toBe(4);
    expect(distributionOver(ratings, ONE_TO_FIVE)).toEqual([
      { value: 1, count: 0 },
      { value: 2, count: 0 },
      { value: 3, count: 1 },
      { value: 4, count: 2 },
      { value: 5, count: 1 },
    ]);
  });

  it('an average is not rounded: 4, 4, 5 and 2 give 3.75', () => {
    expect(average([4, 4, 5, 2])).toBe(3.75);
    expect(average([4, 4, 5])).toBe(13 / 3);
  });

  it('the middle of an even number of ratings is the average of the two middle ones', () => {
    expect(middleValue([2, 5, 3, 4])).toBe(3.5);
    expect(middleValue([5, 1, 3])).toBe(3);
    expect(middleValue([4])).toBe(4);
  });

  it('the smallest value wins a tie for the most common value', () => {
    expect(mostCommonValue([3, 4, 5])).toBe(3);
    expect(mostCommonValue([5, 5, 2, 2, 4])).toBe(2);
    expect(mostCommonValue([5, 4, 5])).toBe(5);
  });

  it('a distribution has a count for every value of the scale, lowest first, nought included', () => {
    expect(scaleValues({ min: 0, max: 10, step: 5 })).toEqual([0, 5, 10]);
    expect(distributionOver([10, 0, 10], { min: 0, max: 10, step: 5 })).toEqual(
      [
        { value: 0, count: 1 },
        { value: 5, count: 0 },
        { value: 10, count: 2 },
      ],
    );
  });

  it('a scale whose step is not 1 or more has no values to list', () => {
    expect(() => scaleValues({ min: 1, max: 5, step: 0 })).toThrow(
      'step of 1 or more',
    );
  });

  it('an empty list does not type-check, so no figure can be 0 for nothing', () => {
    const none: readonly number[] = [];
    // Never called: the compiler is what is being tested.
    const refusedByTheCompiler = (): void => {
      // @ts-expect-error a list that may be empty is not accepted
      average(none);
      // @ts-expect-error a list that may be empty is not accepted
      middleValue(none);
      // @ts-expect-error a list that may be empty is not accepted
      mostCommonValue(none);
      // @ts-expect-error a list that may be empty is not accepted
      distributionOver(none, ONE_TO_FIVE);
    };

    expect(refusedByTheCompiler).toBeInstanceOf(Function);
    expect(isNonEmpty(none)).toBe(false);
    expect(isNonEmpty([1])).toBe(true);
  });
});
