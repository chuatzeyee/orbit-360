import type { Routes } from '@angular/router';
import { CycleAssignmentsPage } from './assignments/cycle-assignments.page';
import { CycleStore } from './cycle.store';
import { CycleOverviewPage } from './cycle/cycle-overview.page';
import { CyclePage } from './cycle/cycle.page';
import { CycleFormPage } from './form/cycle-form.page';
import { CycleListPage } from './list/cycle-list.page';
import { CycleRateesPage } from './ratees/cycle-ratees.page';

/**
 * Every page of the cycle screens, under `/admin/cycles`. Each
 * has an address of its own and loads from it. `new` stands before
 * `:cycleId`, so it is never read as an identifier. The store of one cycle is provided
 * on `:cycleId`: every page of that cycle shares it, and it goes when the cycle is
 * left. Who may open `/admin` is the guard on the parent; the server refuses whatever
 * a page does.
 *
 * review sessions adds one child of `:cycleId` here, `review-sessions`, with its entry in
 * `CYCLE_SECTIONS`.
 */
export const CYCLE_ROUTES: Routes = [
  { path: '', pathMatch: 'full', title: 'Cycles', component: CycleListPage },
  { path: 'new', title: 'Create cycle', component: CycleFormPage },
  {
    path: ':cycleId',
    component: CyclePage,
    providers: [CycleStore],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Cycle overview',
        component: CycleOverviewPage,
      },
      { path: 'reviewees', title: 'Reviewees', component: CycleRateesPage },
      {
        path: 'assignments',
        title: 'Assignments',
        component: CycleAssignmentsPage,
      },
    ],
  },
];
