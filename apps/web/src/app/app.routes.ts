import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import {
  platformGuard,
  sessionKnown,
  signInPage,
  signedIn,
  signedOutOnly,
  toFirstPage,
  withMinimumRole,
} from './core/auth';
import { has } from './core/backend/capabilities';
import { NOT_FOUND_PAGE } from './core/layout/navigation';
import { HERE } from './core/tenant/here';
import { ShellComponent } from './core/layout/shell.component';

/** The page for an address that matches none. */
export const notFoundPage = () =>
  import('./core/layout/not-found.page').then((m) => m.NotFoundPage);

/** The page of a policy; which one is in the route's data. */
export const policyPage = () =>
  import('./core/site/policy.page').then((m) => m.PolicyPage);

// The shell is the outermost route, so the sign-in page is drawn inside it with the
// signed-out bar. Every other page sits under one parent that asks for a signed-in
// person, so a page added later is protected without anyone remembering to protect it.
export const appRoutes: Routes = [
  {
    path: '',
    component: ShellComponent,
    children: [
      {
        path: 'sign-in',
        // At Orbit's own address the page is the whole account of the product; at an organisation's it is where to sign in.
        title: () =>
          inject(HERE).place.slug === null ? '360 peer review' : 'Sign in',
        canActivate: [signedOutOnly],
        loadComponent: signInPage,
      },
      {
        path: '',
        canActivateChild: [signedIn],
        children: [
          ...withMinimumRole(
            {
              path: 'admin',
              loadChildren: () =>
                import('./features/admin/admin.routes').then(
                  (m) => m.ADMIN_ROUTES,
                ),
            },
            'HR_ADMIN',
          ),
          {
            path: 'survey',
            loadChildren: () =>
              import('./features/survey/survey.routes').then(
                (m) => m.SURVEY_ROUTES,
              ),
          },
          // Reporting, the readers' pages: My reports, Team reports and a report read from
          // either, for every person whatever their role.
          {
            path: 'reports',
            loadChildren: () =>
              import('./features/reports/reader/reader.routes').then(
                (m) => m.READER_ROUTES,
              ),
          },
          // Personal data: the officer, how long things are kept, a person's own data and requests.
          {
            path: 'data-protection',
            title: 'Data protection',
            loadComponent: () =>
              import('./features/data-protection/data-protection.page').then(
                (m) => m.DataProtectionPage,
              ),
          },
          // The component gallery of the design system feature, for development builds only: an optimised
          // build sets ngDevMode to false, which removes this route and the files it loads.
          ...(ngDevMode
            ? [
                {
                  path: 'dev/components',
                  title: 'Components',
                  loadComponent: () =>
                    import('./shared/ui/gallery/gallery.component').then(
                      (m) => m.GalleryComponent,
                    ),
                },
                {
                  path: 'dev/reports/:state',
                  title: 'Reports',
                  loadComponent: () =>
                    import(
                      './features/reports/design-view/gallery/report-gallery.component'
                    ).then((m) => m.ReportGalleryComponent),
                },
              ]
            : []),
          // The root address is nobody's page: on to the person's own first page.
          {
            path: '',
            pathMatch: 'full',
            canActivate: [toFirstPage],
            children: [],
          },
        ],
      },
      // The two policies, which anybody may read: outside the signed-in pages, and
      // drawn only once it is known whether somebody is signed in, so that the shell
      // round them is the right one.
      {
        path: 'privacy',
        title: 'Privacy policy',
        data: { policy: 'privacyPolicy' },
        canActivate: [sessionKnown],
        loadComponent: policyPage,
      },
      {
        path: 'terms',
        title: 'Terms of use',
        data: { policy: 'termsOfUse' },
        canActivate: [sessionKnown],
        loadComponent: policyPage,
      },
      // Orbit's own two documents, which anybody may read, signed in or not.
      {
        path: 'platform/privacy',
        title: 'Orbit privacy',
        data: { policy: 'privacyPolicy', orbit: true },
        canActivate: [sessionKnown],
        loadComponent: policyPage,
      },
      {
        path: 'platform/terms',
        title: 'Orbit terms',
        data: { policy: 'termsOfUse', orbit: true },
        canActivate: [sessionKnown],
        loadComponent: policyPage,
      },
      {
        path: 'platform/agreement',
        title: 'Orbit data processing agreement',
        data: { policy: 'termsOfUse', agreement: true },
        canActivate: [sessionKnown],
        loadComponent: policyPage,
      },
      // Where a Google sign-in comes back to. It asks nothing of the session:
      // it is the page that makes one.
      {
        path: 'auth/callback',
        title: 'Signing in',
        loadComponent: () =>
          import('./platform/callback.page').then((m) => m.CallbackPage),
      },
      // The pages of an account outside any organisation. They exist in a tab
      // of the platform only.
      {
        path: '',
        canMatch: [has('workspaces')],
        canActivateChild: [sessionKnown, platformGuard('accountSignedIn')],
        loadChildren: () =>
          import('./platform/platform.routes').then((m) => m.PLATFORM_ROUTES),
      },
      // Until somebody signs in, the same addresses lead to the sign-in page,
      // not to a page that is not found. Whoever was on the way to register
      // an organisation is taken there once signed in.
      ...['register', 'workspaces/new'].map((path) => ({
        path,
        redirectTo: '/sign-in?returnTo=%2Fregister',
      })),
      ...[
        'organisations',
        'workspaces',
        'invitations',
        'welcome',
        'not-a-member',
      ].map((path) => ({ path, redirectTo: '/sign-in' })),
      // An address that matches no page: said so inside the shell, to a signed-in
      // person and to one who is not, never replaced by another page.
      {
        path: '**',
        title: 'Page not found',
        data: { [NOT_FOUND_PAGE]: true },
        canActivate: [sessionKnown],
        loadComponent: notFoundPage,
      },
    ],
  },
];
