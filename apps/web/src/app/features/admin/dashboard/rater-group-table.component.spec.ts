import { anActiveView } from './home.testing';
import { RaterGroupTableComponent } from './rater-group-table.component';
import { allSaid, render, said } from './render.testing';

function draw(view = anActiveView()) {
  const root = render(RaterGroupTableComponent, { view })
    .nativeElement as HTMLElement;
  return {
    root,
    rows: () =>
      Array.from(root.querySelectorAll('tbody tr, tfoot tr'), (row) =>
        allSaid(row, 'th, td'),
      ),
  };
}

describe('RaterGroupTableComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('has one row for each rater group in the fixed order, then all responses, with every figure as sent', () => {
    expect(draw().rows()).toEqual([
      ['Self', '97 of 124', '9', '18', '27', '78%'],
      ['Manager', '88 of 124', '12', '24', '36', '71%'],
      ['Peers', '301 of 496', '71', '124', '195', '61%'],
      ['Direct reports', '118 of 212', '33', '61', '94', '56%'],
      ['All responses', '604 of 956', '125', '227', '352', '63%'],
    ]);
  });

  it('names its columns in the words of the design', () => {
    expect(allSaid(draw().root, 'thead th')).toEqual([
      'Rater group',
      'Submitted',
      'In progress',
      'Not started',
      'Outstanding',
      'Complete',
    ]);
  });

  it('has no row for a group the cycle does not use', () => {
    const view = anActiveView();
    const withoutPeers = {
      ...view,
      byRaterGroup: view.byRaterGroup.filter(
        (group) => group.raterGroupType !== 'PEER',
      ),
    };

    expect(
      draw(withoutPeers)
        .rows()
        .map(([name]) => name),
    ).toEqual(['Self', 'Manager', 'Direct reports', 'All responses']);
  });

  it('shows 99% for 955 of 956 because the answer says 99, and rounds nothing itself', () => {
    const view = anActiveView();
    const nearlyAll = {
      ...view,
      completion: {
        ...view.completion,
        submittedCount: 955,
        inProgressCount: 1,
        notStartedCount: 0,
        outstandingCount: 1,
        percentComplete: 99,
      },
    };

    expect(draw(nearlyAll).rows().at(-1)?.at(-1)).toBe('99%');
  });

  it('every bar has a text alternative that states what it draws', () => {
    const labels = Array.from(
      draw().root.querySelectorAll('.meter[role="img"]'),
      (bar) => bar.getAttribute('aria-label'),
    );

    expect(labels).toEqual([
      'Self: 97 of 124 submitted, 9 in progress.',
      'Manager: 88 of 124 submitted, 12 in progress.',
      'Peers: 301 of 496 submitted, 71 in progress.',
      'Direct reports: 118 of 212 submitted, 33 in progress.',
      'All responses: 604 of 956 submitted, 125 in progress.',
    ]);
  });

  it('tells submitted, in progress and not started apart by fill, hatch and outline, named in a key', () => {
    const { root } = draw();

    expect(allSaid(root, '.key li')).toEqual([
      'Submitted',
      'In progress',
      'Not started',
    ]);
    expect(
      Array.from(root.querySelectorAll('.key i'), (swatch) => swatch.className),
    ).toEqual(['done', 'part', 'none']);
    expect(root.querySelectorAll('tbody .meter > i.part')).toHaveLength(4);
  });

  it('draws no bar and no percentage for a group with no assignments: there is no rate', () => {
    const view = anActiveView();
    const empty = {
      ...view,
      byRaterGroup: [
        {
          raterGroupType: 'SELF' as const,
          totalCount: 0,
          submittedCount: 0,
          inProgressCount: 0,
          notStartedCount: 0,
          outstandingCount: 0,
          percentComplete: null,
        },
      ],
    };
    const { root, rows } = draw(empty);

    expect(rows()[0]).toEqual(['Self', '0 of 0', '0', '0', '0', '']);
    expect(root.querySelectorAll('tbody .meter')).toHaveLength(0);
  });

  it('names the table for assistive technology', () => {
    expect(said(draw().root.querySelector('caption'))).toBe(
      'Outstanding by rater group',
    );
  });
});
