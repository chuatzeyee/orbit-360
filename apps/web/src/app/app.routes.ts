import { Routes } from '@angular/router';
import {
  sessionKnown,
  signInPage,
  signedIn,
  signedOutOnly,
  toFirstPage,
  withMinimumRole,
} from './core/auth';
import { NOT_FOUND_PAGE } from './core/layout/navigation';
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
        title: 'Sign in',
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
