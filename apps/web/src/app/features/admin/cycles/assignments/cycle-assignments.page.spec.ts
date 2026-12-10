import { By } from '@angular/platform-browser';
import type { CycleDetail, ReviewSessionId } from '@orbit360/contract';
import { type Observable, Subject, of, throwError } from 'rxjs';
import { NoAnswer } from '../../../../core/api/api-failure';
import { PersonPickerComponent } from '../../../../shared/ui/people/person-picker.component';
import {
  AISHA,
  BEN,
  CHET,
  CYCLE,
  FARAH,
  IMRAN,
  KUMAR,
  aCycle,
  aPage,
  aRatee,
  aRefusal,
  allSaid,
  anActiveCycle,
  anAssignment,
  control,
  dialogsOpenAndClose,
  openDialog,
  said,
  visit,
} from '../cycle.testing';
import { CyclesApi } from '../cycles.api';
import { CYCLE_ROUTES } from '../cycles.routes';
import { PeopleApi } from '../../users/people.api';
import { drawnTogether } from './cycle-assignments.page';

const ROUTES = [{ path: 'admin/cycles', children: CYCLE_ROUTES }];

const SELF = anAssignment(AISHA, AISHA, 'SELF');
const MANAGER = anAssignment(FARAH, AISHA, 'MANAGER', { status: 'IN_PROGRESS' });
const PEER = anAssignment(IMRAN, AISHA, 'PEER', { status: 'SUBMITTED' });
const ROWS = [SELF, MANAGER, PEER];
const DRAFT = aCycle({ rateeCount: 1, assignmentCount: 3 });

const GENERATED = {
  groups: [
    { raterGroupType: 'SELF', addedCount: 1, removedCount: 0, unchangedCount: 0 },
    { raterGroupType: 'MANAGER', addedCount: 1, removedCount: 0, unchangedCount: 0 },
    { raterGroupType: 'PEER', addedCount: 0, removedCount: 0, unchangedCount: 0 },
    { raterGroupType: 'DIRECT_REPORT', addedCount: 4, removedCount: 0, unchangedCount: 0 },
  ],
  rateesWithoutManagerCount: 0,
  invalidAssignments: [],
};

async function open(
  cycle: CycleDetail = DRAFT,
  assignments: Observable<unknown> = of(aPage(ROWS)),
) {
  const api = {
    read: vi.fn(() => of(cycle)),
    assignments: vi.fn(() => assignments),
    ratees: vi.fn(() => of(aPage([aRatee(AISHA, FARAH, [1, 1, 1, 0])]))),
    generateAssignments: vi.fn((): Observable<unknown> => of(GENERATED)),
    addAssignment: vi.fn((): Observable<unknown> =>
      of(anAssignment(IMRAN, AISHA, 'PEER')),
    ),
    removeAssignment: vi.fn((): Observable<unknown> => of(undefined)),
  };
  const directory = { list: vi.fn(() => of(aPage([IMRAN]))) };
  const view = await visit(`/admin/cycles/${CYCLE}/assignments`, ROUTES, [
    { provide: CyclesApi, useValue: api },
    { provide: PeopleApi, useValue: directory },
  ]);
  /** Opens "Add an assignment" and fills it in, as its controls would. */
  const fillIn = async (reviewee: string, reviewer: unknown) => {
    control(view.page, 'Add assignment').click();
    await view.settle();
    const dialog = openDialog(view.page)!;
    const select = dialog.querySelector<HTMLSelectElement>('select')!;
    select.value = reviewee;
    select.dispatchEvent(new Event('change'));
    const picker = view.harness.fixture.debugElement.query(
      By.directive(PersonPickerComponent),
    ).componentInstance as PersonPickerComponent;
    picker.selected.set(reviewer ? [reviewer as never] : []);
    await view.settle();
    return dialog;
  };
  const confirm = async (name: string) => {
    control(openDialog(view.page)!, name).click();
    await view.settle();
  };
  return { ...view, api, directory, fillIn, confirm };
}

describe('CycleAssignmentsPage', () => {
  beforeEach(dialogsOpenAndClose);

  it('gives each row both people by display name, the rater group by its label and the status in words, and no identifier', async () => {
    const { page, api } = await open();

    expect(said(page.querySelector('h1'))).toBe('Assignments');
    // The header's facts count them; no lede says it again.
    expect(page.querySelector('.lede')).toBeNull();
    expect(said(page.querySelector('.facts'))).toContain('3 assignments');
    expect(api.assignments).toHaveBeenCalledWith(CYCLE, { page: 1 });
    expect(allSaid(page, 'thead th')).toEqual([
      'Reviewee',
      'Reviewer',
      'Rater group',
      'Status',
      'Remove',
    ]);
    const rows = Array.from(page.querySelectorAll('tbody tr')).map((row) =>
      allSaid(row, 'td').slice(0, 3),
    );
    expect(rows).toEqual([
      ['Aisha Redfern', 'Self', 'Not started'],
      ['Farah Inglis', 'Manager', 'In progress'],
      ['Imran Hartwell', 'Peers', 'Submitted'],
    ]);
    const words = said(page.querySelector('tbody'));
    for (const stored of ['PENDING', 'IN_PROGRESS', 'SUBMITTED', 'PEER', SELF.id, AISHA.id]) {
      expect(words).not.toContain(stored);
    }
    // Each status is a shape and a word.
    expect(page.querySelectorAll('tbody app-status app-icon')).toHaveLength(3);
  });

  it('names each row action with the row, and marks a deactivated person in words', async () => {
    const { page } = await open(DRAFT, of(aPage([anAssignment(KUMAR, AISHA, 'PEER')])));

    expect(said(page.querySelector('tbody button'))).toBe(
      "Remove Kumar Penhale's feedback on Aisha Redfern",
    );
    expect(said(page.querySelector('tbody td .mark'))).toBe('Deactivated');
  });

  it('offers "Generate assignments" with no assignment yet, and the result stays on the page and is announced', async () => {
    const { page, api, settle } = await open(
      aCycle({ rateeCount: 1 }),
      of(aPage([])),
    );

    expect(allSaid(page, 'app-empty-state p')).toEqual([
      'No assignments yet',
      'Generate them from the reviewees and the reporting line, then add peers.',
    ]);
    api.assignments.mockReturnValue(of(aPage(ROWS)));
    control(page.querySelector('.actions')!, 'Generate assignments').click();
    await settle();

    expect(api.generateAssignments).toHaveBeenCalledWith(CYCLE);
    const result = page.querySelector('app-generation-result');
    expect(said(result)).toBe(
      '6 assignments added: 1 self, 1 manager, 4 direct reports.',
    );
    expect(result?.getAttribute('role')).toBe('status');
    // The list and the cycle's counts are read again.
    expect(page.querySelectorAll('tbody tr')).toHaveLength(3);
    expect(api.read).toHaveBeenCalledTimes(2);
  });

  it('with no reviewee offers no generation, and leads to Reviewees instead', async () => {
    const { page } = await open(aCycle(), of(aPage([])));

    expect(page.querySelector('.actions button, app-empty-state button')).toBeNull();
    expect(
      page.querySelector('app-empty-state a')?.getAttribute('href'),
    ).toBe(`/admin/cycles/${CYCLE}/reviewees`);
    expect(said(page.querySelector('.roster .note'))).toBe(
      'Choose reviewees first.',
    );
    expect(control(page.querySelector('.actions')!, 'Go to reviewees').getAttribute('href')).toBe(
      `/admin/cycles/${CYCLE}/reviewees`,
    );
  });

  it('a generation that is refused says why beside the control, and the cycle is read again', async () => {
    const { page, api, settle } = await open();
    api.generateAssignments.mockReturnValue(
      throwError(() => aRefusal('CYCLE_NOT_DRAFT', { status: 'ACTIVE' })),
    );
    api.read.mockReturnValue(of(anActiveCycle()));

    control(page.querySelector('.actions')!, 'Generate assignments').click();
    await settle();

    expect(said(page.querySelector('.actions .alert-title'))).toBe(
      'This cycle is now active, so it cannot be changed.',
    );
    expect(page.querySelector('.actions button')).toBeNull();
  });

  it('adds a peer: the reviewee from the cycle\'s list, the reviewer from the directory, the rater group peers first', async () => {
    const { page, api, fillIn, confirm } = await open();

    const dialog = await fillIn(AISHA.id, IMRAN);
    expect(said(dialog.querySelector('h2'))).toBe('Add assignment');
    expect(api.ratees).toHaveBeenCalledWith(CYCLE, { page: 1, pageSize: 100 });
    // each reviewee with the Division alone, never the username.
    expect(allSaid(dialog, 'select')[0]).toContain('Aisha Redfern, DELIVERY');
    expect(allSaid(dialog, 'select')[0]).not.toContain('aisha.redfern');
    expect(allSaid(dialog.querySelectorAll('select')[1], 'option')).toEqual([
      'Peers',
      'Self',
      'Manager',
      'Direct reports',
    ]);
    await confirm('Add assignment');

    expect(api.addAssignment).toHaveBeenCalledWith(CYCLE, {
      raterId: IMRAN.id,
      rateeId: AISHA.id,
      raterGroupType: 'PEER',
    });
    expect(openDialog(page)).toBeNull();
    expect(said(page.querySelector('.actions [role="status"]'))).toBe(
      "Assignment added: Imran Hartwell's feedback on Aisha Redfern, Peers.",
    );
    expect(api.assignments).toHaveBeenCalledTimes(2);
  });

  it('asks for a reviewee and a reviewer before anything is sent', async () => {
    const { api, fillIn, confirm } = await open();

    const dialog = await fillIn('', null);
    await confirm('Add assignment');

    expect(api.addAssignment).not.toHaveBeenCalled();
    expect(allSaid(dialog, '.field-error')).toEqual([
      'Choose a reviewee.',
      'Choose a reviewer.',
    ]);
  });

  it.each([
    [
      '',
      aRefusal('ASSIGNMENT_ALREADY_EXISTS', { assignmentId: PEER.id, raterGroupType: 'PEER' }),
      'Imran Hartwell already has an assignment for Aisha Redfern in Peers.',
    ],
    [
      '',
      aRefusal('ASSIGNMENT_SELF_RULE_BROKEN', undefined, 400),
      'A person cannot be their own peer.',
    ],
    [
      '',
      aRefusal('ASSIGNMENT_RELATIONSHIP_NOT_HELD', { recordedRaterGroupType: 'MANAGER' }, 400),
      "Imran Hartwell is Aisha Redfern's manager and gives feedback as their manager.",
    ],
  ])('%s shows the refusal\'s own sentence in the dialog, which stays open', async (_scenario, refusal, sentence) => {
    const { page, api, fillIn, confirm } = await open();
    api.addAssignment.mockReturnValue(throwError(() => refusal));

    await fillIn(AISHA.id, IMRAN);
    await confirm('Add assignment');

    const dialog = openDialog(page)!;
    expect(said(dialog.querySelector('.alert-title'))).toBe(sentence);
    expect(dialog.querySelector<HTMLSelectElement>('select')?.value).toBe(AISHA.id);
  });

  it('removal asks first, saying whose feedback on whom goes; "Keep it" changes nothing', async () => {
    const { page, api, settle } = await open();

    page.querySelectorAll<HTMLButtonElement>('tbody button')[2].click();
    await settle();
    const dialog = openDialog(page)!;
    expect(said(dialog.querySelector('h2'))).toBe('Remove this assignment?');
    expect(said(dialog.querySelector('p'))).toBe(
      "Imran Hartwell's feedback on Aisha Redfern will be removed from this cycle.",
    );
    expect(said(dialog.querySelector('.btn.danger'))).toBe('Remove assignment');

    control(dialog, 'Keep it').click();
    await settle();

    expect(openDialog(page)).toBeNull();
    expect(api.removeAssignment).not.toHaveBeenCalled();
  });

  it('a confirmed removal names the cycle and the assignment together, says so, and puts focus on the next row', async () => {
    const { page, api, settle } = await open();

    page.querySelectorAll<HTMLButtonElement>('tbody button')[1].click();
    await settle();
    api.assignments.mockReturnValue(of(aPage([SELF, PEER])));
    control(openDialog(page)!, 'Remove assignment').click();
    await settle();
    await settle();

    expect(api.removeAssignment).toHaveBeenCalledWith(CYCLE, MANAGER.id);
    expect(said(page.querySelector('.actions [role="status"]'))).toBe(
      "Assignment removed: Farah Inglis's feedback on Aisha Redfern.",
    );
    expect(page.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(said(document.activeElement)).toBe(
      "Remove Imran Hartwell's feedback on Aisha Redfern",
    );
  });

  it('when the last row is removed, focus goes to the page\'s heading', async () => {
    const { page, api, settle } = await open(DRAFT, of(aPage([PEER])));

    page.querySelector<HTMLButtonElement>('tbody button')?.click();
    await settle();
    api.assignments.mockReturnValue(of(aPage([])));
    control(openDialog(page)!, 'Remove assignment').click();
    await settle();
    await settle();

    expect(document.activeElement).toBe(page.querySelector('h1'));
  });

  it('an assignment a colleague removed first is said to be gone already, and the list is read again', async () => {
    const { page, api, settle } = await open();
    api.removeAssignment.mockReturnValue(
      throwError(() => aRefusal('NOT_FOUND', undefined, 404)),
    );

    page.querySelector<HTMLButtonElement>('tbody button')?.click();
    await settle();
    control(openDialog(page)!, 'Remove assignment').click();
    await settle();

    expect(openDialog(page)).toBeNull();
    expect(said(page.querySelector('.actions [role="status"]'))).toBe(
      'This assignment was already removed.',
    );
    expect(api.assignments).toHaveBeenCalledTimes(2);
  });

  it('a cycle that is not a draft shows the rows read-only, with no control that adds, removes or generates', async () => {
    const { page } = await open(anActiveCycle());

    expect(page.querySelectorAll('tbody tr')).toHaveLength(3);
    // The filters are the only buttons: none adds, removes or generates.
    expect(
      page.querySelector('.actions button, tbody button, app-add-assignment-dialog, app-dialog'),
    ).toBeNull();
    expect(said(page.querySelector('.roster .note'))).toBe(
      'Assignments can be changed only in a draft.',
    );
    expect(allSaid(page, 'thead th')).toHaveLength(4);
  });

  it('shows exactly one of loading, rows, the empty state and the failed state', async () => {
    const loading = await open(DRAFT, new Subject());
    expect(loading.page.querySelectorAll('tbody .skel').length).toBeGreaterThan(0);
    expect(loading.page.querySelector('app-empty-state, app-cycle-failed')).toBeNull();

    const failed = await open(DRAFT, throwError(() => new NoAnswer()));
    expect(said(failed.page.querySelector('.alert-title'))).toBe(
      'Assignments could not be loaded.',
    );
    expect(failed.page.querySelector('table, app-empty-state')).toBeNull();
    failed.api.assignments.mockReturnValue(of(aPage(ROWS)));
    control(failed.page, 'Try again').click();
    await failed.settle();
    expect(failed.page.querySelectorAll('tbody tr')).toHaveLength(3);
  });

  it('draws a reviewer\'s rows of one review session together, and leaves the server\'s order alone where there is none', () => {
    const session = 's-1' as ReviewSessionId;
    const onBen = anAssignment(AISHA, BEN, 'MANAGER', { reviewSessionId: session });
    const onChen = anAssignment(AISHA, CHET, 'MANAGER', { reviewSessionId: session });
    const between = anAssignment(BEN, BEN, 'SELF');

    expect(drawnTogether([onBen, between, onChen])).toEqual([onBen, onChen, between]);
    expect(drawnTogether(ROWS)).toEqual(ROWS);
  });
});
