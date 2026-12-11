import { Routes } from '@angular/router';
import { withMinimumRole } from '../../core/auth';
import { NOT_FOUND_PAGE } from '../../core/layout/navigation';

export const ADMIN_ROUTES: Routes = [
  // Administration, the administrators' home. The cycle in view is in the address, as `?cycle=`.
  {
    path: '',
    pathMatch: 'full',
    title: 'Dashboard',
    loadComponent: () =>
      import('./dashboard/dashboard.page').then((m) => m.DashboardPage),
  },
  // The set-up of a new organisation, full screen: where registering arrives.
  {
    path: 'setup',
    title: 'Set up',
    data: { focus: true, wholeWindow: true },
    loadComponent: () =>
      import('../onboarding/setup.page').then((m) => m.SetupPage),
  },
  // Survey authoring, surveys: the list, the wizard, the preview and the read-only page.
  {
    path: 'surveys',
    loadChildren: () =>
      import('./surveys/surveys.routes').then((m) => m.SURVEY_ROUTES),
  },
  // Cycles, cycles: the list, the form, and each cycle's own pages.
  {
    path: 'cycles',
    loadChildren: () =>
      import('./cycles/cycles.routes').then((m) => m.CYCLE_ROUTES),
  },
  // Reporting, reports: the list of a cycle's reports and one person's report.
  {
    path: 'reports',
    loadChildren: () =>
      import('./reports/reports.routes').then((m) => m.REPORTS_ROUTES),
  },
  // Report templates, report templates: the list and one template's editor.
  {
    path: 'report-templates',
    loadChildren: () =>
      import('./report-templates/report-templates.routes').then(
        (m) => m.REPORT_TEMPLATE_ROUTES,
      ),
  },
  // Administration, the people directory: the list, a person, and the form that adds or edits one.
  {
    path: 'users',
    loadChildren: () =>
      import('./users/people.routes').then((m) => m.PEOPLE_ROUTES),
  },
  // The organisation list, the organisation list: Divisions, Branches and Units.
  {
    path: 'organisation',
    loadChildren: () =>
      import('./organisation/organisation.routes').then(
        (m) => m.ORGANISATION_ROUTES,
      ),
  },
  // Organisation settings: the company's name and logo, the copyright statement and the two
  // policies. For a super administrator alone; an HR administrator is told so.
  ...withMinimumRole(
    {
      path: 'site-settings',
      title: 'Organisation settings',
      loadComponent: () =>
        import('./site-settings/site-settings.page').then(
          (m) => m.SiteSettingsPage,
        ),
    },
    'SUPER_ADMIN',
  ),
  // An unknown address here is not found, not a refusal: the person's role admits them
  // to the administration pages, so the no-access page would be the wrong message.
  {
    path: '**',
    title: 'Page not found',
    data: { [NOT_FOUND_PAGE]: true },
    loadComponent: () =>
      import('../../core/layout/not-found.page').then((m) => m.NotFoundPage),
  },
];
