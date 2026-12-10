import type { Routes } from '@angular/router';

/**
 * The administration addresses of reporting, beneath `/admin/reports`. The parent route admits HR administrators and super administrators
 * only. Each page takes its cycle, its reviewee and its query from the address, and
 * replaces the route's title with the record's name once it has it.
 */
export const REPORTS_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Reports',
    loadComponent: () => import('./reports.page').then((m) => m.ReportsPage),
  },
  {
    path: ':cycleId',
    title: 'Reports',
    loadComponent: () => import('./reports.page').then((m) => m.ReportsPage),
  },
  {
    path: ':cycleId/:rateeId',
    title: 'Report',
    loadComponent: () => import('./report.page').then((m) => m.ReportPage),
  },
];
