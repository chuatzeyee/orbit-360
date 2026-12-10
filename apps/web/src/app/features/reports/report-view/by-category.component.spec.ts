import type { CombinedFigures, RateeReportDetail } from '@orbit360/contract';
import { ByCategoryComponent } from './by-category.component';
import {
  BEN_REPORT,
  SELF_ONLY_REPORT,
  TWO_SCALES_REPORT,
} from './testing/report-fixtures';
import { laidOut, render, words, wordsOf } from './testing/render';

const part = (report: RateeReportDetail) =>
  render(ByCategoryComponent, {
    block: laidOut(report, 'BY_COMPETENCY'),
    combined: report.combined as CombinedFigures,
  });

/** Each row of the table as its cells that assistive technology is given. */
const rows = (element: HTMLElement) =>
  Array.from(element.querySelectorAll('tbody tr'), (row) =>
    wordsOf(row, 'th, td:not([aria-hidden])'),
  );

describe('ByCategoryComponent', () => {
  it('Ben: the others’ average beside the self-rating, with what the figure covers', () => {
    const element = part(BEN_REPORT);

    expect(rows(element)).toEqual([
      [
        "Developing people Peers' answers cover one of the two questions.",
        '3.8',
        'self 4.0',
      ],
    ]);
    expect(words(element.querySelector('.m .small'))).toBe(
      'The manager and peers together, beside the self-rating.',
    );
  });

  it('lists every category of the survey version, in its order', () => {
    expect(rows(part(TWO_SCALES_REPORT)).map(([name]) => name)).toEqual([
      'Technical judgement',
      'Delivering outcomes',
      'Working with others',
      'Communicating clearly',
      'Developing people',
    ]);
  });

  it('names its three columns for assistive technology and hides the drawing', () => {
    const element = part(TWO_SCALES_REPORT);

    expect(wordsOf(element, 'thead th')).toEqual([
      'Category',
      "Others' average",
      'Self-rating',
    ]);
    for (const track of Array.from(element.querySelectorAll('.track'))) {
      expect(track.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('states both ends of the scale, and marks every value of it on the axis', () => {
    const element = part(TWO_SCALES_REPORT);

    expect(wordsOf(element, '.keyline li')).toEqual([
      'The manager and peers, average',
      'Self',
      '1 is Never, 5 is Always.',
    ]);
    expect(wordsOf(element, '.plot-axis .track span')).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
    ]);
  });

  it('draws the dot and the ring at the unrounded figures, on the scale of the figure', () => {
    const element = part(BEN_REPORT);
    const table = element.querySelector('table') as HTMLElement;

    expect(table.style.getPropertyValue('--lo')).toBe('1');
    expect(table.style.getPropertyValue('--hi')).toBe('5');
    expect(
      (
        element.querySelector('tbody .dot') as HTMLElement
      ).style.getPropertyValue('--v'),
    ).toBe('3.8');
    expect(
      (
        element.querySelector('tbody .ring') as HTMLElement
      ).style.getPropertyValue('--v'),
    ).toBe('4');
  });

  it('leaves the others’ figure absent where there is none: no dot, and never a zero', () => {
    const element = part(SELF_ONLY_REPORT);

    expect(rows(element)).toEqual([['Communication', '', 'self 4.0']]);
    expect(element.querySelector('tbody .dot')).toBeNull();
    expect(element.querySelector('tbody .ring')).not.toBeNull();
    expect(words(element.querySelector('.m .small'))).toBe('');
  });

  it('section 8: lists a category with no question on the main scale without a figure', () => {
    const combined = BEN_REPORT.combined as CombinedFigures;
    const element = render(ByCategoryComponent, {
      block: laidOut(BEN_REPORT, 'BY_COMPETENCY'),
      combined: {
        ...combined,
        categories: [
          ...combined.categories,
          {
            category: 'Working with others',
            questionCount: 0,
            others: null,
            groups: [],
          },
        ],
      },
    });

    expect(rows(element)[1]).toEqual([
      'Working with others Reported question by question, on its own scale.',
      '',
      '',
    ]);
  });
});
