import type { CanActivateFn, Routes } from '@angular/router';
import {
  INVITATIONS_PATH,
  ORGANISATIONS_PATH,
  REGISTER_PATH,
  WELCOME_PATH,
} from '../core/platform/after-sign-in';
import { inRootPlace } from '../core/platform/platform.guards';

/** A page that lives in the root place: at an organisation's address the tab leaves for it. */
const rootOnly =
  (path: string): CanActivateFn =>
  () =>
    inRootPlace(path);

/**
 * The pages of a signed-in account that belong to no organisation. They are
 * matched in a tab of the platform only, and only for an account that is
 * signed in; the parent route sees to both. All but the last live in the
 * root place alone.
 */
export const PLATFORM_ROUTES: Routes = [
  {
    path: 'organisations',
    title: 'Your organisations',
    canActivate: [rootOnly(ORGANISATIONS_PATH)],
    loadComponent: () =>
      import('./organisations.page').then((m) => m.OrganisationsPage),
  },
  {
    path: 'register',
    title: 'Register an organisation',
    canActivate: [rootOnly(REGISTER_PATH)],
    loadComponent: () => import('./register.page').then((m) => m.RegisterPage),
  },
  {
    path: 'invitations',
    title: 'Invitations',
    canActivate: [rootOnly(INVITATIONS_PATH)],
    loadComponent: () =>
      import('./invitations.page').then((m) => m.InvitationsPage),
  },
  {
    path: 'welcome',
    title: 'Welcome',
    canActivate: [rootOnly(WELCOME_PATH)],
    loadComponent: () => import('./welcome.page').then((m) => m.WelcomePage),
  },
  // Said where the person is: at the address of an organisation they are not in.
  {
    path: 'not-a-member',
    title: 'Not in this organisation',
    loadComponent: () =>
      import('./not-a-member.page').then((m) => m.NotAMemberPage),
  },
  // The addresses these pages had before an organisation was called one.
  { path: 'workspaces/new', redirectTo: 'register' },
  { path: 'workspaces', redirectTo: 'organisations' },
];
