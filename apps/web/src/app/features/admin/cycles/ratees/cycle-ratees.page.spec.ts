import { By } from '@angular/platform-browser';
import type { CycleDetail, OrgStructure } from '@orbit360/contract';
import { type Observable, Subject, of, throwError } from 'rxjs';
import { NoAnswer } from '../../../../core/api/api-failure';
import { withStructure } from '../../../../core/site/site.testing';
import { PersonPickerComponent } from '../../../../shared/ui/people/person-picker.component';
import {
  AISHA,
  BEN,
  CHET,
  CYCLE,
  DELIVERY,
  FARAH,
  HRD,
  KUMAR,
  LEVEL,
  PLANNING,
  aCycle,
  aPage,
  aRatee,
  aRefusal,
  anAssignment,
  allSaid,
  anActiveCycle,
  control,
  dialogsOpenAndClose,
  openDialog,
  said,
  visit,
} from '../cycle.testing';
import { CyclesApi } from '../cycles.api';
import { CYCLE_ROUTES } from '../cycles.routes';
import { PeopleApi } from '../../users/people.api';

/** One level, written beside a name. */
const STRUCTURE: OrgStructure = {
  levels: [{ id: LEVEL, singular: 'Division', plural: 'Divisions' }],
  nameLevelId: LEVEL,
  editCounter: 1,
};

const ROUTES = [{ path: 'admin/cycles', children: CYCLE_ROUTES }];

// Aisha has three peers and four direct reports; Ben two direct reports and no peer.
const ROWS = [aRatee(AISHA, FARAH, [1, 1, 3, 4]), aRatee(BEN, AISHA, [1, 1, 0, 2])];

async function open(
  cycle: CycleDetail = aCycle({ rateeCount: 2 }),
  ratees: Observable<unknown> = of(aPage(ROWS)),
  url = `/admin/cycles/${CYCLE}/reviewees`,
  structure: OrgStructure = STRUCTURE,
) {
  const api = {
    read: vi.fn(() => of(cycle)),
    ratees: vi.fn(() => ratees),
    addRatees: vi.fn((): Observable<unknown> =>
      of({ addedCount: 2, alreadyOnListCount: 0 }),
    ),
    assignments: vi.fn((): Observable<unknown> =>
      of(
        aPage([
          anAssignment(BEN, BEN, 'SELF', { status: 'SUBMITTED' }),
          anAssignment(AISHA, BEN, 'MANAGER'),
          anAssignment(CHET, BEN, 'DIRECT_REPORT', { status: 'SUBMITTED' }),
          anAssignment(KUMAR, BEN, 'DIRECT_REPORT'),
        ]),
      ),
    ),
  };
  const directory = {
    list: vi.fn(() => of(aPage([AISHA, CHET]))),
    overview: vi.fn(() =>
      of({
        totalCount: 7,
        deactivatedCount: 1,
        units: [DELIVERY, HRD, PLANNING].map((unit) => ({
          ...unit,
          parentId: null,
        })),
        creatableRoles: [],
      }),
    ),
  };
  const view = await visit(url, ROUTES, [
    { provide: CyclesApi, useValue: api },
    { provide: PeopleApi, useValue: directory },
    withStructure(structure),
  ]);
  /** Opens "Add reviewees" and chooses the people given, as the picker would. */
  const choose = async (...chosen: readonly unknown[]) => {
    control(view.page, 'Add reviewees').click();
    await view.settle();
    const picker = view.harness.fixture.debugElement.query(
      By.directive(PersonPickerComponent),
    ).componentInstance as PersonPickerComponent;
    picker.selected.set(chosen as []);
    await view.settle();
    return picker;
  };
  const confirm = async () => {
    control(openDialog(view.page)!, 'Add reviewees').click();
    await view.settle();
  };
  return { ...view, api, directory, choose, confirm };
}

describe('CycleRateesPage', () => {
  beforeEach(dialogsOpenAndClose);

  it('lists each reviewee by display name with the Division alone and the manager, and counts them', async () => {
    const { page, api } = await open();

    expect(said(page.querySelector('h1'))).toBe('Reviewees');
    // The header's facts count them; no lede says it again.
    expect(page.querySelector('.lede')).toBeNull();
    expect(said(page.querySelector('.facts'))).toContain('2 reviewees');
    expect(api.ratees).toHaveBeenCalledWith(CYCLE, { page: 1 });
    expect(allSaid(page, 'thead th')).toEqual([
      'Reviewee',
      'Reports to',
      'Self',
      'Manager',
      'Peers',
      'Direct reports',
      'Assignments',
    ]);
    const first = page.querySelector('tbody tr');
    // The Division alone beneath the name: never the username.
    expect(said(first?.querySelector('.name .about'))).toBe('DELIVERY');
    expect(said(first?.querySelector('.name .about'))).not.toContain(AISHA.username);
    expect(said(first?.querySelector('td'))).toBe('Farah Inglis');
  });

  it('writes a Division whose name and code differ by its code alone (as the organisation list writes it), and a deactivated reviewee in words', async () => {
    const { page } = await open(
      aCycle({ rateeCount: 2 }),
      of(aPage([aRatee(FARAH, null, [1, 0, 0, 0]), aRatee(KUMAR, null, [1, 0, 0, 0])])),
    );

    expect(allSaid(page, 'tbody .name .about')).toEqual([
      'HRD',
      'FIN, Deactivated',
    ]);
  });

  it('narrows the reviewees to one Division, chosen from every Division of the directory', async () => {
    const { page, api, directory, settle } = await open();

    expect(directory.overview).toHaveBeenCalled();
    const select = page.querySelector<HTMLSelectElement>('.toolbar select')!;
    expect(said(page.querySelector(`label[for="${select.id}"]`))).toBe('Division');
    // A retired Division is still on the people who hold it, so it can still be chosen here, marked.
    expect(Array.from(select.options, said)).toEqual([
      'All Divisions',
      'DELIVERY',
      'Human Resources',
      'Planning, retired',
    ]);

    select.value = HRD.id;
    select.dispatchEvent(new Event('change'));
    await settle();

    expect(api.ratees).toHaveBeenLastCalledWith(CYCLE, { page: 1, unitId: HRD.id });
    select.value = '';
    select.dispatchEvent(new Event('change'));
    await settle();
    expect(api.ratees).toHaveBeenLastCalledWith(CYCLE, { page: 1 });
  });

  it('reads the Division from the address, and says when nobody of it is a reviewee', async () => {
    const { page, api, settle } = await open(
      aCycle({ rateeCount: 2 }),
      of(aPage([])),
      `/admin/cycles/${CYCLE}/reviewees?unit=${HRD.id}`,
    );

    expect(api.ratees).toHaveBeenCalledWith(CYCLE, { page: 1, unitId: HRD.id });
    expect(page.querySelector<HTMLSelectElement>('.toolbar select')?.value).toBe(HRD.id);
    expect(allSaid(page, 'app-empty-state p')).toEqual([
      'No reviewees in this Division',
    ]);

    api.ratees.mockReturnValue(of(aPage(ROWS)));
    control(page.querySelector('app-empty-state')!, 'Clear the filters').click();
    await settle();
    expect(api.ratees).toHaveBeenLastCalledWith(CYCLE, { page: 1 });
    expect(page.querySelectorAll('tbody tr')).toHaveLength(2);
  });

  it('shows the reviewers of each rater group, marks in words a group that can never be shown, and says "nobody" for none', async () => {
    const { page } = await open();

    const [aisha, ben] = Array.from(page.querySelectorAll('tbody tr')).map((row) =>
      allSaid(row, 'td'),
    );
    expect(aisha).toEqual(['Farah Inglis', '1', '1', '3', '4', '9']);
    expect(ben).toEqual(['Aisha Redfern', '1', '1', 'Nobody', '2 of 3 needed', '4']);
    // The mark is a coverage cell with a lock and words, on Ben's direct reports alone.
    const marks = page.querySelectorAll('tbody td .cov.under');
    expect(marks).toHaveLength(1);
    expect(marks[0].querySelector('app-icon')).not.toBeNull();
    // On a phone the line under the name says what the hidden columns said.
    expect(said(page.querySelectorAll('tbody .sub')[1])).toBe(
      'Reports to: Aisha Redfern, Self: 1, Manager: 1, Peers: Nobody, Direct reports: 2 of 3 needed',
    );
  });

  it('the search of "Add reviewees" asks the directory, which is narrowed to active people', async () => {
    const { page, directory, choose } = await open();

    await choose();
    const box = openDialog(page)!.querySelector<HTMLInputElement>('input[type="search"]')!;
    box.value = 'Aisha';
    box.dispatchEvent(new Event('input'));
    await new Promise((resolve) => setTimeout(resolve, 320));

    expect(directory.list).toHaveBeenCalledWith({
      search: 'Aisha',
      status: 'ACTIVE',
    });
    expect(said(openDialog(page)!.querySelector('h2'))).toBe(
      'Add reviewees',
    );
  });

  it('adding two people sends them at once and says "2 reviewees added" beside the control', async () => {
    const { page, api, choose, confirm } = await open();

    await choose(AISHA, BEN);
    await confirm();

    expect(api.addRatees).toHaveBeenCalledWith(CYCLE, {
      userIds: [AISHA.id, BEN.id],
    });
    expect(openDialog(page)).toBeNull();
    expect(said(page.querySelector('.actions [role="status"]'))).toBe('2 reviewees added.');
    // The list and the cycle's counts are read again.
    expect(api.ratees).toHaveBeenCalledTimes(2);
    expect(api.read).toHaveBeenCalledTimes(2);
  });

  it('says when one of them was already on the list', async () => {
    const { page, api, choose, confirm } = await open();
    api.addRatees.mockReturnValue(of({ addedCount: 1, alreadyOnListCount: 1 }));

    await choose(AISHA, CHET);
    await confirm();

    expect(said(page.querySelector('.actions [role="status"]'))).toBe(
      '1 added. 1 already on the list.',
    );
  });

  it('asks for at least one person before anything is sent', async () => {
    const { page, api, choose, confirm } = await open();

    await choose();
    await confirm();

    expect(api.addRatees).not.toHaveBeenCalled();
    expect(said(openDialog(page)!.querySelector('.field-error'))).toBe(
      'Choose at least one person.',
    );
  });

  it('names the people who can no longer be chosen, takes them out and keeps the rest selected', async () => {
    const { page, api, choose, confirm } = await open();
    api.addRatees.mockReturnValue(
      throwError(() =>
        aRefusal(
          'CYCLE_PERSON_NOT_AVAILABLE',
          { notFoundUserIds: [], deactivatedUserIds: [KUMAR.id] },
          400,
        ),
      ),
    );

    const picker = await choose(AISHA, KUMAR);
    await confirm();

    const dialog = openDialog(page)!;
    expect(allSaid(dialog, '[role="alert"] p')).toEqual([
      'Kumar Penhale can no longer be chosen.',
      'They are removed from your selection. Add the rest again.',
    ]);
    expect(picker.selected()).toEqual([AISHA]);
  });

  it('a refusal which says the cycle is no longer a draft closes the dialog, reads the cycle again and says why', async () => {
    const { page, api, choose, confirm, settle } = await open();
    api.addRatees.mockReturnValue(
      throwError(() => aRefusal('CYCLE_NOT_DRAFT', { status: 'ACTIVE' })),
    );
    api.read.mockReturnValue(of(anActiveCycle({ rateeCount: 2 })));

    await choose(AISHA);
    await confirm();
    await settle();

    expect(openDialog(page)).toBeNull();
    expect(said(page.querySelector('.actions .alert-title'))).toBe(
      'This cycle is now active, so it cannot be changed.',
    );
    expect(page.querySelector('.actions button')).toBeNull();
  });

  it('a cycle that is not a draft shows no control that adds, and says why', async () => {
    const { page } = await open(anActiveCycle({ rateeCount: 2 }));

    expect(page.querySelector('button.primary, app-add-ratees-dialog')).toBeNull();
    expect(said(page.querySelector('.roster .note'))).toBe(
      'Reviewees can be changed only in a draft.',
    );
    expect(page.querySelectorAll('tbody tr')).toHaveLength(2);
  });

  it('shows exactly one of loading, rows, the empty state and the failed state', async () => {
    const loading = await open(aCycle(), new Subject());
    expect(loading.page.querySelectorAll('tbody .skel').length).toBeGreaterThan(0);
    expect(loading.page.querySelector('app-empty-state, app-cycle-failed')).toBeNull();

    const empty = await open(aCycle(), of(aPage([])));
    expect(allSaid(empty.page, 'app-empty-state p')).toEqual([
      'No reviewees yet',
    ]);
    expect(empty.page.querySelector('.lede')).toBeNull();
    expect(control(empty.page.querySelector('app-empty-state')!, 'Add reviewees')).not.toBeNull();
    // Offered once, as the empty state's action, and not also in the header.
    expect(
      Array.from(empty.page.querySelectorAll('button')).filter(
        (button) =>
          button.textContent?.trim() === 'Add reviewees' &&
          !button.closest('app-add-ratees-dialog'),
      ),
    ).toHaveLength(1);
    expect(empty.page.querySelector('table')).toBeNull();

    const failed = await open(aCycle(), throwError(() => new NoAnswer()));
    expect(said(failed.page.querySelector('.alert-title'))).toBe(
      'Reviewees could not be loaded.',
    );
    expect(failed.page.querySelector('table, app-empty-state')).toBeNull();
    failed.api.ratees.mockReturnValue(of(aPage(ROWS)));
    control(failed.page, 'Try again').click();
    await failed.settle();
    expect(failed.page.querySelectorAll('tbody tr')).toHaveLength(2);
  });

  it('opens the detail of a reviewee beside the table: the Division, each group with its reviewers, and direct reports as counts only', async () => {
    const { page, api, settle } = await open();

    control(page, 'Ben Thorne').click();
    await settle();

    expect(api.assignments).toHaveBeenCalledWith(CYCLE, {
      rateeId: BEN.id,
      pageSize: 100,
    });
    const panel = page.querySelector('app-reviewee-panel')!;
    expect(said(panel.querySelector('.who .unit'))).toBe('DELIVERY');
    expect(said(panel.querySelector('.who app-status'))).toBe(
      'Direct reports: not shown',
    );
    const blocks = allSaid(panel, '.grp-block');
    expect(blocks[0]).toContain('Ben Thorne');
    expect(blocks[0]).toContain('Submitted');
    expect(blocks[1]).toContain('Aisha Redfern');
    expect(blocks[1]).toContain('Not started');
    // Direct reports are counted, never named.
    // The reviewee by their whole display name, never a guess at a first name.
    expect(blocks[3]).toContain(
      '2 assigned, 1 submitted. Shown to Ben Thorne only as a group.',
    );
    expect(blocks[3]).not.toContain('Chet Wilder');
    expect(blocks[3]).toContain('Only 2 direct reports are assigned, below the minimum.');
  });
});
