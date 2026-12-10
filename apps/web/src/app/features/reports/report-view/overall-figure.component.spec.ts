import type { RateeReportDetail } from '@orbit360/contract';
import { OverallFigureComponent } from './overall-figure.component';
import {
  AISHA_REPORT,
  BEN_REPORT,
  SELF_ONLY_REPORT,
  TWO_SCALES_REPORT,
} from './testing/report-fixtures';
import { laidOut, render, words, wordsOf } from './testing/render';
import { standardLayoutOf } from './testing/standard-layout';

const part = (report: RateeReportDetail) =>
  render(OverallFigureComponent, {
    summary: laidOut(report, 'SUMMARY'),
    report,
  });

describe('OverallFigureComponent', () => {
  it('Aisha: 3.8 out of 5, and what it is an average of', () => {
    const element = part(AISHA_REPORT);

    expect(words(element.querySelector('.figure'))).toBe('3.8 out of 5');
    expect(words(element.querySelector('.lede'))).toBe(
      'The average rating from the manager and four direct reports, on one question. The self-rating is 4.0. Peers are not included.',
    );
  });

  it('Ben: 3.8, with what the peers’ answers cover', () => {
    const element = part(BEN_REPORT);

    expect(words(element.querySelector('.figure'))).toBe('3.8 out of 5');
    expect(words(element.querySelector('.lede'))).toContain(
      "Peers' answers cover one of the two questions.",
    );
  });

  it('reports a question on another scale beneath, on its own scale', () => {
    expect(wordsOf(part(TWO_SCALES_REPORT), '.more')).toEqual([
      'On the 1 to 10 question, “How likely are you to choose to work with this person on a demanding project?”, the manager and peers answered 8.3 on average.',
    ]);
  });

  it('shows no figure and no zero where no rating from anyone else can be shown', () => {
    // A report with nothing to show has no summary at all: the view's spec.
    for (const report of [SELF_ONLY_REPORT]) {
      const element = part(report);

      expect(element.querySelector('.figure')).toBeNull();
      expect(words(element)).toMatch(
        /^No rating from anyone else can be shown\./,
      );
      expect(words(element)).not.toMatch(/(^|\s)0(\.0)?(\s|$)/);
    }
  });

  it('section 8: says in one sentence that a survey without a rating question has no average', () => {
    const report = { ...AISHA_REPORT, combined: null };
    const element = part({ ...report, layout: standardLayoutOf(report) });

    expect(words(element)).toBe(
      'This survey has no rating questions, so there is no average.',
    );
  });
});
