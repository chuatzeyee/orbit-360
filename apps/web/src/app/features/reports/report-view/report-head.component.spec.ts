import { ReportHeadComponent } from './report-head.component';
import {
  AISHA_REPORT,
  NOTHING_TO_SHOW_REPORT,
} from './testing/report-fixtures';
import { render, words, wordsOf } from './testing/render';

describe('ReportHeadComponent', () => {
  it('gives the name as the main heading, the job title and the Division, the cycle and the date it closed', () => {
    const head = render(ReportHeadComponent, { report: AISHA_REPORT });

    expect(wordsOf(head, 'h1')).toEqual(['Aisha Redfern']);
    expect(words(head.querySelector('.lede'))).toBe(
      'Engineering Manager, Human Resources (HRD), Mid-year 360 review 2026, closed 26 Jun 2026',
    );
  });

  it('says when the results were computed', () => {
    const head = render(ReportHeadComponent, { report: AISHA_REPORT });

    expect(words(head.querySelector('.computed'))).toBe(
      'Results computed 26 Jun 2026, 14:32',
    );
  });

  it('leaves out a job title and a Division the directory does not hold', () => {
    const head = render(ReportHeadComponent, {
      report: NOTHING_TO_SHOW_REPORT,
    });

    expect(words(head.querySelector('.lede'))).toBe(
      'Mid-year 360 review 2026, closed 26 Jun 2026',
    );
  });
});
