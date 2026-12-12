import { TestBed } from '@angular/core/testing';
import type {
  CycleResultsDetail,
  IsoDateTime,
  OrgUnitId,
  Page,
  RateeReportSummary,
  UserId,
  UserRole,
  OrgLevelId
} from '@orbit360/contract';
import { DEFAULT_QUERY } from './list-query';
import { ReportsStore, type ReportsView, viewOf } from './reports.store';
import {
  CYCLE,
  OTHER_CYCLE,
  ReportsApiStandIn,
  answer,
  refuse,
  results,
  standIns,
} from './testing/reports-api.stand-in';

const EARLIER = '2026-06-26T06:32:00.000Z' as IsoDateTime;
const LATER = '2026-06-27T01:00:00.000Z' as IsoDateTime;

const NOT_COMPUTED = results({
  resultsStatus: 'NOT_COMPUTED',
  resultsComputedAt: null,
  excludedAnswerCount: null,
});
const FIRST_COMPUTING = results({
  resultsStatus: 'COMPUTING',
  resultsComputedAt: null,
  excludedAnswerCount: null,
  canRecompute: false,
});
const COMPUTING_AGAIN = results({
  resultsStatus: 'COMPUTING',
  canRecompute: false,
});
const FAILED = results({
  resultsStatus: 'FAILED',
  resultsComputedAt: null,
  excludedAnswerCount: null,
  resultsFailureReason: 'The peer group records a minimum of 2.',
});

const row = (id: string, displayName: string): RateeReportSummary => ({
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
});

const page = (
  items: readonly RateeReportSummary[] = [row('aisha', 'Aisha Redfern')],
  total = 124,
): Page<RateeReportSummary> => ({ items, total, page: 1, pageSize: 50 });

function setUp(role: UserRole = 'HR_ADMIN') {
  const api = new ReportsApiStandIn();
  TestBed.configureTestingModule({
    providers: [ReportsStore, ...standIns(api, role)],
  });
  return { api, store: TestBed.inject(ReportsStore) };
}

/** A store that has read cycle A's state and, where it has results, its first page. */
function opened(detail: CycleResultsDetail = results(), role?: UserRole) {
  const { api, store } = setUp(role);
  store.open(CYCLE, DEFAULT_QUERY);
  answer(api.calls.resultsState, detail);
  if (detail.resultsComputedAt) {
    answer(api.calls.ratees, page());
  }
  return { api, store };
}

describe('viewOf', () => {
  it.each<[string, Partial<CycleResultsDetail>, ReportsView]>([
    [
      'a draft',
      { cycleStatus: 'DRAFT', resultsStatus: null, resultsComputedAt: null },
      'NOT_CLOSED',
    ],
    [
      'an active cycle',
      { cycleStatus: 'ACTIVE', resultsStatus: null, resultsComputedAt: null },
      'NOT_CLOSED',
    ],
    [
      'closed, not computed',
      { resultsStatus: 'NOT_COMPUTED', resultsComputedAt: null },
      'NOT_COMPUTED',
    ],
    [
      'being computed for the first time',
      { resultsStatus: 'COMPUTING', resultsComputedAt: null },
      'FIRST_COMPUTING',
    ],
    [
      'failed, with no earlier results',
      { resultsStatus: 'FAILED', resultsComputedAt: null },
      'FAILED',
    ],
    ['computed', { resultsStatus: 'COMPUTED' }, 'LISTING'],
    ['being computed again', { resultsStatus: 'COMPUTING' }, 'LISTING'],
    [
      'computed, the latest attempt failed',
      {
        resultsStatus: 'COMPUTED',
        resultsFailureReason: 'interrupted by restart',
      },
      'LISTING',
    ],
    [
      'archived, with its results',
      { cycleStatus: 'ARCHIVED', resultsStatus: 'COMPUTED' },
      'LISTING',
    ],
  ])('%s gives %s', (_state, extra, view) => {
    expect(viewOf(results(extra))).toBe(view);
  });
});

describe('ReportsStore', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  describe('reading a cycle', () => {
    it('with no cycle in the address asks for nothing about any cycle', () => {
      const { api, store } = setUp();

      store.open(null, DEFAULT_QUERY);

      expect(store.view()).toBe('CHOOSING');
      expect(api.calls.resultsState).toHaveLength(0);
      expect(api.calls.ratees).toHaveLength(0);
    });

    it('reads the state of the results first, and is reading until it has it', () => {
      const { api, store } = setUp();

      store.open(CYCLE, DEFAULT_QUERY);

      expect(store.view()).toBe('READING');
      expect(api.calls.resultsState[0].arguments).toEqual([CYCLE]);
      expect(api.calls.ratees).toHaveLength(0);
    });

    it('for an active cycle asks for no list at all', () => {
      const { api, store } = opened(
        results({
          cycleStatus: 'ACTIVE',
          resultsStatus: null,
          resultsComputedAt: null,
          canRecompute: false,
        }),
      );

      expect(store.view()).toBe('NOT_CLOSED');
      expect(api.calls.ratees).toHaveLength(0);
      vi.advanceTimersByTime(60_000);
      expect(api.calls.resultsState).toHaveLength(1);
    });

    it('for a cycle whose results failed asks for no list, and holds the reason as written', () => {
      const { api, store } = opened(FAILED);

      expect(store.view()).toBe('FAILED');
      expect(store.detail()?.resultsFailureReason).toBe(
        'The peer group records a minimum of 2.',
      );
      expect(api.calls.ratees).toHaveLength(0);
    });

    it('for computed results asks for the first page, with nothing that has no value', () => {
      const { api, store } = setUp();

      store.open(CYCLE, DEFAULT_QUERY);
      answer(api.calls.resultsState, results());

      expect(store.view()).toBe('LISTING');
      expect(store.list()).toEqual({ kind: 'LOADING' });
      expect(api.calls.ratees[0].arguments).toEqual([CYCLE, { page: 1 }]);

      answer(api.calls.ratees, page());
      expect(store.list()).toEqual({ kind: 'CONTENT', value: page() });
    });

    it('a failed read of the state is a failure, not an empty page', () => {
      const { api, store } = setUp();

      store.open(CYCLE, DEFAULT_QUERY);
      refuse(api.calls.resultsState, 'INTERNAL_ERROR');

      expect(store.view()).toBe('LOAD_FAILED');
      expect(store.failure()).toEqual({
        kind: 'FAILED',
        code: 'INTERNAL_ERROR',
        details: undefined,
        requestId: 'req-7',
      });

      store.retry();
      expect(store.view()).toBe('READING');
      expect(api.calls.resultsState).toHaveLength(2);
    });

    it('a failed read of the list is failed, never empty; trying again asks for the list alone', () => {
      const { api, store } = setUp();
      store.open(CYCLE, DEFAULT_QUERY);
      answer(api.calls.resultsState, results());

      refuse(api.calls.ratees, null);

      expect(store.list()).toEqual({
        kind: 'FAILED',
        code: null,
        details: undefined,
        requestId: null,
      });

      store.retry();
      expect(store.list()).toEqual({ kind: 'LOADING' });
      expect(api.calls.resultsState).toHaveLength(1);
      expect(api.calls.ratees).toHaveLength(2);
    });

    it('a search that matches nobody is empty', () => {
      const { api, store } = setUp();
      store.open(CYCLE, { ...DEFAULT_QUERY, search: 'zz' });
      answer(api.calls.resultsState, results());

      answer(api.calls.ratees, page([], 0));

      expect(store.list()).toEqual({ kind: 'EMPTY' });
    });
  });

  describe('the address drives the list', () => {
    it('sends the page, the search and the order the address names', () => {
      const { api, store } = setUp();

      store.open(CYCLE, {
        page: 2,
        search: 'tan',
        sort: 'completion',
        direction: 'desc',
      });
      answer(api.calls.resultsState, results());

      expect(api.calls.ratees[0].arguments).toEqual([
        CYCLE,
        { page: 2, search: 'tan', sort: 'completion', direction: 'desc' },
      ]);
    });

    it('a change of page in the same cycle reads the list again and not the state', () => {
      const { api, store } = opened();

      store.open(CYCLE, { ...DEFAULT_QUERY, page: 2 });

      expect(api.calls.resultsState).toHaveLength(1);
      expect(api.calls.ratees).toHaveLength(2);
      expect(api.calls.ratees[1].arguments).toEqual([CYCLE, { page: 2 }]);
    });

    it('the same address again asks for nothing more', () => {
      const { api, store } = opened();

      store.open(CYCLE, { ...DEFAULT_QUERY });

      expect(api.calls.resultsState).toHaveLength(1);
      expect(api.calls.ratees).toHaveLength(1);
    });

    it('a change of page while the state is still being read waits for it, and the list is then asked for with that page', () => {
      const { api, store } = setUp();
      store.open(CYCLE, DEFAULT_QUERY);

      store.open(CYCLE, { ...DEFAULT_QUERY, page: 3 });
      expect(api.calls.resultsState).toHaveLength(1);

      answer(api.calls.resultsState, results());
      expect(api.calls.ratees[0].arguments).toEqual([CYCLE, { page: 3 }]);
    });

    it('another cycle is read afresh, and a late answer for the cycle that was left changes nothing', () => {
      const { api, store } = setUp();
      store.open(CYCLE, DEFAULT_QUERY);
      const [slow] = api.calls.resultsState;

      store.open(OTHER_CYCLE, DEFAULT_QUERY);
      slow.answer.next(results());

      expect(store.view()).toBe('READING');
      expect(api.calls.resultsState[1].arguments).toEqual([OTHER_CYCLE]);
      expect(api.calls.ratees).toHaveLength(0);
    });

    it('back to no cycle stops everything', () => {
      const { api, store } = opened(FIRST_COMPUTING);

      store.open(null, DEFAULT_QUERY);
      vi.advanceTimersByTime(60_000);

      expect(store.view()).toBe('CHOOSING');
      expect(api.calls.resultsState).toHaveLength(1);
    });
  });

  describe('compute again', () => {
    it('starts the computation, then reads the state every 2 seconds until it ends', () => {
      const { api, store } = opened(FAILED);

      store.computeAgain();
      expect(store.starting()).toBe(true);
      expect(api.calls.computeAgain[0].arguments).toEqual([CYCLE]);

      answer(api.calls.computeAgain, FIRST_COMPUTING);
      expect(store.starting()).toBe(false);
      expect(store.view()).toBe('FIRST_COMPUTING');
      expect(store.said()).toBe('The results are being computed.');

      vi.advanceTimersByTime(1_999);
      expect(api.calls.resultsState).toHaveLength(1);
      vi.advanceTimersByTime(1);
      expect(api.calls.resultsState).toHaveLength(2);

      answer(api.calls.resultsState, FIRST_COMPUTING);
      vi.advanceTimersByTime(2_000);
      expect(api.calls.resultsState).toHaveLength(3);

      answer(api.calls.resultsState, results({ resultsComputedAt: LATER }));
      expect(store.view()).toBe('LISTING');
      expect(store.said()).toBe('Results computed');
      expect(api.calls.ratees).toHaveLength(1);

      vi.advanceTimersByTime(60_000);
      expect(api.calls.resultsState).toHaveLength(3);
    });

    it('a computation that had ended by the time the request was answered is said to have ended, and the list is read again', () => {
      const { api, store } = opened();

      store.computeAgain();
      answer(api.calls.computeAgain, results({ resultsComputedAt: LATER }));

      expect(store.said()).toBe('Results computed');
      expect(api.calls.ratees).toHaveLength(2);
      vi.advanceTimersByTime(10_000);
      expect(api.calls.resultsState).toHaveLength(1);
    });

    it('ignores a second press while the request is out', () => {
      const { api, store } = opened(NOT_COMPUTED);

      store.computeAgain();
      store.computeAgain();

      expect(api.calls.computeAgain).toHaveLength(1);
    });

    it('reads the state every 5 seconds once half a minute has passed', () => {
      const { api, store } = opened(NOT_COMPUTED);
      store.computeAgain();
      answer(api.calls.computeAgain, FIRST_COMPUTING);

      for (let elapsed = 0; elapsed < 30_000; elapsed += 2_000) {
        vi.advanceTimersByTime(2_000);
        answer(api.calls.resultsState, FIRST_COMPUTING);
      }
      const asked = api.calls.resultsState.length;

      vi.advanceTimersByTime(4_999);
      expect(api.calls.resultsState).toHaveLength(asked);
      vi.advanceTimersByTime(1);
      expect(api.calls.resultsState).toHaveLength(asked + 1);
    });

    it('a first computation that fails ends as failed, and says so', () => {
      const { api, store } = opened(NOT_COMPUTED);
      store.computeAgain();
      answer(api.calls.computeAgain, FIRST_COMPUTING);

      vi.advanceTimersByTime(2_000);
      answer(api.calls.resultsState, FAILED);

      expect(store.view()).toBe('FAILED');
      expect(store.said()).toBe('The results could not be computed.');
      expect(api.calls.ratees).toHaveLength(0);
    });

    it('while results are computed again the earlier list stays, and no export is offered', () => {
      const { api, store } = opened();
      expect(store.exportOffered()).toBe(true);

      store.computeAgain();
      answer(api.calls.computeAgain, COMPUTING_AGAIN);

      expect(store.view()).toBe('LISTING');
      expect(store.computing()).toBe(true);
      expect(store.list()).toEqual({ kind: 'CONTENT', value: page() });
      expect(store.exportOffered()).toBe(false);
      expect(api.calls.ratees).toHaveLength(1);
    });

    it('when the recomputation ends the list is read again and the export is offered again', () => {
      const { api, store } = opened();
      store.computeAgain();
      answer(api.calls.computeAgain, COMPUTING_AGAIN);

      vi.advanceTimersByTime(2_000);
      answer(api.calls.resultsState, results({ resultsComputedAt: LATER }));

      expect(store.said()).toBe('Results computed');
      expect(api.calls.ratees).toHaveLength(2);
      answer(api.calls.ratees, page());
      expect(store.exportOffered()).toBe(true);
    });

    it('a recomputation that fails keeps the earlier results and says that the latest attempt failed', () => {
      const { api, store } = opened();
      store.computeAgain();
      answer(api.calls.computeAgain, COMPUTING_AGAIN);

      vi.advanceTimersByTime(2_000);
      answer(
        api.calls.resultsState,
        results({
          resultsComputedAt: EARLIER,
          resultsFailureReason: 'interrupted by restart',
        }),
      );

      expect(store.view()).toBe('LISTING');
      expect(store.said()).toBe(
        'Computing again failed. The earlier results are shown.',
      );
      expect(store.detail()?.resultsFailureReason).toBe(
        'interrupted by restart',
      );
    });

    it('a computation already in progress is not an error: the page says so and starts reading the state', () => {
      const { api, store } = opened(NOT_COMPUTED);

      store.computeAgain();
      refuse(api.calls.computeAgain, 'RESULTS_COMPUTATION_IN_PROGRESS');

      expect(store.refusal()).toBeNull();
      expect(store.said()).toBe('The results are already being computed.');
      expect(api.calls.resultsState).toHaveLength(2);

      answer(api.calls.resultsState, FIRST_COMPUTING);
      expect(store.view()).toBe('FIRST_COMPUTING');
      vi.advanceTimersByTime(2_000);
      expect(api.calls.resultsState).toHaveLength(3);
    });

    it('any other refusal is held for the page to word by its code, and nothing else changes', () => {
      const { api, store } = opened(FAILED);

      store.computeAgain();
      refuse(api.calls.computeAgain, 'RESULTS_NOT_RECOMPUTABLE', {
        cycleStatus: 'ARCHIVED',
      });

      expect(store.starting()).toBe(false);
      expect(store.refusal()).toEqual({
        code: 'RESULTS_NOT_RECOMPUTABLE',
        details: { cycleStatus: 'ARCHIVED' },
        requestId: 'req-7',
      });
      expect(store.view()).toBe('FAILED');
      vi.advanceTimersByTime(10_000);
      expect(api.calls.resultsState).toHaveLength(1);
    });

    it('a cycle found being computed is watched without anyone pressing anything', () => {
      const { api } = opened(FIRST_COMPUTING);

      vi.advanceTimersByTime(2_000);

      expect(api.calls.resultsState).toHaveLength(2);
    });
  });

  describe('a check that fails while results are computed', () => {
    it('keeps what the page shows, says that it is checking again, and goes on', () => {
      const { api, store } = opened(FIRST_COMPUTING);

      vi.advanceTimersByTime(2_000);
      refuse(api.calls.resultsState, null);

      expect(store.view()).toBe('FIRST_COMPUTING');
      expect(store.checking()).toBe('RETRYING');

      vi.advanceTimersByTime(2_000);
      answer(api.calls.resultsState, FIRST_COMPUTING);
      expect(store.checking()).toBe('OK');
    });

    it('stops asking after five failures in a row, and asks again when told to', () => {
      const { api, store } = opened(FIRST_COMPUTING);

      for (let failure = 0; failure < 5; failure += 1) {
        vi.advanceTimersByTime(5_000);
        refuse(api.calls.resultsState, 'SERVICE_UNAVAILABLE');
      }
      expect(store.checking()).toBe('STOPPED');
      const asked = api.calls.resultsState.length;

      vi.advanceTimersByTime(60_000);
      expect(api.calls.resultsState).toHaveLength(asked);

      store.checkAgain();
      expect(api.calls.resultsState).toHaveLength(asked + 1);
      answer(api.calls.resultsState, results({ resultsComputedAt: LATER }));
      expect(store.checking()).toBe('OK');
      expect(store.view()).toBe('LISTING');
    });
  });

  describe('the export’s place', () => {
    it('is offered to an administrator while the results are computed', () => {
      expect(opened().store.exportOffered()).toBe(true);
    });

    it.each([
      ['not computed', NOT_COMPUTED],
      ['being computed for the first time', FIRST_COMPUTING],
      ['being computed again', COMPUTING_AGAIN],
      ['failed', FAILED],
    ])('is not offered while the results are %s', (_state, detail) => {
      expect(opened(detail).store.exportOffered()).toBe(false);
    });

    it.each<UserRole>(['STAFF', 'MANAGER'])('is not offered to %s', (role) => {
      expect(opened(results(), role).store.exportOffered()).toBe(false);
    });
  });

  describe('the cycle chooser', () => {
    it('reads the cycles once, and holds them for the chooser', () => {
      const { api, store } = setUp();

      store.loadCycles();
      expect(store.cycles()).toEqual({ kind: 'LOADING' });
      // Through the access file: archived cycles too, the latest end date first.
      expect(api.calls.cycles[0].arguments).toEqual([
        {
          includeArchived: true,
          sort: 'endDate',
          direction: 'desc',
          pageSize: 100,
        },
      ]);

      answer(api.calls.cycles, { items: [], total: 0, page: 1, pageSize: 100 });
      expect(store.cycles()).toEqual({ kind: 'CONTENT', value: [] });
    });

    it('holds a failure to read them as a failure', () => {
      const { api, store } = setUp();

      store.loadCycles();
      refuse(api.calls.cycles, 'INTERNAL_ERROR');

      expect(store.cycles().kind).toBe('FAILED');
    });
  });
});
