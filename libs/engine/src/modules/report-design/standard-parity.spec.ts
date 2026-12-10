import { REPORT_EXAMPLES, type ReportExample } from '@orbit360/contract';
import { STANDARD_BOUND_TEMPLATE } from '../reporting/report/bound-template';
import { exampleReport } from '../reporting/report/examples/example-report';
import { reportWith } from './testing/reports';

/**
 * Nothing the classic report says is lost when the standard template is
 * read as a design: every figure and every sentence of the layout built
 * from the standard template is in the pages of the Standard design, for
 * every example and for reports with a group that is not shown.
 */

/** The fields of the layout that hold a figure as text or a sentence of the report. */
const SAID = new Set([
  'text',
  'shareText',
  'sentence',
  'sentences',
  'note',
  'noGap',
  'heading',
  'explanation',
  'needed',
  'line',
  'leftOut',
  'templateLine',
  'nothingToShow',
]);

function saidIn(value: unknown, under = ''): readonly string[] {
  if (typeof value === 'string') return SAID.has(under) ? [value] : [];
  if (Array.isArray(value)) return value.flatMap((each) => saidIn(each, under));
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([key, each]) => saidIn(each, key));
  }
  return [];
}

function stringsIn(value: unknown): readonly string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'object' && value !== null) {
    return Object.values(value).flatMap(stringsIn);
  }
  return [];
}

const REPORTS = {
  ...Object.fromEntries(
    REPORT_EXAMPLES.map((example: ReportExample) => [
      example,
      () => exampleReport(example, STANDARD_BOUND_TEMPLATE),
    ]),
  ),
  'peers not shown': () => reportWith('PEER'),
  'direct reports not shown': () => reportWith('DIRECT_REPORT'),
  'every group shown': () => reportWith('NONE'),
};

describe('the standard template read as a design', () => {
  it.each(Object.entries(REPORTS))(
    'says every figure and sentence of the classic layout: %s',
    (_name, build) => {
      const report = build();
      const said = [...new Set(saidIn(report.layout))];
      expect(said.length).toBeGreaterThan(5);
      const pages = new Set(stringsIn(report.design));
      expect(said.filter((each) => !pages.has(each))).toEqual([]);
    },
  );
});
