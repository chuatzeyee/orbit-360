import type { RateeReportDetail } from '@orbit360/contract';
import { STANDARD_BOUND_TEMPLATE } from '../../reporting/report/bound-template';
import { exampleReport } from '../../reporting/report/examples/example-report';
import type { ExportRow } from './columns';
import { rowsOf, type RatingExtras, type ReportForExport } from './rows';

/** A middle and a most common value for every released rating of a report. */
function extrasOf(report: RateeReportDetail): RatingExtras[] {
  return report.questions.flatMap((question) =>
    question.cells
      .filter((cell) => 'distribution' in cell)
      .map((cell) => ({
        questionId: question.id,
        raterGroupType: cell.raterGroupType,
        median: 3.5,
        mode: 4,
      })),
  );
}

function sourceOf(report: RateeReportDetail): ReportForExport {
  return {
    report,
    sectionTitles: Object.fromEntries(
      report.questions.map(({ id }) => [id, 'About the work']),
    ),
    ratingExtras: extrasOf(report),
  };
}

const withheldReport = exampleReport('CYCLE_B', STANDARD_BOUND_TEMPLATE);
const fullReport = exampleReport('CYCLE_A', STANDARD_BOUND_TEMPLATE);
const rows = (report: RateeReportDetail): ExportRow[] => [
  ...rowsOf(sourceOf(report), 'a.reviewee'),
];

describe('the rows of one reviewee', () => {
  it('begins with one Overall row and names the cycle, the reviewee and the username on every row', () => {
    const all = rows(fullReport);
    expect(all[0].row).toBe('Overall');
    expect(all.filter(({ row }) => row === 'Overall')).toHaveLength(1);
    for (const row of all) {
      expect(row.cycle).toBe(fullReport.cycle.name);
      expect(row.reviewee).toBe(fullReport.ratee.displayName);
      expect(row.revieweeUsername).toBe('a.reviewee');
    }
  });

  it('writes one row for each cell of a rating or choice question, numbered in the order of the report', () => {
    const all = rows(fullReport);
    for (const [index, question] of fullReport.questions.entries()) {
      const ofQuestion = all.filter(
        ({ questionNumber }) => questionNumber === index + 1,
      );
      if (question.type !== 'TEXT') {
        expect(ofQuestion).toHaveLength(question.cells.length);
        expect(ofQuestion.every(({ row }) => row === 'Question')).toBe(true);
      } else {
        expect(ofQuestion.every(({ row }) => row === 'Comment')).toBe(true);
      }
      expect(ofQuestion.every((row) => row.section === 'About the work')).toBe(
        true,
      );
    }
  });

  it('gives a released rating its count, average, middle, most common value and spread', () => {
    const rating = rows(fullReport).find(
      (row) => row.row === 'Question' && row.average !== null,
    );
    expect(rating).toMatchObject({ shown: 'Yes', median: 3.5, mostCommon: 4 });
    expect(rating?.responses).toBeGreaterThan(0);
    expect(rating?.spread).toMatch(/^\d+: \d+(; \d+: \d+)*$/);
    expect(rating?.whyNotShown).toBeNull();
  });

  it('holds nothing but the reason of a result the report withholds', () => {
    const withheld = rows(withheldReport).filter(
      (row) => row.shown === 'No' && row.row !== 'Overall',
    );
    expect(withheld.length).toBeGreaterThan(0);
    for (const row of withheld) {
      expect(row.whyNotShown).toEqual(expect.any(String));
      expect([
        row.responses,
        row.average,
        row.median,
        row.mostCommon,
        row.spread,
        row.comment,
      ]).toEqual([null, null, null, null, null, null]);
    }
  });

  it('names a reviewer for the self and manager groups only', () => {
    for (const row of [...rows(fullReport), ...rows(withheldReport)]) {
      if (row.reviewer !== null) {
        expect(['Self', 'Manager']).toContain(row.raterGroup);
      }
    }
    const all = [...rows(fullReport), ...rows(withheldReport)];
    expect(
      all.some(
        (row) =>
          ['Peers', 'Direct reports'].includes(row.raterGroup ?? '') &&
          row.shown === 'Yes',
      ),
    ).toBe(true);
    expect(all.some((row) => row.reviewer !== null)).toBe(true);
  });

  it('guards a text a spreadsheet could read as a formula, and leaves figures alone', () => {
    const report: RateeReportDetail = {
      ...fullReport,
      ratee: { ...fullReport.ratee, displayName: '=SUM(A1)' },
    };
    const all = rows(report);
    expect(all[0].reviewee).toBe("'=SUM(A1)");
    expect(typeof all[0].average).toBe('number');
  });

  it('fails where a released rating has no middle value to write', () => {
    const source = { ...sourceOf(fullReport), ratingExtras: [] };
    expect(() => [...rowsOf(source, 'a.reviewee')]).toThrow(/middle value/);
  });
});
