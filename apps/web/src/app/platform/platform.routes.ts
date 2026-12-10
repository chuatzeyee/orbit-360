import type { Routes } from '@angular/router';

/**
 * The pages of a signed-in account that belong to no workspace. They are
 * matched in a tab of the platform only, and only for an account that is
 * signed in; the parent route sees to both.
 */
export const PLATFORM_ROUTES: Routes = [
  {
    path: 'workspaces',
    title: 'Your workspaces',
    loadComponent: () =>
      import('./workspaces.page').then((m) => m.WorkspacesPage),
  },
  {
    path: 'workspaces/new',
    title: 'Create a workspace',
    loadComponent: () =>
      import('./new-workspace.page').then((m) => m.NewWorkspacePage),
  },
  {
    path: 'invitations',
    title: 'Invitations',
    loadComponent: () =>
      import('./invitations.page').then((m) => m.InvitationsPage),
  },
  {
    path: 'welcome',
    title: 'Welcome',
    loadComponent: () => import('./welcome.page').then((m) => m.WelcomePage),
  },
];
