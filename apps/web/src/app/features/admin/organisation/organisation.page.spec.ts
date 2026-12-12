import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NO_STRUCTURE } from '@orbit360/contract';
import type {
  AddOrgUnitRequest,
  ChangeOrgUnitRequest,
  OrganisationList,
  OrgStructure,
  OrgUnit,
  UserRole,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import { ApiFailure, NoAnswer } from '../../../core/api/api-failure';
import { SessionService } from '../../../core/auth';
import { withStructure } from '../../../core/site/site.testing';
import { ToastService } from '../../../shared/services/toast.service';
import {
  allSaid,
  render,
  said,
  settle,
  standInForModalDialogs,
} from '../dashboard/render.testing';
import {
  DELIVERY,
  INF,
  LEGACY,
  LEVELS,
  OLD_BRANCH,
  ORGANISATION,
  STRUCTURE,
  anOrgUnit,
} from '../users/people.testing';
import { OrganisationApi } from './organisation.api';
import { OrganisationPage } from './organisation.page';

function open(structure: OrgStructure = STRUCTURE, role: UserRole = 'HR_ADMIN') {
  const lists: Subject<OrganisationList>[] = [];
  const adds: { request: AddOrgUnitRequest; answer: Subject<OrgUnit> }[] = [];
  const changes: {
    id: string;
    request: ChangeOrgUnitRequest;
    answer: Subject<OrgUnit>;
  }[] = [];
  const removals: { id: string; answer: Subject<void> }[] = [];
  const api = {
    list: () => {
      const answer = new Subject<OrganisationList>();
      lists.push(answer);
      return answer;
    },
    add: (request: AddOrgUnitRequest) => {
      const answer = new Subject<OrgUnit>();
      adds.push({ request, answer });
      return answer;
    },
    change: (id: string, request: ChangeOrgUnitRequest) => {
      const answer = new Subject<OrgUnit>();
      changes.push({ id, request, answer });
      return answer;
    },
    remove: (id: string) => {
      const answer = new Subject<void>();
      removals.push({ id, answer });
      return answer;
    },
  };
  const fixture = render(OrganisationPage, {}, [
    { provide: OrganisationApi, useValue: api },
    { provide: SessionService, useValue: { person: signal({ role }) } },
    withStructure(structure),
  ]);
  const root = fixture.nativeElement as HTMLElement;
  const field = (name: string) => {
    const found = root.querySelector<HTMLInputElement>(
      `app-org-unit-editor [name="${name}"]`,
    );
    if (!found) throw new Error(`no field named ${name}`);
    return found;
  };
  return {
    fixture,
    root,
    lists,
    adds,
    changes,
    removals,
    field,
    /** The entries as they read, each on one line, retired ones marked. */
    entries: () => allSaid(root, '.entry .what'),
    errorOf: (name: string) =>
      said(field(name).closest('app-field')?.querySelector('.field-error')),
    dialog: () => root.querySelector('dialog[open]'),
    async load(units: readonly OrgUnit[] = ORGANISATION) {
      lists.at(-1)?.next({ items: units });
      await settle(fixture);
    },
    async press(name: string, within: ParentNode = root) {
      const control = Array.from(
        within.querySelectorAll<HTMLElement>('button'),
      ).find((candidate) => said(candidate) === name);
      if (!control) throw new Error(`no button named ${name}`);
      control.click();
      await settle(fixture);
    },
    async type(name: string, text: string) {
      const input = field(name);
      input.value = text;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await settle(fixture);
    },
    async submit() {
      root
        .querySelector('app-org-unit-editor form')
        ?.dispatchEvent(
          new Event('submit', { bubbles: true, cancelable: true }),
        );
      await settle(fixture);
    },
  };
}

const refused = (
  code: 'ORG_UNIT_TAKEN' | 'ORG_UNIT_IN_USE',
  details?: unknown,
) => new ApiFailure(409, code, 'A sentence from the server.', details, 'req-9');

describe('OrganisationPage', () => {
  beforeAll(standInForModalDialogs);
  afterEach(() => document.body.replaceChildren());

  it('lists each Division with its Branches and their Units, with codes, people counts and retired ones marked', async () => {
    const page = open();
    await page.load();

    expect(said(page.root.querySelector('h1'))).toBe('Organisation');
    expect(page.entries()).toEqual([
      'Division DELIVERY DELIVERY 4 people',
      'Branch Infrastructure INF 3 people',
      'Unit Services SVC 2 people',
      'Branch Old Branch OLD Retired 0 people',
      'Branch Platforms PLT 0 people',
      'Division Human Resources HRD 1 person',
      'Branch Talent TAL 0 people',
      'Division Legacy LEG Retired 1 person',
    ]);
  });

  it('offers Remove only for an entry nobody holds and nothing sits below', async () => {
    const page = open();
    await page.load();

    const removable = Array.from(
      page.root.querySelectorAll('.entry'),
      (entry) => [
        said(entry.querySelector('.name')),
        allSaid(entry, '.acts button').some((b) => b.startsWith('Remove')),
      ],
    );
    expect(removable).toEqual([
      ['DELIVERY', false],
      ['Infrastructure', false],
      ['Services', false],
      ['Old Branch', true],
      ['Platforms', true],
      ['Human Resources', false],
      ['Talent', true],
      ['Legacy', false],
    ]);
  });

  it('adds a Division with a name and a code, then reads the list again', async () => {
    const page = open();
    await page.load();

    await page.press('Add Division');
    expect(document.activeElement).toBe(page.field('name'));
    await page.type('name', ' Finance ');
    await page.type('code', 'FIN');
    await page.submit();

    expect(page.adds.map(({ request }) => request)).toEqual([
      { levelId: LEVELS.DIVISION, parentId: null, name: 'Finance', code: 'FIN' },
    ]);
    page.adds[0].answer.next(
      anOrgUnit({ ...DELIVERY, name: 'Finance', code: 'FIN' }, 'DIVISION', null),
    );
    await settle(page.fixture);

    expect(page.root.querySelector('app-org-unit-editor')).toBeNull();
    expect(page.lists).toHaveLength(2);
    expect(
      TestBed.inject(ToastService)
        .toasts()
        .map((toast) => toast.text),
    ).toEqual(['Finance (FIN) added']);
  });

  it('adds a Branch inside a Division, and a Unit inside a Branch', async () => {
    const page = open();
    await page.load();

    await page.press('Add Unit to Infrastructure (INF)');
    await page.type('name', 'Platforms Support');
    await page.type('code', 'PSU');
    await page.submit();

    expect(page.adds[0].request).toEqual({
      levelId: LEVELS.UNIT,
      parentId: INF.id,
      name: 'Platforms Support',
      code: 'PSU',
    });
  });

  it('offers no add below a retired entry', async () => {
    const page = open();
    await page.load();

    expect(allSaid(page.root, 'button.add-below')).not.toContain(
      'Add Branch to Legacy (LEG)',
    );
    expect(allSaid(page.root, 'button.add-below')).not.toContain(
      'Add Unit to Old Branch (OLD)',
    );
  });

  it('says beside each field what is missing or malformed, and sends nothing', async () => {
    const page = open();
    await page.load();

    await page.press('Add Division');
    await page.type('code', 'F N');
    await page.submit();

    expect(page.adds).toHaveLength(0);
    expect(page.errorOf('name')).toBe('Enter a name.');
    expect(page.errorOf('code')).toBe('Use letters, digits, & or - only.');
  });

  it('a name or code another entry has is said beside that field, and what was typed is kept', async () => {
    const page = open();
    await page.load();
    await page.press('Add Branch to DELIVERY');
    await page.type('name', 'infrastructure');
    await page.type('code', 'ITX');
    await page.submit();

    page.adds[0].answer.error(refused('ORG_UNIT_TAKEN', { field: 'name' }));
    await settle(page.fixture);

    expect(page.errorOf('name')).toBe(
      'Another entry here already has this name.',
    );
    expect(page.field('name').value).toBe('infrastructure');
    expect(page.lists).toHaveLength(1);
  });

  it('renames and recodes an entry in place, keeping whether it is active', async () => {
    const page = open();
    await page.load();

    await page.press('Rename Infrastructure (INF)');
    expect(page.field('name').value).toBe('Infrastructure');
    expect(page.field('code').value).toBe('INF');
    await page.type('name', 'Information Technology');
    await page.type('code', 'IT');
    await page.submit();

    expect(page.changes.map(({ id, request }) => [id, request])).toEqual([
      [INF.id, { name: 'Information Technology', code: 'IT', isActive: true }],
    ]);
  });

  it('retires an active entry and restores a retired one, changing nothing else', async () => {
    const page = open();
    await page.load();

    await page.press('Retire Infrastructure (INF)');
    page.changes[0].answer.next(
      anOrgUnit({ ...INF, isActive: false }, 'BRANCH', DELIVERY),
    );
    await settle(page.fixture);
    await page.press('Restore Legacy (LEG)');

    expect(page.changes.map(({ id, request }) => [id, request])).toEqual([
      [INF.id, { name: 'Infrastructure', code: 'INF', isActive: false }],
      [LEGACY.id, { name: 'Legacy', code: 'LEG', isActive: true }],
    ]);
    expect(page.lists).toHaveLength(2);
  });

  it('asks before removing an entry, and removes it only when confirmed', async () => {
    const page = open();
    await page.load();

    await page.press('Remove Old Branch (OLD)');
    const dialog = page.dialog();
    expect(said(dialog?.querySelector('h2'))).toBe(
      'Remove Old Branch (OLD)?',
    );
    await page.press('Keep it', dialog as Element);
    expect(page.removals).toHaveLength(0);

    await page.press('Remove Old Branch (OLD)');
    await page.press('Remove', page.dialog() as Element);

    expect(page.removals.map(({ id }) => id)).toEqual([OLD_BRANCH.id]);
    page.removals[0].answer.next();
    await settle(page.fixture);
    expect(page.lists).toHaveLength(2);
  });

  it('a removal refused because the entry is in use is said beside it, with retiring offered instead', async () => {
    const page = open();
    await page.load();
    await page.press('Remove Platforms (PLT)');
    await page.press('Remove', page.dialog() as Element);

    page.removals[0].answer.error(refused('ORG_UNIT_IN_USE'));
    await settle(page.fixture);

    expect(allSaid(page.root, '.row-alert p')).toEqual([
      'People or entries below it still use this entry, so it cannot be removed.',
      'Retire it instead.',
    ]);
  });

  it('shows an empty state with nothing yet, and says when the list cannot be read, with a way to try again', async () => {
    const empty = open();
    await empty.load([]);
    expect(said(empty.root.querySelector('app-empty-state'))).toContain(
      'No Divisions yet',
    );
    document.body.replaceChildren();

    const page = open();
    page.lists[0].error(new NoAnswer());
    await settle(page.fixture);

    expect(allSaid(page.root, '[role="alert"] p')).toEqual([
      'The organisation could not be loaded.',
      'Orbit could not be reached. Check your connection and try again.',
    ]);
    await page.press('Try again');
    expect(page.lists).toHaveLength(2);
  });

  it('writes the organisation’s own words for its levels, wherever a level is named', async () => {
    const page = open({
      ...STRUCTURE,
      levels: [
        { id: LEVELS.DIVISION, singular: 'Region', plural: 'Regions' },
        { id: LEVELS.BRANCH, singular: 'Store', plural: 'Stores' },
        { id: LEVELS.UNIT, singular: 'Counter', plural: 'Counters' },
      ],
    });
    await page.load();

    expect(page.entries().slice(0, 3)).toEqual([
      'Region DELIVERY DELIVERY 4 people',
      'Store Infrastructure INF 3 people',
      'Counter Services SVC 2 people',
    ]);
    expect(allSaid(page.root, 'button')).toContain('Add Region');
    expect(allSaid(page.root, 'button.add-below')).toContain(
      'Add Counter to Infrastructure (INF)',
    );
    expect(page.root.textContent).not.toMatch(/Division|Add Branch|Unit\b/);
  });

  it('an organisation with no levels has no list, and only a super administrator is shown the way to add one', async () => {
    const admin = open(NO_STRUCTURE);
    await admin.load([]);
    expect(said(admin.root.querySelector('app-empty-state'))).toContain(
      'No levels',
    );
    expect(admin.root.querySelector('a[href$="#structure"]')).toBeNull();
    expect(allSaid(admin.root, 'button').join()).not.toContain('Add');
    document.body.replaceChildren();

    const owner = open(NO_STRUCTURE, 'SUPER_ADMIN');
    await owner.load([]);
    expect(
      said(owner.root.querySelector('a[href="/admin/site-settings#structure"]')),
    ).toBe('Add level');
  });

  it('says nothing with an em dash, an en dash or a middle dot', async () => {
    const page = open();
    await page.load();

    expect(page.root.textContent).not.toMatch(/[–—·]/);
  });
});
