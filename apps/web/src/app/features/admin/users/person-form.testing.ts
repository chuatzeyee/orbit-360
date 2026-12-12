import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import type {
  CreatePersonRequest,
  OrganisationList,
  OrgStructure,
  OrgUnit,
  Page,
  PeopleDirectoryOverview,
  PersonDetail,
  PersonListRequest,
  PersonSummary,
  TemporaryPasswordResult,
  UpdatePersonRequest,
  UserRole,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import { vi } from 'vitest';
import { allSaid, render, said, settle } from '../dashboard/render.testing';
import { OrganisationApi } from '../organisation/organisation.api';
import { PeopleApi } from './people.api';
import { withStructure } from '../../../core/site/site.testing';
import { ORGANISATION, STRUCTURE, aPage, anOverview } from './people.testing';
import { PersonFormPage } from './person-form.page';
import { PersonStore } from './person.store';

// What the two specs of the person form share. Test sources only.

/** The form drawn in a mode, with its access file stood in for and every call it makes kept. */
export function open(
  mode: 'create' | 'edit',
  userId?: string,
  structure: OrgStructure = STRUCTURE,
) {
  const overviews: Subject<PeopleDirectoryOverview>[] = [];
  const creates: {
    request: CreatePersonRequest;
    answer: Subject<TemporaryPasswordResult>;
  }[] = [];
  const updates: {
    userId: string;
    request: UpdatePersonRequest;
    answer: Subject<PersonDetail>;
  }[] = [];
  const reads: { userId: string; answer: Subject<PersonDetail> }[] = [];
  const searches: {
    request: PersonListRequest;
    answer: Subject<Page<PersonSummary>>;
  }[] = [];
  const orgLists: Subject<OrganisationList>[] = [];
  const organisation = {
    list: () => {
      const answer = new Subject<OrganisationList>();
      orgLists.push(answer);
      return answer;
    },
  };
  const api = {
    overview: () => {
      const answer = new Subject<PeopleDirectoryOverview>();
      overviews.push(answer);
      return answer;
    },
    create: (request: CreatePersonRequest) => {
      const answer = new Subject<TemporaryPasswordResult>();
      creates.push({ request, answer });
      return answer;
    },
    update: (id: string, request: UpdatePersonRequest) => {
      const answer = new Subject<PersonDetail>();
      updates.push({ userId: id, request, answer });
      return answer;
    },
    read: (id: string) => {
      const answer = new Subject<PersonDetail>();
      reads.push({ userId: id, answer });
      return answer;
    },
    list: (request: PersonListRequest) => {
      const answer = new Subject<Page<PersonSummary>>();
      searches.push({ request, answer });
      return answer;
    },
  };
  const fixture = render(
    PersonFormPage,
    userId === undefined ? { mode } : { mode, userId },
    [
      PersonStore,
      { provide: PeopleApi, useValue: api },
      { provide: OrganisationApi, useValue: organisation },
      withStructure(structure),
    ],
  );
  const root = fixture.nativeElement as HTMLElement;
  const router = TestBed.inject(Router);
  const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
  const control = (name: string) => {
    const found = root.querySelector<HTMLInputElement | HTMLSelectElement>(
      `[name="${name}"]`,
    );
    if (!found) throw new Error(`no field named ${name}`);
    return found;
  };
  return {
    fixture,
    root,
    overviews,
    creates,
    updates,
    reads,
    searches,
    navigate,
    control,
    heading: () => said(root.querySelector('h1')),
    labels: () =>
      Array.from(
        root.querySelectorAll<HTMLElement>('form input, form select'),
        (field) => said(root.querySelector(`label[for="${field.id}"]`)),
      ),
    errorOf: (name: string) =>
      said(control(name).closest('app-field')?.querySelector('.field-error')),
    hintOf: (name: string) =>
      said(control(name).closest('app-field')?.querySelector('.field-hint')),
    alert: () => allSaid(root, 'form .alert:not(app-error-summary) p'),
    summary: () => root.querySelector('app-error-summary'),
    dialog: () => root.querySelector('dialog[open]'),
    orgLists,
    /** Answers the read of the organisation list. */
    async organise(units: readonly OrgUnit[] = ORGANISATION) {
      orgLists.at(-1)?.next({ items: units });
      await settle(fixture);
    },
    async offer(roles: readonly UserRole[] = ['MANAGER', 'STAFF']) {
      overviews.at(-1)?.next(anOverview(roles));
      await settle(fixture);
    },
    async load(person: PersonDetail) {
      reads.at(-1)?.answer.next(person);
      await settle(fixture);
    },
    async type(name: string, text: string) {
      const field = control(name);
      field.value = text;
      field.dispatchEvent(
        new Event(field.tagName === 'SELECT' ? 'change' : 'input', {
          bubbles: true,
        }),
      );
      await settle(fixture);
    },
    /** Finds a manager with the search field and chooses the first candidate. */
    async chooseManager(candidate: PersonSummary) {
      vi.useFakeTimers();
      const box = root.querySelector(
        'app-person-picker input[type="search"]',
      ) as HTMLInputElement;
      box.value = candidate.displayName;
      box.dispatchEvent(new Event('input', { bubbles: true }));
      vi.advanceTimersByTime(250);
      vi.useRealTimers();
      searches.at(-1)?.answer.next(aPage([candidate]));
      await settle(fixture);
      const radio = root.querySelector(
        'app-person-picker input[type="radio"]',
      ) as HTMLInputElement;
      radio.checked = true;
      radio.dispatchEvent(new Event('change', { bubbles: true }));
      await settle(fixture);
    },
    async save() {
      root
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { cancelable: true }));
      await settle(fixture);
    },
    async press(name: string) {
      const button = Array.from(
        root.querySelectorAll<HTMLElement>('button, a'),
      ).find((candidate) => said(candidate) === name);
      if (!button) throw new Error(`no control named ${name}`);
      button.click();
      await settle(fixture);
    },
  };
}
