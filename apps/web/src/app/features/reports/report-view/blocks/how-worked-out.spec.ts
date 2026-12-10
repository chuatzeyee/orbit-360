import type {
  BasisGroup,
  GroupLabels,
  OtherGroupType,
  OthersAverage,
  QuestionId,
} from '@orbit360/contract';
import { workedOut } from './how-worked-out';

const group = (
  raterGroupType: OtherGroupType,
  sum: number,
  ratingCount: number,
  shown: string,
  weight = 1,
): BasisGroup => ({ raterGroupType, sum, ratingCount, weight, shown });

/** An others' average with the basis given; the unrounded number is never read. */
function others(
  basis: Partial<OthersAverage['basis']> &
    Pick<OthersAverage['basis'], 'exact' | 'shown'>,
  rest: Partial<OthersAverage> = {},
): OthersAverage {
  return {
    average: 0,
    ratingCount: 0,
    coverage: [],
    groupsNotIncluded: [],
    excludedByTemplate: [],
    ...rest,
    basis: {
      method: 'POOLED',
      withinQuestions: 'POOLED',
      groups: [],
      questions: [],
      ...basis,
    },
  };
}

const AT_ONE = {
  labels: null,
  places: 1 as const,
  questionName: (id: string) => id,
};
const fraction = (numerator: string, denominator: string) => ({
  numerator,
  denominator,
});

describe('workedOut', () => {
  it('gives the arithmetic in words as the scenario writes it', () => {
    const shown = workedOut(
      others({
        groups: [
          group('PEER', 6, 2, '3.0'),
          group('DIRECT_REPORT', 4, 1, '4.0'),
        ],
        exact: fraction('10', '3'),
        shown: '3.3',
      }),
      AT_ONE,
    );
    expect(shown.arithmetic).toBe('(2 × 3.0 + 1 × 4.0) ÷ 3 = 3.3');
    expect(shown.groups).toEqual([
      { name: 'Peers', ratings: 2, addedUp: '6', figure: '3.0', weight: 1 },
      {
        name: 'Direct reports',
        ratings: 1,
        addedUp: '4',
        figure: '4.0',
        weight: 1,
      },
    ]);
    expect(shown.method[0]).toBe(
      'Every rating from others counts once: the ratings are added up and divided by how many there are.',
    );
    expect(shown.rounding).toBe(
      'The exact average is 10 ÷ 3, shown rounded to 1 decimal place.',
    );
  });

  it('adds up the ratings themselves where a group average as shown is not exact', () => {
    const shown = workedOut(
      others({
        groups: [
          group('PEER', 13, 4, '3.3'),
          group('DIRECT_REPORT', 4, 1, '4.0'),
        ],
        exact: fraction('17', '5'),
        shown: '3.4',
      }),
      AT_ONE,
    );
    expect(shown.arithmetic).toBe('(13 + 4) ÷ 5 = 3.4');
    expect(shown.rounding).toBeNull();
  });

  it('under equal weight by group divides the groups’ averages by the number of groups', () => {
    const exact = workedOut(
      others({
        method: 'GROUP_EQUAL',
        groups: [group('MANAGER', 3, 1, '3.0'), group('PEER', 16, 4, '4.0')],
        exact: fraction('7', '2'),
        shown: '3.5',
      }),
      AT_ONE,
    );
    expect(exact.arithmetic).toBe('(3.0 + 4.0) ÷ 2 = 3.5');
    expect(exact.method[0]).toBe(
      'Each group’s average counts the same, whatever its number of ratings.',
    );

    const inexact = workedOut(
      others({
        method: 'GROUP_EQUAL',
        groups: [group('MANAGER', 3, 1, '3.0'), group('PEER', 13, 4, '3.3')],
        exact: fraction('25', '8'),
        shown: '3.1',
      }),
      AT_ONE,
    );
    expect(inexact.arithmetic).toBe('(3.0 + 13 ÷ 4) ÷ 2 = 3.1');
  });

  it('under weights by group multiplies each group’s average by its weight', () => {
    const shown = workedOut(
      others({
        method: 'GROUP_WEIGHTED',
        groups: [
          group('MANAGER', 3, 1, '3.0', 2),
          group('PEER', 16, 4, '4.0', 1),
        ],
        exact: fraction('10', '3'),
        shown: '3.3',
      }),
      AT_ONE,
    );
    expect(shown.arithmetic).toBe('(2 × 3.0 + 1 × 4.0) ÷ 3 = 3.3');
    expect(shown.showWeights).toBe(true);
  });

  it('under the mean of question averages lists each question and averages their figures', () => {
    const shown = workedOut(
      others({
        withinQuestions: 'QUESTION_MEAN',
        groups: [group('PEER', 41, 12, '3.4')],
        questions: [
          {
            questionId: 'q1' as QuestionId,
            weight: 1,
            groups: [],
            exact: fraction('7', '2'),
            shown: '3.5',
          },
          {
            questionId: 'q2' as QuestionId,
            weight: 1,
            groups: [],
            exact: fraction('10', '3'),
            shown: '3.3',
          },
        ],
        exact: fraction('41', '12'),
        shown: '3.4',
      }),
      {
        ...AT_ONE,
        questionName: (id: string) => (id === 'q1' ? 'Listens' : 'Explains'),
      },
    );
    expect(shown.questions).toEqual([
      { name: 'Listens', figure: '3.5' },
      { name: 'Explains', figure: '3.3' },
    ]);
    expect(shown.arithmetic).toBe('(3.5 + 10 ÷ 3) ÷ 2 = 3.4');
    expect(shown.method).toContain(
      'Each question’s average from others is worked out first, and this average is the mean of them.',
    );
  });

  it('names the groups not included and those the template leaves out, in the template’s words', () => {
    const labels: GroupLabels = {
      groups: [{ raterGroupType: 'MANAGER', label: 'Line lead' }],
      others: 'Colleagues',
      comments: 'Remarks',
    };
    const shown = workedOut(
      others(
        {
          groups: [group('DIRECT_REPORT', 4, 1, '4.0')],
          exact: fraction('4', '1'),
          shown: '4.0',
        },
        { groupsNotIncluded: ['PEER'], excludedByTemplate: ['MANAGER'] },
      ),
      { ...AT_ONE, labels },
    );
    expect(shown.notIncluded).toEqual([
      'Peers: no rating from them is in this average',
      'Line lead: left out of this average by the template',
    ]);
    expect(shown.method[0]).toContain('from Colleagues');
  });

  it('says how the exact average is rounded at 0 and 2 places, and nothing where it is exact', () => {
    const basis = {
      groups: [group('PEER', 10, 3, '3')],
      exact: fraction('10', '3'),
    };
    expect(
      workedOut(others({ ...basis, shown: '3' }), { ...AT_ONE, places: 0 })
        .rounding,
    ).toBe('The exact average is 10 ÷ 3, shown rounded to a whole number.');
    expect(
      workedOut(others({ ...basis, shown: '3.33' }), { ...AT_ONE, places: 2 })
        .rounding,
    ).toBe('The exact average is 10 ÷ 3, shown rounded to 2 decimal places.');
    expect(
      workedOut(
        others({
          groups: [group('PEER', 7, 2, '3.5')],
          exact: fraction('7', '2'),
          shown: '3.5',
        }),
        AT_ONE,
      ).rounding,
    ).toBeNull();
  });

  it('never calls a figure a score, a grade or a rank', () => {
    const shown = workedOut(
      others(
        {
          method: 'GROUP_EQUAL',
          withinQuestions: 'QUESTION_MEAN',
          groups: [group('PEER', 13, 4, '3.3')],
          exact: fraction('13', '4'),
          shown: '3.3',
        },
        {
          groupsNotIncluded: ['MANAGER'],
          excludedByTemplate: ['DIRECT_REPORT'],
        },
      ),
      AT_ONE,
    );
    expect(JSON.stringify(shown)).not.toMatch(/score|grade|rank/i);
  });
});
