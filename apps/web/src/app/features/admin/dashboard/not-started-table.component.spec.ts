import { anActiveView, everythingIn } from './home.testing';
import { NotStartedTableComponent } from './not-started-table.component';
import { allSaid, render, said } from './render.testing';

function draw(view = anActiveView()) {
  return render(NotStartedTableComponent, { view })
    .nativeElement as HTMLElement;
}

describe('NotStartedTableComponent', () => {
  afterEach(() => document.body.replaceChildren());

  it('lists the six the server sent, in its order, each with the Division, manager and the number of surveys', () => {
    const rows = Array.from(draw().querySelectorAll('tbody tr'), (row) => [
      said(row.querySelector('th .nm')),
      ...allSaid(row, 'td').slice(0, 3),
    ]);

    expect(rows).toEqual([
      ['Victor Marlow', 'DELIVERY', 'Dr Lev Hale Sorrel', '6'],
      ['Gil Kade Xavier', 'HRD', 'Dr Oda Bea Linden', '5'],
      ['Dana Kestrel', 'HRD', 'Dr Oda Bea Linden', '5'],
      ['Sable Amity Rowan', 'FIN', 'Tam Bram Keel', '4'],
      ['Ada Yarrow', 'ENG', 'Dr Farah Inglis', '4'],
      ['Cleo Mae Finch', 'DELIVERY', 'Marcus Tobias Jude Wren', '3'],
    ]);
  });

  it('heads its columns Name, Division, Manager and Assignments not started', () => {
    expect(allSaid(draw(), 'thead th')).toEqual([
      'Name',
      'Division',
      'Manager',
      'Assignments not started',
      'E-mail',
    ]);
  });

  it('says "Showing 6 of 58, most assignments first"', () => {
    expect(said(draw().querySelector('.tbl-count'))).toBe(
      'Showing 6 of 58, most assignments first',
    );
  });

  it('offers no way to the full list while that page is not built', () => {
    expect(draw().querySelector('app-table-foot a')).toBeNull();
  });

  it('each row’s control opens the administrator’s own mail program, addressed to that person, and is named "E-mail Victor Marlow"', () => {
    const link = draw().querySelector<HTMLAnchorElement>('tbody tr a');

    expect(said(link)).toBe('E-mail Victor Marlow');
    expect(link?.getAttribute('href')).toBe(
      'mailto:victor.marlow@example.org?subject=Orbit%3A%20Year-end%20360%20review%202026',
    );
  });

  it('the link names no reviewee and nothing about any assignment', () => {
    const hrefs = Array.from(draw().querySelectorAll('tbody a'), (a) =>
      decodeURIComponent(a.getAttribute('href') ?? ''),
    );

    for (const href of hrefs) {
      expect(href).toMatch(
        /^mailto:[^?]+\?subject=Orbit: Year-end 360 review 2026$/,
      );
    }
  });

  it('has no control or column that sends or records a reminder', () => {
    expect(said(draw())).not.toMatch(/remind/i);
  });

  it('marks a manager who has been deactivated, and says when there is none', () => {
    const view = anActiveView();
    const [first, second, ...rest] = view.notStarted;
    const changed = {
      ...view,
      notStarted: [
        {
          ...first,
          manager: first.manager && { ...first.manager, isActive: false },
        },
        { ...second, manager: null },
        ...rest,
      ],
    };

    const managers = Array.from(
      draw(changed).querySelectorAll('tbody tr'),
      (row) => said(row.querySelectorAll('td')[1]),
    );

    expect(managers.slice(0, 2)).toEqual([
      'Dr Lev Hale Sorrel (deactivated)',
      'No manager',
    ]);
  });

  it('says that everyone who can still respond has started, where people owe feedback and none is untouched', () => {
    const root = draw(
      anActiveView({ notStarted: [], owingNotStartedCount: 0 }),
    );

    expect(said(root)).toBe('Everyone has started.');
    expect(root.querySelector('table')).toBeNull();
  });

  it('says that nobody owes feedback where nobody does', () => {
    expect(said(draw(everythingIn()))).toBe('Nobody owes feedback.');
  });
});
