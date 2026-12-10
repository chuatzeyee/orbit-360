import type { Routes } from '@angular/router';
import { ORGANISATION } from './organisation-words';

/** The organisation list, mounted at `/admin/organisation`: one page. */
export const ORGANISATION_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: ORGANISATION.title,
    loadComponent: () =>
      import('./organisation.page').then((m) => m.OrganisationPage),
  },
];
