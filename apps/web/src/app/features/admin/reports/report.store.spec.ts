import { TestBed } from '@angular/core/testing';
import type { UserRole } from '@orbit360/contract';
import { AISHA_REPORT } from '../../reports/report-view/testing/report-fixtures';
import { ReportStore } from './report.store';
import {
  CYCLE,
  OTHER_CYCLE,
  RATEE,
  ReportsApiStandIn,
  answer,
  refuse,
  results,
  standIns,
} from './testing/reports-api.stand-in';

function setUp(role: UserRole = 'HR_ADMIN') {
  const api = new ReportsApiStandIn();
  TestBed.configureTestingModule({
    providers: [ReportStore, ...standIns(api, role)],
  });
  return { api, store: TestBed.inject(ReportStore) };
}

describe('ReportStore', () => {
  it('is loading, and nothing else, until both answers are in', () => {
    const { api, store } = setUp();

    store.load(CYCLE, RATEE);
    expect(store.report()).toEqual({ kind: 'LOADING' });
    expect(api.calls.report[0].arguments).toEqual([CYCLE, RATEE]);
    expect(api.calls.resultsState[0].arguments).toEqual([CYCLE]);

    answer(api.calls.report, AISHA_REPORT);
    expect(store.report()).toEqual({ kind: 'LOADING' });

    answer(api.calls.resultsState, results());
    expect(store.report()).toEqual({ kind: 'CONTENT', value: AISHA_REPORT });
  });

  it('is failed, with the code, the details and the request identifier, when the report is refused', () => {
    const { api, store } = setUp();

    store.load(CYCLE, RATEE);
    refuse(api.calls.report, 'REPORT_RESULTS_NOT_READY', {
      resultsStatus: 'FAILED',
    });

    expect(store.report()).toEqual({
      kind: 'FAILED',
      code: 'REPORT_RESULTS_NOT_READY',
      details: { resultsStatus: 'FAILED' },
      requestId: 'req-7',
    });
  });

  it('has no code when no answer arrived at all', () => {
    const { api, store } = setUp();

    store.load(CYCLE, RATEE);
    refuse(api.calls.report, null);

    expect(store.report()).toEqual({
      kind: 'FAILED',
      code: null,
      details: undefined,
      requestId: null,
    });
  });

  it('offers the place for the export to an administrator while the results are computed', () => {
    const { api, store } = setUp('HR_ADMIN');

    store.load(CYCLE, RATEE);
    expect(store.exportOffered()).toBe(false);

    answer(api.calls.report, AISHA_REPORT);
    answer(api.calls.resultsState, results());

    expect(store.exportOffered()).toBe(true);
    expect(store.computingAgain()).toBe(false);
  });

  it('shows the earlier report and offers no export while the results are computed again', () => {
    const { api, store } = setUp('SUPER_ADMIN');

    store.load(CYCLE, RATEE);
    answer(api.calls.report, AISHA_REPORT);
    answer(api.calls.resultsState, results({ resultsStatus: 'COMPUTING' }));

    expect(store.report().kind).toBe('CONTENT');
    expect(store.computingAgain()).toBe(true);
    expect(store.exportOffered()).toBe(false);
  });

  it.each<UserRole>(['STAFF', 'MANAGER'])(
    'offers no export to %s',
    (role) => {
      const { api, store } = setUp(role);

      store.load(CYCLE, RATEE);
      answer(api.calls.report, AISHA_REPORT);
      answer(api.calls.resultsState, results());

      expect(store.exportOffered()).toBe(false);
    },
  );

  it('shows the report and offers no export when the state of the results could not be read', () => {
    const { api, store } = setUp();

    store.load(CYCLE, RATEE);
    answer(api.calls.report, AISHA_REPORT);
    refuse(api.calls.resultsState, 'INTERNAL_ERROR');

    expect(store.report().kind).toBe('CONTENT');
    expect(store.exportOffered()).toBe(false);
    expect(store.computingAgain()).toBe(false);
  });

  it('a newer request replaces an older one, whose late answer changes nothing', () => {
    const { api, store } = setUp();

    store.load(CYCLE, RATEE);
    const [slowReport] = api.calls.report;
    const [slowState] = api.calls.resultsState;
    store.load(OTHER_CYCLE, RATEE);

    slowReport.answer.next(AISHA_REPORT);
    slowReport.answer.complete();
    slowState.answer.next(results());
    slowState.answer.complete();

    expect(store.report()).toEqual({ kind: 'LOADING' });
    expect(slowReport.answer.observed).toBe(false);
  });
});
