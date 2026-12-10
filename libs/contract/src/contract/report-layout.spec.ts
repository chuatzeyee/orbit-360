import { layoutHasMaps } from './report-layout';
import type { ReportBlockView, ReportLayout } from './report-layout';

// The one sign that a report is laid out with maps.

const layoutOf = (...blocks: readonly unknown[]): ReportLayout => ({
  blocks: blocks as readonly ReportBlockView[],
  parts: [],
  nothingToShow: null,
});

describe('layoutHasMaps', () => {
  it('holds for figures by rater group at the level of maps and competencies', () => {
    expect(
      layoutHasMaps(
        layoutOf(
          { kind: 'HEAD' },
          { kind: 'BY_RATER_GROUP', level: 'MAPS_AND_COMPETENCIES', rows: [] },
        ),
      ),
    ).toBe(true);
  });

  it('holds for a grouped question-by-question block whose rows are maps', () => {
    expect(
      layoutHasMaps(
        layoutOf({
          kind: 'QUESTION_BY_QUESTION',
          grouped: true,
          rows: [{ itemKind: 'MAP' }],
        }),
      ),
    ).toBe(true);
  });

  it('does not hold for a layout of competencies only, grouped or not, or for no blocks', () => {
    expect(
      layoutHasMaps(
        layoutOf(
          { kind: 'BY_RATER_GROUP', level: 'COMPETENCIES', rows: [] },
          {
            kind: 'QUESTION_BY_QUESTION',
            grouped: true,
            rows: [{ itemKind: 'COMPETENCY' }],
          },
          {
            kind: 'QUESTION_BY_QUESTION',
            grouped: false,
            rows: [{ itemKind: 'MAP' }],
          },
        ),
      ),
    ).toBe(false);
    expect(layoutHasMaps(layoutOf())).toBe(false);
  });
});
