import type { RateeReportDetail } from '@orbit360/contract';
import { NEUE_REPORTS } from '../testing/neue-reports';
import { withoutBlock } from '../testing/neue-templates';
import { categoryFigures, groupNameIn, shareOf, stepsOf } from './figures';

describe('what the scenes share when they read a figure', () => {
  it('places a value between the two ends of its scale, and holds it there', () => {
    expect(shareOf(1, { min: 1, max: 5 })).toBe(0);
    expect(shareOf(3, { min: 1, max: 5 })).toBe(0.5);
    expect(shareOf(5, { min: 1, max: 5 })).toBe(1);
    expect(shareOf(9, { min: 1, max: 5 })).toBe(1);
    expect(shareOf(0, { min: 1, max: 5 })).toBe(0);
    expect(shareOf(3, { min: 2, max: 2 })).toBeNull();
    expect(shareOf(Number.NaN, { min: 1, max: 5 })).toBeNull();
  });

  it('counts the values of a scale', () => {
    expect(
      stepsOf({ min: 1, max: 5, step: 1, minLabel: null, maxLabel: null }),
    ).toBe(5);
    expect(
      stepsOf({ min: 0, max: 10, step: 1, minLabel: null, maxLabel: null }),
    ).toBe(11);
  });

  it('names a group as the report does, by the template label where there is one', () => {
    const report = NEUE_REPORTS.full;
    expect(groupNameIn(report, 'PEER')).toBe('Peers');
    const relabelled: RateeReportDetail = {
      ...report,
      template: {
        ...report.template,
        labels: {
          groups: [{ raterGroupType: 'PEER', label: 'Colleagues' }],
          others: 'Others',
          comments: 'Comments',
        },
      },
    };
    expect(groupNameIn(relabelled, 'PEER')).toBe('Colleagues');
    expect(groupNameIn(relabelled, 'SELF')).toBe('Self');
  });

  it('gives the figure of each category as text with its place on the main scale', () => {
    const report = NEUE_REPORTS.full;
    const figures = categoryFigures(report);
    expect(figures.map((figure) => figure.name)).toEqual(
      report.combined?.categories.map((entry) => entry.category),
    );
    for (const figure of figures) {
      const source = report.combined?.categories.find(
        (entry) => entry.category === figure.name,
      );
      expect(figure.text).toBe(source?.others?.basis.shown ?? null);
      if (figure.text === null) {
        expect(figure.at).toBeNull();
      } else {
        expect(figure.at).toBeGreaterThanOrEqual(0);
        expect(figure.at).toBeLessThanOrEqual(1);
      }
    }
  });

  it('has no figure for a category the layout has no row for', () => {
    const report = withoutBlock(
      NEUE_REPORTS.full,
      'BY_COMPETENCY',
      'BY_RATER_GROUP',
    );
    expect(report.combined?.categories.length).toBeGreaterThan(0);
    expect(categoryFigures(report)).toEqual([]);
  });

  it('has no category figure where no question is rated', () => {
    expect(categoryFigures({ ...NEUE_REPORTS.full, combined: null })).toEqual(
      [],
    );
  });
});
