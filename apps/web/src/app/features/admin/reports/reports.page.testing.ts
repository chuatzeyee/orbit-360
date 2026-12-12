import { TestBed } from '@angular/core/testing';
import {
  Router,
  provideRouter,
  withComponentInputBinding,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type {
  CycleId,
  CycleSummary,
  IsoDateTime,
  OrgUnitId,
  Page,
  RateeReportSummary,
  UserId,
  UserRole,
  OrgLevelId
} from '@orbit360/contract';
import { wordsOf } from '../../reports/report-view/testing/render';
import { ReportsPage } from './reports.page';
import {
  CYCLE,
  ReportsApiStandIn,
  answer,
  results,
  standIns,
} from './testing/reports-api.stand-in';

/**
 * What the specs of the Reports page share: rows, pages and cycles to answer with, and the page opened at an address under a stand-in for the API.
 */

export const row = (
  id: string,
  displayName: string,
  extra: Partial<RateeReportSummary> = {},
): RateeReportSummary => ({
  ratee: {
    id: id as UserId,
    displayName,
    username: id,
    unit: {
      id: '40000000-0000-4000-8000-000000000002' as OrgUnitId,
      name: 'Human Resources',
      code: 'HRD',
      isActive: true,
      levelId: '0f000000-0000-4000-8000-000000000001' as OrgLevelId,
    },
    isActive: true,
  },
  completion: { submittedCount: 8, assignedCount: 9 },
  groupsNotShown: ['PEER'],
  ...extra,
});

export const ROWS = [
  row('u-aisha', 'Aisha Redfern'),
  row('u-devi', 'Devi Norwood', {
    completion: { submittedCount: 5, assignedCount: 5 },
    groupsNotShown: [],
  }),
  row('u-harlan', 'Harlan Zeller', {
    ratee: {
      id: 'u-harlan' as UserId,
      displayName: 'Harlan Zeller',
      username: 'harlan',
      unit: null,
      isActive: false,
    },
    completion: { submittedCount: 0, assignedCount: 4 },
    groupsNotShown: ['PEER', 'DIRECT_REPORT'],
  }),
];

export const page = (
  items: readonly RateeReportSummary[] = ROWS,
  extra: Partial<Page<RateeReportSummary>> = {},
): Page<RateeReportSummary> => ({
  items,
  total: 124,
  page: 1,
  pageSize: 50,
  ...extra,
});

export const cycle = (
  id: string,
  name: string,
  status: CycleSummary['status'],
): CycleSummary =>
  ({
    id: id as CycleId,
    name,
    status,
    resultsReleased: false,
    createdAt: '2026-01-05T01:00:00.000Z' as IsoDateTime,
  }) as CycleSummary;

export const CYCLES: Page<CycleSummary> = {
  items: [
    cycle('c-3', 'Year-end 360 review 2026', 'ACTIVE'),
    cycle('c-1', 'Mid-year 360 review 2026', 'CLOSED'),
    cycle('c-0', 'Year-end 360 review 2025', 'ARCHIVED'),
  ],
  total: 3,
  page: 1,
  pageSize: 100,
};

export const FAILED = results({
  resultsStatus: 'FAILED',
  resultsComputedAt: null,
  excludedAnswerCount: null,
  resultsFailureReason: 'The peer group records a minimum of 2.',
});

export async function open(
  address = '/admin/reports',
  role: UserRole = 'HR_ADMIN',
) {
  const api = new ReportsApiStandIn();
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [
          { path: 'admin/reports', component: ReportsPage },
          { path: 'admin/reports/:cycleId', component: ReportsPage },
          { path: 'admin/reports/:cycleId/:rateeId', children: [] },
        ],
        withComponentInputBinding(),
      ),
      ...standIns(api, role),
    ],
  });
  const harness = await RouterTestingHarness.create(address);
  const settle = async () => {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  };
  return {
    api,
    harness,
    page: () => harness.routeNativeElement as HTMLElement,
    /** Draws the page again and waits for any move to another address to end. */
    settle,
    /** Draws the page again at once, for a spec that holds the clock. */
    redraw: () => harness.detectChanges(),
    address: () => TestBed.inject(Router).url,
  };
}

/** A page that has read cycle A's computed results and the first page of its reports. */
export async function listed(
  address = `/admin/reports/${CYCLE}`,
  role?: UserRole,
) {
  const view = await open(address, role);
  answer(view.api.calls.cycles, CYCLES);
  answer(view.api.calls.resultsState, results());
  answer(view.api.calls.ratees, page());
  await view.settle();
  return view;
}

export const buttons = (root: HTMLElement) => wordsOf(root, 'button');
