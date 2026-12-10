import type { Routes } from '@angular/router';
import { NOT_FOUND_PAGE } from '../../../core/layout/navigation';
import { inTheRightList } from './reader-list.guard';
import { MY_REPORTS, type ReaderView, TEAM_REPORTS } from './reader.words';

const list = () =>
  import('./reader-reports.page').then((m) => m.ReaderReportsPage);
const report = () =>
  import('./reader-report.page').then((m) => m.ReaderReportPage);
const notFound = () =>
  import('../../../core/layout/not-found.page').then((m) => m.NotFoundPage);
const from = (view: ReaderView) => ({ view });

/**
 * The readers' addresses, beneath `/reports`, for every signed-in person whatever their
 * role. The server decides who may read what: a page
 * here asks only for the caller's own lists and for a report by its address, which
 * works on reloading and from a saved link. A report opened under the
 * wrong list is taken to the right one (`inTheRightList`).
 */
export const READER_ROUTES: Routes = [
  { path: '', pathMatch: 'full', title: MY_REPORTS, data: from('mine'), loadComponent: list },
  { path: 'team', pathMatch: 'full', title: TEAM_REPORTS, data: from('team'), loadComponent: list },
  { path: 'team/:cycleId/:rateeId', title: 'Report', data: from('team'), canActivate: [inTheRightList], loadComponent: report },
  // "team" is a list, never a cycle: /reports/team/<one segment> is no page.
  { path: 'team/:unknown', title: 'Page not found', data: { [NOT_FOUND_PAGE]: true }, loadComponent: notFound },
  { path: ':cycleId/:rateeId', title: 'Report', data: from('mine'), canActivate: [inTheRightList], loadComponent: report },
];
