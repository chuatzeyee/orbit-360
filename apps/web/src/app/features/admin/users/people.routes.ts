import type { Routes } from '@angular/router';
import { has } from '../../../core/backend/capabilities';
import { BULK, FORM, LIST } from './people-words';
import { PersonStore } from './person.store';

/**
 * The people directory, mounted at `/admin/users`. Each page
 * has its own address and loads from it. `new` and `several` stand before `:userId`, and an
 * identifier that is not one in form is shown as not found without asking the server.
 * The person's page and the form that edits them share one store.
 */
export const PEOPLE_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: LIST.title,
    loadComponent: () =>
      import('./people-list.page').then((m) => m.PeopleListPage),
  },
  {
    path: 'new',
    title: FORM.addTitle,
    data: { mode: 'create' },
    loadComponent: () =>
      import('./person-form.page').then((m) => m.PersonFormPage),
  },
  // Several people from a pasted list, where the backend adds them in one call.
  {
    path: 'several',
    title: BULK.title,
    canMatch: [has('bulkPeople')],
    loadComponent: () =>
      import('./people-bulk.page').then((m) => m.PeopleBulkPage),
  },
  {
    path: ':userId',
    providers: [PersonStore],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: LIST.title,
        loadComponent: () => import('./person.page').then((m) => m.PersonPage),
      },
      {
        path: 'edit',
        title: FORM.editTitle,
        data: { mode: 'edit' },
        loadComponent: () =>
          import('./person-form.page').then((m) => m.PersonFormPage),
      },
    ],
  },
];
