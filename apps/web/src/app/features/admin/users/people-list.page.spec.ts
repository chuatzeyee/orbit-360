import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NO_STRUCTURE } from '@orbit360/contract';
import type {
  OrgStructure,
  Page,
  PeopleDirectoryOverview,
  PersonListRequest,
  PersonSummary,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import { ApiFailure } from '../../../core/api/api-failure';
import { allSaid, said } from '../dashboard/render.testing';
import { PeopleApi } from './people.api';
import { PeopleListPage } from './people-list.page';
import { LIST } from './people-words';
import {
  AISHA,
  DELIVERY,
  KUMAR,
  LEGACY,
  PEOPLE,
  STRUCTURE,
  aPage,
  aSummary,
  anOverview,
  aRef,
  twenty,
} from './people.testing';
import { withStructure } from '../../../core/site/site.testing';

async function open(
  address = '/admin/users',
  structure: OrgStructure = STRUCTURE,
) {
  const lists: {
    request: PersonListRequest;
    answer: Subject<Page<PersonSummary>>;
  }[] = [];
  const overviews: Subject<PeopleDirectoryOverview>[] = [];
  const api = {
    list: (request: PersonListRequest) => {
      const answer = new Subject<Page<PersonSummary>>();
      lists.push({ request, answer });
      return answer;
    },
    overview: () => {
      const answer = new Subject<PeopleDirectoryOverview>();
      overviews.push(answer);
      return answer;
    },
  };
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'admin/users', component: PeopleListPage },
        { path: '**', children: [] },
      ]),
      { provide: PeopleApi, useValue: api },
      withStructure(structure),
    ],
  });
  const harness = await RouterTestingHarness.create(address);
  const root = harness.routeNativeElement as HTMLElement;
  document.body.appendChild(root);
  const router = TestBed.inject(Router);
  const settle = async () => {
    await harness.fixture.whenStable();
    harness.detectChanges();
  };
  return {
    root,
    lists,
    router,
    settle,
    address: () => router.url,
    async answer(page: Page<PersonSummary>, of = lists.length - 1) {
      lists[of].answer.next(page);
      await settle();
    },
    async fail(error: unknown) {
      lists.at(-1)?.answer.error(error);
      await settle();
    },
    async count(overview = anOverview()) {
      overviews.at(-1)?.next(overview);
      await settle();
    },
    /** Chooses an option of the select with that name, or a status chip, as a person does. */
    async choose(name: string, value: string) {
      if (name === 'status') {
        const word =
          LIST.statusChoices[value as keyof typeof LIST.statusChoices];
        const chip = Array.from(
          root.querySelectorAll<HTMLButtonElement>('button.fchip'),
        ).find((candidate) => said(candidate).startsWith(word));
        if (!chip) throw new Error(`no status chip ${value}`);
        chip.click();
        await settle();
        return;
      }
      const select = root.querySelector<HTMLSelectElement>(
        `select[name="${name}"]`,
      );
      if (!select) throw new Error(`no select named ${name}`);
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      await settle();
    },
    async search(text: string) {
      const box = root.querySelector<HTMLInputElement>('input[name="search"]');
      if (!box) throw new Error('no search field');
      box.value = text;
      root
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { cancelable: true }));
      await settle();
    },
    async press(name: string) {
      const control = Array.from(
        root.querySelectorAll<HTMLElement>('button, a'),
      ).find((candidate) => said(candidate) === name);
      if (!control) throw new Error(`no control named ${name}`);
      control.click();
      await settle();
    },
  };
}

const broken = new ApiFailure(
  500,
  'INTERNAL_ERROR',
  'Broken.',
  undefined,
  'req-9',
);

describe('PeopleListPage', () => {
  afterEach(() => document.body.replaceChildren());

  describe('what it shows', () => {
    it('opens with the page’s name and a lede that counts: "312 people, 4 deactivated"', async () => {
      const { root, count } = await open();

      await count();

      expect(said(root.querySelector('h1'))).toBe('People');
      expect(said(root.querySelector('.lede'))).toBe(
        '312 people, 4 deactivated',
      );
    });

    it('asks for the first page of active people by display name, and shows the 20 it is sent with the number that match', async () => {
      const { root, lists, answer } = await open();

      expect(lists.map(({ request }) => request)).toEqual([{ page: 1 }]);
      await answer(aPage(twenty(), 308));

      expect(root.querySelectorAll('tbody tr')).toHaveLength(20);
      expect(said(root.querySelector('.tbl-count'))).toBe('Showing 20 of 308');
      expect(said(root.querySelector('.tbl-page'))).toBe('Page 1 of 16');
    });

    it('every person can be reached by moving through the pages, which the address keeps', async () => {
      const { lists, answer, press, address } = await open();
      await answer(aPage(twenty(), 308));

      await press('Next page');

      expect(address()).toBe('/admin/users?page=2');
      expect(lists.at(-1)?.request).toEqual({ page: 2 });
    });

    it('each row shows the name with the e-mail address beneath, job title, entry of the organisation, role in words, manager and status in words', async () => {
      const { root, answer } = await open();

      await answer(aPage());

      expect(allSaid(root, 'thead th')).toEqual([
        'Name',
        'Job title',
        'Division',
        'Role',
        'Manager',
        'Status',
        'Open',
      ]);
      const [aisha, , chet] = Array.from(root.querySelectorAll('tbody tr'));
      expect(said(aisha.querySelector('.who'))).toBe(
        'AR Aisha Redfern aisha.redfern@example.org',
      );
      expect(allSaid(aisha, 'td').slice(0, 5)).toEqual([
        'Team lead',
        'DELIVERY',
        'Manager',
        'FI Dr Farah Inglis',
        'Active',
      ]);
      expect(allSaid(chet, 'td')[0]).toBe('None');
    });

    it('writes the entry beside a name by its code alone (as the organisation list writes it), and marks a retired one', async () => {
      const { root, answer } = await open();

      await answer(aPage());

      const divisions = Array.from(root.querySelectorAll('tbody tr'), (row) =>
        said(row.querySelectorAll('td')[1]),
      );
      expect(divisions).toEqual([
        'DELIVERY',
        'DELIVERY',
        'DELIVERY',
        'HRD',
        'None',
        'DELIVERY',
      ]);

      await answer(aPage([aSummary(KUMAR)]));
      expect(said(root.querySelector('tbody td.col-3'))).toBe(
        'LEG (retired)',
      );
    });

    it('shows each person by display name with a disc of initials, which skips a leading title', async () => {
      const { root, answer } = await open();

      await answer(aPage());

      expect(allSaid(root, 'tbody th app-avatar')).toEqual([
        'AR',
        'BT',
        'CL',
        'DN',
        'EW',
        'FI',
      ]);
      expect(root.querySelector('tbody img')).toBeNull();
    });

    it('marks a manager who has been deactivated, and says when a person has none', async () => {
      const { root, answer } = await open();

      await answer(aPage());

      const managers = Array.from(root.querySelectorAll('tbody tr'), (row) =>
        said(row.querySelectorAll('td')[3]),
      );
      expect(managers.slice(3, 5)).toEqual([
        'KP Kumar Penhale (deactivated)',
        'No manager',
      ]);
    });

    it('shows a deactivated person by name, with the status as a shape and the word "Deactivated"', async () => {
      const { root, answer } = await open('/admin/users?status=DEACTIVATED');

      await answer(
        aPage([aSummary(aRef(7, 'Kumar Penhale', LEGACY, false))]),
      );

      const status = root.querySelector('tbody app-status');
      expect(said(status)).toBe('Deactivated');
      expect(status?.querySelector('svg')).not.toBeNull();
    });

    it('has no control in a row that changes a role, or anything else: one action, "Open {name}"', async () => {
      const { root, answer } = await open();

      await answer(aPage());

      expect(
        root.querySelector('tbody select, tbody input, tbody button'),
      ).toBeNull();
      const actions = Array.from(root.querySelectorAll('tbody a'), (a) => [
        said(a),
        a.getAttribute('href'),
      ]);
      expect(actions[0]).toEqual([
        'Open Aisha Redfern',
        `/admin/users/${AISHA.id}`,
      ]);
      expect(actions).toHaveLength(PEOPLE.length);
    });

    it('has no control that deletes a person', async () => {
      const { root, answer } = await open();

      await answer(aPage());

      expect(allSaid(root, 'button, a').join(' ')).not.toMatch(
        /delete|remove/i,
      );
    });

    it('offers the page’s one go button, "Add person", which leads to the form', async () => {
      const { root } = await open();

      const add = root.querySelector<HTMLAnchorElement>('a.btn.go');
      expect(said(add)).toBe('Add person');
      expect(add?.getAttribute('href')).toBe('/admin/users/new');
      expect(
        root.querySelectorAll('.btn.go, .btn.primary, .btn.send'),
      ).toHaveLength(1);
    });

    it('names the column and the filter in the organisation’s own word', async () => {
      const [top, ...rest] = STRUCTURE.levels;
      const { root, answer } = await open('/admin/users', {
        ...STRUCTURE,
        levels: [{ ...top, singular: 'Region', plural: 'Regions' }, ...rest],
      });
      await answer(aPage());

      expect(allSaid(root, 'thead th')).toContain('Region');
      expect(root.textContent).not.toContain('Division');
      expect(allSaid(root, 'select[name="unitId"] option')[0]).toBe(
        'All Regions',
      );
    });

    it('an organisation with no levels has no column, filter or order for one', async () => {
      const { root, answer } = await open('/admin/users', NO_STRUCTURE);
      await answer(aPage());

      expect(allSaid(root, 'thead th')).toEqual([
        'Name',
        'Job title',
        'Role',
        'Manager',
        'Status',
        'Open',
      ]);
      expect(root.querySelector('select[name="unitId"]')).toBeNull();
      expect(
        allSaid(root, 'select[name="order"] option').join(),
      ).not.toMatch(/Unit|Division/);
    });

    it('every field of the filters has a label of its own', async () => {
      const { root } = await open();

      const labels = Array.from(
        root.querySelectorAll<HTMLElement>('form input, form select'),
        (control) => said(root.querySelector(`label[for="${control.id}"]`)),
      );
      expect(labels).toEqual([
        'Search by name, username or e-mail address',
        'Role',
        'Division',
        'Order by',
      ]);
    });

    it('offers the statuses as chips in a group named "Status", the one in force pressed, each with its count once the counts are read', async () => {
      const { root, count } = await open('/admin/users?status=DEACTIVATED');
      await count();

      const group = root.querySelector('[role="group"]');
      expect(group?.getAttribute('aria-label')).toBe('Status');
      expect(allSaid(group as Element, 'button')).toEqual([
        'Active 308',
        'Deactivated 4',
        'All 312',
      ]);
      expect(
        Array.from(group?.querySelectorAll('button') ?? [], (chip) =>
          chip.getAttribute('aria-pressed'),
        ),
      ).toEqual(['false', 'true', 'false']);
    });

    it('drops the chips’ counts while a role, an entry of the organisation or a search narrows the list, so that they never disagree with the table', async () => {
      const { root, count } = await open('/admin/users?role=MANAGER');
      await count();

      const group = root.querySelector('[role="group"]');
      expect(allSaid(group as Element, 'button')).toEqual([
        'Active',
        'Deactivated',
        'All',
      ]);
    });
  });

  describe('searching, filtering and ordering', () => {
    it('a search is sent to the server, which searches the whole directory, and is kept in the address', async () => {
      const { lists, search, address } = await open();

      await search('  tan ');

      expect(address()).toBe('/admin/users?search=tan');
      expect(lists.at(-1)?.request).toEqual({ search: 'tan', page: 1 });
    });

    it.each([
      ['role', 'MANAGER', { role: 'MANAGER' }],
      ['status', 'DEACTIVATED', { status: 'DEACTIVATED' }],
      ['status', 'ALL', { status: 'ALL' }],
      ['order', 'unit.desc', { sort: 'unit', direction: 'desc' }],
      ['order', 'username.asc', { sort: 'username' }],
    ])(
      'choosing %s %s sends its parameter and goes back to the first page',
      async (name, value, sent) => {
        const { lists, choose } = await open('/admin/users?page=3');

        await choose(name, value);

        expect(lists.at(-1)?.request).toEqual({ ...sent, page: 1 });
      },
    );

    it('offers every entry of the organisation list by its path, retired ones marked, and the filters combine', async () => {
      const { root, lists, count, choose, address } = await open(
        '/admin/users?role=MANAGER&status=ALL',
      );
      await count();

      expect(allSaid(root, 'select[name="unitId"] option')).toEqual([
        'All Divisions',
        'DELIVERY',
        'DELIVERY / Infrastructure',
        'DELIVERY / Infrastructure / Services',
        'DELIVERY / Old Branch (retired)',
        'DELIVERY / Platforms',
        'Human Resources',
        'Human Resources / Talent',
        'Legacy (retired)',
      ]);
      await choose('unitId', DELIVERY.id);

      expect(lists.at(-1)?.request).toEqual({
        role: 'MANAGER',
        status: 'ALL',
        unitId: DELIVERY.id,
        page: 1,
      });
      expect(address()).toBe(
        `/admin/users?role=MANAGER&status=ALL&unitId=${DELIVERY.id}`,
      );
    });

    it('a list narrowed by a search, two filters and a page number is shown again from its address, with its fields as they were', async () => {
      const { root, lists, count } = await open(
        `/admin/users?search=tan&role=STAFF&unitId=${DELIVERY.id}&page=2`,
      );

      expect(lists[0].request).toEqual({
        search: 'tan',
        role: 'STAFF',
        unitId: DELIVERY.id,
        page: 2,
      });
      await count();
      expect(
        root.querySelector<HTMLInputElement>('input[name="search"]')?.value,
      ).toBe('tan');
      expect(
        root.querySelector<HTMLSelectElement>('select[name="role"]')?.value,
      ).toBe('STAFF');
      expect(
        root.querySelector<HTMLSelectElement>('select[name="unitId"]')
          ?.value,
      ).toBe(DELIVERY.id);
    });

    it('narrowed to the people who report to one manager, it says whose people they are', async () => {
      const { root, lists, answer } = await open(
        `/admin/users?managerId=${AISHA.id}&status=ALL`,
      );

      expect(lists[0].request).toEqual({
        managerId: AISHA.id,
        status: 'ALL',
        page: 1,
      });
      await answer(aPage(PEOPLE.slice(1, 3)));

      expect(said(root.querySelector('.narrowed'))).toBe(
        'People who report to Aisha Redfern',
      );
    });

    it('an answer to an older query never overwrites a newer one', async () => {
      const { root, search, answer } = await open();
      await search('tan');

      await answer(aPage(PEOPLE.slice(1, 2)), 1);
      await answer(aPage(twenty(), 308), 0);

      expect(root.querySelectorAll('tbody tr')).toHaveLength(1);
    });

    it('a page beyond the last, which holds no people and the true total, gives way to the last page', async () => {
      const { answer, address, lists } = await open('/admin/users?page=99');

      await answer({ items: [], total: 45, page: 99, pageSize: 20 });

      expect(address()).toBe('/admin/users?page=3');
      expect(lists.at(-1)?.request).toEqual({ page: 3 });
    });
  });

  describe('its states', () => {
    it('shows no row, no count and no empty message while the list is being read', async () => {
      const { root } = await open();

      expect(root.querySelector('[aria-busy="true"]')).not.toBeNull();
      expect(
        root.querySelector('app-empty-state, [role="alert"], app-table-foot'),
      ).toBeNull();
      expect(said(root.querySelector('h1'))).toBe('People');
    });

    it('a search that matches nobody says so and offers to clear the search and filters', async () => {
      const { root, answer, press, address, lists } = await open(
        '/admin/users?search=zzz&role=MANAGER',
      );

      await answer(aPage([]));

      expect(said(root.querySelector('app-empty-state .item'))).toBe(
        'No people match',
      );
      expect(root.querySelector('table')).toBeNull();
      await press('Clear search and filters');

      expect(address()).toBe('/admin/users');
      expect(lists.at(-1)?.request).toEqual({ page: 1 });
    });

    it('with no search or filter in force, an empty directory says "No people yet" and offers nothing to clear', async () => {
      const { root, answer } = await open();

      await answer(aPage([]));

      expect(said(root.querySelector('app-empty-state .item'))).toBe(
        'No people yet',
      );
      expect(root.querySelector('app-empty-state button')).toBeNull();
    });

    it('a list that could not be read says something else: what happened, the request identifier, and "Try again"', async () => {
      const { root, fail, lists, press } = await open(
        '/admin/users?search=tan',
      );

      await fail(broken);

      expect(allSaid(root, '[role="alert"] p')).toEqual([
        'People could not be loaded.',
        'Try again. If it keeps happening, quote this reference: req-9.',
      ]);
      expect(root.querySelector('app-empty-state, table')).toBeNull();
      await press('Try again');

      expect(lists).toHaveLength(2);
      expect(lists[1].request).toEqual({ search: 'tan', page: 1 });
    });

    it('shows no count of people while the counts have not been read, and never a nought in their place', async () => {
      const { root, answer } = await open();

      await answer(aPage());

      expect(root.querySelector('.lede')).toBeNull();
    });
  });
});
