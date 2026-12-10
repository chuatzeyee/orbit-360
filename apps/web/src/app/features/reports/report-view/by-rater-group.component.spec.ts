import type { CombinedFigures, RateeReportDetail } from '@orbit360/contract';
import { ByRaterGroupComponent } from './by-rater-group.component';
import {
  BEN_REPORT,
  GITA_REPORT,
  SELF_ONLY_REPORT,
  TWO_GROUPS_REPORT,
  TWO_SCALES_REPORT,
} from './testing/report-fixtures';
import { laidOut, render, words, wordsOf } from './testing/render';

const part = (report: RateeReportDetail) =>
  render(ByRaterGroupComponent, {
    block: laidOut(report, 'BY_RATER_GROUP'),
    report,
    combined: report.combined as CombinedFigures,
  });

/** Each row as its name and then its cells; a cell's own label is for narrow frames only. */
const rows = (element: HTMLElement) =>
  Array.from(element.querySelectorAll('tbody tr'), (row) =>
    Array.from(row.querySelectorAll('th, td'), (cell) => {
      const copy = cell.cloneNode(true) as Element;
      copy.querySelectorAll('.lab').forEach((label) => label.remove());
      return words(copy);
    }),
  );

describe('ByRaterGroupComponent', () => {
  it('Ben: the groups in the fixed order, each named with who responded', () => {
    expect(wordsOf(part(BEN_REPORT), 'thead th')).toEqual([
      'Category',
      'Self: 1 response',
      'Manager: 1 response, Aisha Redfern',
      'Peers: 3 responses',
      'Direct reports: Not shown',
    ]);
  });

  it('Ben: each shown group’s figure for the category and for all questions, direct reports as the notice', () => {
    expect(rows(part(BEN_REPORT))).toEqual([
      [
        'Developing people',
        '4.0',
        '3.5',
        '4.0 One of two questions',
        'Not shown Fewer than three direct reports responded, so nothing from this group is shown.',
      ],
      ['Both questions', '4.0', '3.5', '4.0 One of two questions'],
    ]);
  });

  it('puts the notice in the group’s own column, spanning every row', () => {
    const element = part(TWO_SCALES_REPORT);
    const whole = element.querySelectorAll('.mx-whole');

    expect(whole).toHaveLength(1);
    expect(whole[0].getAttribute('rowspan')).toBe('6');
    expect(wordsOf(element, 'tbody th')).toEqual([
      'Technical judgement',
      'Delivering outcomes',
      'Working with others',
      'Communicating clearly',
      'Developing people',
      'All 11 questions',
    ]);
  });

  it('gives two groups that are not shown a column each', () => {
    expect(rows(part(GITA_REPORT))[0]).toEqual([
      'Communication',
      '4.0',
      '5.0',
      'Not shown Fewer than three peers responded, so nothing from this group is shown.',
      'Not shown Fewer than three direct reports responded, so nothing from this group is shown.',
    ]);
  });

  it('says in the manager’s column that no manager’s feedback was submitted', () => {
    expect(rows(part(SELF_ONLY_REPORT))[0].slice(0, 3)).toEqual([
      'Communication',
      '4.0',
      "No manager's feedback was submitted.",
    ]);
  });

  it('has no column for a group the cycle does not use', () => {
    expect(wordsOf(part(TWO_GROUPS_REPORT), 'thead th')).toHaveLength(3);
  });

  it('draws each bar on the main scale, the self-rating outlined, and hides it beside its figure', () => {
    const element = part(BEN_REPORT);
    const [self, manager] = Array.from(
      element.querySelectorAll<HTMLElement>('.meter'),
    );

    expect(self.classList.contains('self')).toBe(true);
    expect(manager.classList.contains('self')).toBe(false);
    expect(manager.getAttribute('aria-hidden')).toBe('true');
    expect(
      ['--s', '--lo', '--hi'].map((name) =>
        manager.style.getPropertyValue(name),
      ),
    ).toEqual(['3.5', '1', '5']);
    expect(words(element.querySelector('.keyline li:last-child'))).toBe(
      'Bars run from 1 to 5.',
    );
  });

  it('names the group inside each cell, for the frame in which the column heads are not drawn', () => {
    const element = part(BEN_REPORT);

    expect(wordsOf(element, 'tbody tr:first-child .lab')).toEqual([
      'Self',
      'Manager',
      'Peers',
      'Direct reports',
    ]);
  });

  it('section 8: a shown group with no released rating in a category carries the notice for a question', () => {
    const combined = BEN_REPORT.combined as CombinedFigures;
    const [category] = combined.categories;
    const element = render(ByRaterGroupComponent, {
      block: laidOut(BEN_REPORT, 'BY_RATER_GROUP'),
      report: BEN_REPORT,
      combined: {
        ...combined,
        categories: [
          {
            ...category,
            groups: category.groups.map((figure) =>
              figure.raterGroupType === 'PEER'
                ? {
                    raterGroupType: 'PEER',
                    outcome: 'WITHHELD',
                    reason: 'TOO_FEW_ANSWERS',
                    minimum: 3,
                  }
                : figure,
            ),
          },
        ],
      },
    });

    expect(rows(element)[0][3]).toBe(
      'Not shown Fewer than three peers answered this question.',
    );
  });
});
