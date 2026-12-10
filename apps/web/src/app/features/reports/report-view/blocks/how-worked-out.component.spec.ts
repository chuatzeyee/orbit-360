import type { OthersAverage } from '@orbit360/contract';
import { render, words, wordsOf } from '../testing/render';
import { HowWorkedOutComponent } from './how-worked-out.component';

const OTHERS: OthersAverage = {
  average: 10 / 3,
  ratingCount: 3,
  coverage: [],
  groupsNotIncluded: ['MANAGER'],
  excludedByTemplate: [],
  basis: {
    method: 'POOLED',
    withinQuestions: 'POOLED',
    groups: [
      {
        raterGroupType: 'PEER',
        sum: 6,
        ratingCount: 2,
        weight: 1,
        shown: '3.0',
      },
      {
        raterGroupType: 'DIRECT_REPORT',
        sum: 4,
        ratingCount: 1,
        weight: 1,
        shown: '4.0',
      },
    ],
    questions: [],
    exact: { numerator: '10', denominator: '3' },
    shown: '3.3',
  },
};

const draw = () =>
  render(HowWorkedOutComponent, {
    name: 'Overall',
    others: OTHERS,
    labels: null,
    places: 1,
    questionName: (id: string) => id,
  });

describe('HowWorkedOutComponent', () => {
  it('opens from a summary named for its figure and shows the arithmetic as written', () => {
    const root = draw();
    const summary = root.querySelector('summary');
    expect(words(summary)).toBe('How this is worked out: Overall 3.3');
    expect(words(root.querySelector('.arithmetic'))).toBe(
      '(2 × 3.0 + 1 × 4.0) ÷ 3 = 3.3',
    );
  });

  it('tables each group included with its ratings, their total and its average', () => {
    const root = draw();
    expect(words(root.querySelector('caption'))).toContain(
      'Groups in this average',
    );
    expect(wordsOf(root, 'tbody tr')).toEqual([
      'Peers 2 6 3.0',
      'Direct reports 1 4 4.0',
    ]);
    expect(root.querySelectorAll('th[scope="col"]').length).toBe(4);
  });

  it('names the groups not included and how the exact average is rounded', () => {
    const root = draw();
    expect(wordsOf(root, '.not-included li')).toEqual([
      'Manager: no rating from them is in this average',
    ]);
    expect(words(root.querySelector('.rounding'))).toBe(
      'The exact average is 10 ÷ 3, shown rounded to 1 decimal place.',
    );
  });

  it('says no score, grade or rank', () => {
    expect(words(draw())).not.toMatch(/score|grade|rank/i);
  });
});
