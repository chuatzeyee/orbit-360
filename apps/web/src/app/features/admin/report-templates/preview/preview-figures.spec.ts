import type {
  CombinedFigures,
  OthersAverage,
  RateeReportDetail,
  ReportTemplateDefinition,
} from '@orbit360/contract';
import { AISHA_REPORT } from '../../../reports/report-view/testing/report-fixtures';
import { STANDARD_DEFINITION } from '../testing/templates.testing';
import {
  type FigureToExplain,
  figuresToExplain,
  questionNamesOf,
} from './preview-figures';

const others = (shown: string): OthersAverage => ({
  average: 0,
  ratingCount: 1,
  coverage: [],
  groupsNotIncluded: [],
  excludedByTemplate: [],
  basis: {
    method: 'POOLED',
    withinQuestions: 'POOLED',
    groups: [],
    questions: [],
    exact: { numerator: shown, denominator: '1' },
    shown,
  },
});

function withCombined(combined: Partial<CombinedFigures>): RateeReportDetail {
  const base = AISHA_REPORT.combined as CombinedFigures;
  return { ...AISHA_REPORT, combined: { ...base, ...combined } };
}

describe('figuresToExplain', () => {
  it('offers the overall average, then each map, then each competency, each with others’ average', () => {
    const base = AISHA_REPORT.combined as CombinedFigures;
    const report = withCombined({
      overall: { ...base.overall, others: others('4') },
      maps: [
        { mapKey: 'collab', questionCount: 2, others: others('3'), groups: [] },
      ],
      categories: [
        { category: 'lead', questionCount: 1, others: others('5'), groups: [] },
        { category: 'none', questionCount: 1, others: null, groups: [] },
      ],
    });
    const definition: ReportTemplateDefinition = {
      ...STANDARD_DEFINITION,
      maps: [{ key: 'collab', name: 'Collaboration', competencyKeys: ['lead'] }],
      scoring: {
        ...STANDARD_DEFINITION.scoring,
        competencies: [
          { key: 'lead', name: 'Leading people', questions: [], weight: 1 },
        ],
      },
    };
    expect(
      figuresToExplain(report, definition).map(
        ({ key, name, others: o }: FigureToExplain) => [
          key,
          name,
          o.basis.shown,
        ],
      ),
    ).toEqual([
      ['overall', 'Overall', '4'],
      ['map/collab', 'Collaboration', '3'],
      ['competency/lead', 'Leading people', '5'],
    ]);
  });

  it('names a survey category by its label where the template has no competencies', () => {
    const report = withCombined({
      maps: null,
      categories: [
        {
          category: 'Teamwork',
          questionCount: 1,
          others: others('3'),
          groups: [],
        },
      ],
    });
    expect(
      figuresToExplain(report, STANDARD_DEFINITION).map((f) => f.name),
    ).toContain('Teamwork');
  });

  it('offers nothing for a report with no rating question', () => {
    expect(
      figuresToExplain(
        { ...AISHA_REPORT, combined: null },
        STANDARD_DEFINITION,
      ),
    ).toEqual([]);
  });

  it('names a question by its short label, else its title', () => {
    const rating = AISHA_REPORT.questions[0];
    const named = questionNamesOf(AISHA_REPORT, {
      ...STANDARD_DEFINITION,
      shortLabels: [{ questionId: rating.id, label: '01. Short' }],
    });
    expect(named(rating.id)).toBe('01. Short');
    const plain = questionNamesOf(AISHA_REPORT, STANDARD_DEFINITION);
    expect(plain(rating.id)).toBe(rating.title);
  });
});
