import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AISHA_REPORT } from '../../reports/report-view/testing/report-fixtures';
import { wordsOf } from '../../reports/report-view/testing/render';
import { REPORTS_ROUTES } from './reports.routes';
import {
  ReportsApiStandIn,
  answer,
  results,
  standIns,
} from './testing/reports-api.stand-in';

async function openDirectly(address: string) {
  const api = new ReportsApiStandIn();
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [{ path: 'admin/reports', children: REPORTS_ROUTES }],
        withComponentInputBinding(),
      ),
      ...standIns(api),
    ],
  });
  const harness = await RouterTestingHarness.create(address);
  return { api, harness };
}

describe('REPORTS_ROUTES', () => {
  it('a report opened directly by its address is shown', async () => {
    const { api, harness } = await openDirectly('/admin/reports/c-1/u-aisha');

    expect(api.calls.report[0].arguments).toEqual(['c-1', 'u-aisha']);
    answer(api.calls.report, AISHA_REPORT);
    answer(api.calls.resultsState, results());
    harness.detectChanges();

    expect(wordsOf(harness.routeNativeElement as HTMLElement, 'h1')).toEqual([
      'Aisha Redfern',
    ]);
  });

  it('the list of a cycle opened directly by its address reads that cycle', async () => {
    const { api } = await openDirectly('/admin/reports/c-1?page=2');

    expect(api.calls.resultsState[0].arguments).toEqual(['c-1']);
    expect(api.calls.report).toHaveLength(0);
  });

  it('the address without a cycle is the page that offers the cycles', async () => {
    const { api } = await openDirectly('/admin/reports');

    expect(api.calls.cycles).toHaveLength(1);
    expect(api.calls.resultsState).toHaveLength(0);
  });

  it('every address has a title, none built from a result or a count', () => {
    expect(REPORTS_ROUTES.map((route) => route.title)).toEqual([
      'Reports',
      'Reports',
      'Report',
    ]);
  });
});
