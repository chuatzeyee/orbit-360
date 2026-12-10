import type { RateeReportDetail } from '@orbit360/contract';
import { RatingSpreadComponent } from './rating-spread.component';
import { AISHA_REPORT, TWO_SCALES_REPORT } from './testing/report-fixtures';
import { laidOut, render, words, wordsOf } from './testing/render';

const part = (report: RateeReportDetail) =>
  render(RatingSpreadComponent, {
    block: laidOut(report, 'SPREAD'),
    combined: report.combined,
  });

describe('RatingSpreadComponent', () => {
  it('Aisha: the five ratings of the overall average, as 40, 40 and 20 per cent, and whose they are', () => {
    const element = part(AISHA_REPORT);

    expect(words(element.querySelector('.whose'))).toBe(
      'All 5 ratings from the manager and direct reports.',
    );
    expect(
      Array.from(element.querySelectorAll('tbody tr'), (row) =>
        wordsOf(row, 'th, td'),
      ),
    ).toEqual([
      ['5 Always', '1', '20%'],
      ['4', '2', '40%'],
      ['3', '2', '40%'],
      ['2', '0', '0%'],
      ['1 Never', '0', '0%'],
    ]);
  });

  it('draws each bar against the most common value, and hides it beside its figure', () => {
    const element = part(TWO_SCALES_REPORT);
    const table = element.querySelector('table') as HTMLElement;
    const bars = Array.from(element.querySelectorAll<HTMLElement>('.meter'));

    expect(wordsOf(element, 'thead th')).toEqual([
      'Rating',
      'Ratings given',
      'Share',
    ]);
    expect(
      Math.max(...bars.map((bar) => Number(bar.style.getPropertyValue('--n')))),
    ).toBe(Number(table.style.getPropertyValue('--of')));
    for (const bar of bars) {
      expect(bar.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('marks a value nobody gave without drawing a bar for it', () => {
    const zeros = part(AISHA_REPORT).querySelectorAll('.meter .zero');

    expect(zeros).toHaveLength(2);
  });
});
