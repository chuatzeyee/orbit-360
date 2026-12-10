import type {
  RateeReportDetail,
  SelfAndOthersBlockView,
} from '@orbit360/contract';
import { ReportViewComponent } from './report-view.component';
import { AISHA_REPORT } from './testing/report-fixtures';
import { render, words } from './testing/render';

const SELF_AND_OTHERS: SelfAndOthersBlockView = {
  kind: 'SELF_AND_OTHERS',
  title: 'Where self and others differ',
  beside: false,
  level: 'QUESTION',
  items: [],
  note: 'No question has a gap of 1.0 or more between self and others.',
};

/** Aisha's report with the block added before the account of anonymity. */
function withBlock(report: RateeReportDetail): RateeReportDetail {
  const blocks = report.layout.blocks;
  return {
    ...report,
    layout: {
      ...report.layout,
      blocks: [...blocks.slice(0, -1), SELF_AND_OTHERS, ...blocks.slice(-1)],
    },
  };
}

describe('ReportViewComponent: self and others', () => {
  it('draws the block the server lays out, at its place', () => {
    const report = withBlock(AISHA_REPORT);
    const element = render(ReportViewComponent, { report });
    const index = report.layout.blocks.indexOf(SELF_AND_OTHERS);
    const drawn = element.querySelector(`[data-block="${index}"]`);
    expect(drawn?.tagName.toLowerCase()).toBe('app-self-and-others-block');
    expect(words(drawn?.querySelector('h2'))).toBe(
      'Where self and others differ',
    );
    expect(words(drawn)).toContain(SELF_AND_OTHERS.note);
  });
});
