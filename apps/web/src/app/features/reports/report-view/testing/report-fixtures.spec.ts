import type {
  RateeReportDetail,
  RatingQuestionResults,
} from '@orbit360/contract';
import {
  AISHA_REPORT,
  A_MARKER,
  BEN_REPORT,
  NOTHING_TO_SHOW_REPORT,
  SELF_ONLY_REPORT,
  TWO_GROUPS_REPORT,
  TWO_SCALES_REPORT,
} from './report-fixtures';

const combined = (report: RateeReportDetail) => {
  if (!report.combined) {
    throw new Error('the report has no combined figures');
  }
  return report.combined;
};

// The fixtures stand for what the server sends, so they are held to the figures the
// plan gives for the same people.
describe('the report fixtures', () => {
  it('C20 Aisha: 19 ÷ 5 from the manager and direct reports, peers not included, and the spread of those five ratings', () => {
    const { overall } = combined(AISHA_REPORT);

    expect(overall.others).toEqual({
      average: 3.8,
      ratingCount: 5,
      coverage: [
        { raterGroupType: 'MANAGER', questionsCovered: 1 },
        { raterGroupType: 'DIRECT_REPORT', questionsCovered: 1 },
      ],
      groupsNotIncluded: ['PEER'],
      // Report templates: sent beside today's fields, read by nothing in the view yet.
      excludedByTemplate: [],
      basis: expect.objectContaining({
        method: 'POOLED',
        withinQuestions: 'POOLED',
        exact: { numerator: '19', denominator: '5' },
        shown: '3.8',
      }),
    });
    expect(overall.spread).toEqual([
      { value: 1, count: 0, share: 0 },
      { value: 2, count: 0, share: 0 },
      { value: 3, count: 2, share: 0.4 },
      { value: 4, count: 2, share: 0.4 },
      { value: 5, count: 1, share: 0.2 },
    ]);
    expect(overall.groups[0]).toMatchObject({
      raterGroupType: 'SELF',
      average: 4,
    });
  });

  it('C2, C6 Aisha: a marker and nothing else for peers, and for the direct reports’ comments', () => {
    const [rating, comments] = AISHA_REPORT.questions;

    expect(rating.cells[2]).toEqual({
      raterGroupType: 'PEER',
      outcome: 'WITHHELD',
      reason: 'TOO_FEW_RESPONSES',
      minimum: 3,
    });
    expect(comments.cells[3]).toEqual({
      raterGroupType: 'DIRECT_REPORT',
      outcome: 'WITHHELD',
      reason: 'TOO_FEW_ANSWERS',
      minimum: 3,
    });
  });

  it('C21 Ben: peers 12 ÷ 3 on one question, others 19 ÷ 5, direct reports not included', () => {
    const [category] = combined(BEN_REPORT).categories;

    expect(category.groups[2]).toEqual({
      raterGroupType: 'PEER',
      outcome: 'RELEASED',
      average: 4,
      ratingCount: 3,
      questionsCovered: 1,
    });
    expect(category.others).toMatchObject({
      average: 3.8,
      ratingCount: 5,
      coverage: [
        { raterGroupType: 'MANAGER', questionsCovered: 2 },
        { raterGroupType: 'PEER', questionsCovered: 1 },
      ],
      groupsNotIncluded: ['DIRECT_REPORT'],
    });
  });

  it('C24 two scales: eleven questions on the main scale, the twelfth on its own', () => {
    const { mainScale, overall } = combined(TWO_SCALES_REPORT);
    const twelfth = TWO_SCALES_REPORT.questions[11] as RatingQuestionResults;

    expect([mainScale.min, mainScale.max]).toEqual([1, 5]);
    expect(overall.questionCount).toBe(11);
    expect(overall.others?.ratingCount).toBe(77);
    expect(twelfth.isOnMainScale).toBe(false);
    expect(twelfth.others?.ratingCount).toBe(7);
  });

  it('C25, C26 nothing from anyone else: no others’ average and an empty spread, never a zero', () => {
    for (const report of [SELF_ONLY_REPORT, NOTHING_TO_SHOW_REPORT]) {
      expect(combined(report).overall.others).toBeNull();
      expect(combined(report).overall.spread).toEqual([]);
    }
    expect(combined(NOTHING_TO_SHOW_REPORT).overall.groups[0]).toEqual({
      raterGroupType: 'SELF',
      outcome: 'NO_ANSWER',
    });
  });

  it('a cycle that uses two groups has two entries everywhere', () => {
    expect(TWO_GROUPS_REPORT.groups).toHaveLength(2);
    expect(TWO_GROUPS_REPORT.questions[0].cells).toHaveLength(2);
    expect(combined(TWO_GROUPS_REPORT).overall.groups).toHaveLength(2);
  });

  it('a marker carries the group, the kind of reason and the minimum', () => {
    expect(Object.keys(A_MARKER)).toEqual(
      expect.arrayContaining([
        'raterGroupType',
        'outcome',
        'reason',
        'minimum',
      ]),
    );
  });
});
