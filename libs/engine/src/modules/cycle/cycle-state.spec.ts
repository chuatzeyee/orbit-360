import { CYCLE_STATUSES, type CycleStatus } from '@orbit360/contract';
import {
  NEED_BY_ROUTE,
  codeForWrongState,
  refusalOfRelease,
  refusalOfWithdrawal,
  resultsAreReady,
} from './cycle-state';

/** The routes of the contract's cycle document that change a cycle, by the word a wrong state gives (its section 2). */
const NOT_DRAFT_ROUTES = [4, 5, 14, 15, 16, 18, 19, 20, 21, 22, 23];
const TRANSITION_ROUTES = [7, 8, 9, 10, 11, 12];
/** The routes that read, or create, and so claim no cycle. */
const READING_ROUTES = [1, 2, 3, 6, 13, 17, 24, 25, 26];

const NEEDED: Readonly<Record<number, CycleStatus>> = {
  7: 'DRAFT',
  8: 'ACTIVE',
  9: 'ACTIVE',
  10: 'CLOSED',
  11: 'CLOSED',
  12: 'CLOSED',
};

describe('what state each route needs, and what a wrong state is called', () => {
  it('every one of the twenty-six routes either claims a state or claims nothing', () => {
    const claiming = Object.keys(NEED_BY_ROUTE).map(Number);

    expect([...claiming, ...READING_ROUTES].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 26 }, (_, index) => index + 1),
    );
    expect(claiming.sort((a, b) => a - b)).toEqual(
      [...NOT_DRAFT_ROUTES, ...TRANSITION_ROUTES].sort((a, b) => a - b),
    );
  });

  it.each(NOT_DRAFT_ROUTES)(
    'route %i needs a draft and answers CYCLE_NOT_DRAFT for an active or closed cycle',
    (route) => {
      const need = NEED_BY_ROUTE[route];

      expect(need.status).toBe('DRAFT');
      expect(codeForWrongState(need, 'DRAFT')).toBeNull();
      expect(codeForWrongState(need, 'ACTIVE')).toBe('CYCLE_NOT_DRAFT');
      expect(codeForWrongState(need, 'CLOSED')).toBe('CYCLE_NOT_DRAFT');
    },
  );

  it.each(TRANSITION_ROUTES)(
    'route %i answers CYCLE_TRANSITION_NOT_ALLOWED for every state but the one it needs',
    (route) => {
      const need = NEED_BY_ROUTE[route];

      expect(need.status).toBe(NEEDED[route]);
      for (const status of CYCLE_STATUSES.filter(
        (each) => each !== 'ARCHIVED',
      )) {
        expect(codeForWrongState(need, status)).toBe(
          status === NEEDED[route] ? null : 'CYCLE_TRANSITION_NOT_ALLOWED',
        );
      }
    },
  );

  it.each([...NOT_DRAFT_ROUTES, ...TRANSITION_ROUTES])(
    'route %i answers CYCLE_ARCHIVED for an archived cycle, before any other word of state',
    (route) => {
      expect(codeForWrongState(NEED_BY_ROUTE[route], 'ARCHIVED')).toBe(
        'CYCLE_ARCHIVED',
      );
    },
  );
});

describe('whether results are ready', () => {
  const at = new Date('2026-12-20T02:00:00Z');

  it('ready when a computation is in place and none is running', () => {
    expect(
      resultsAreReady({ resultsStatus: 'COMPUTED', resultsComputedAt: at }),
    ).toBe(true);
  });

  it.each([
    ['NOT_COMPUTED', null],
    ['COMPUTING', null],
    ['COMPUTING', at],
    ['FAILED', null],
    [null, null],
  ] as const)(
    'not ready when the state is %s and the time of computation is %s',
    (resultsStatus, resultsComputedAt) => {
      expect(resultsAreReady({ resultsStatus, resultsComputedAt })).toBe(false);
    },
  );
});

describe('the guards of release and withdrawal', () => {
  const ready = {
    resultsStatus: 'COMPUTED',
    resultsComputedAt: new Date('2026-12-20T02:00:00Z'),
  } as const;

  it('results that are ready and not released may be released', () => {
    expect(refusalOfRelease({ ...ready, resultsReleased: false })).toBeNull();
  });

  it('results that are not ready are refused as not ready', () => {
    expect(
      refusalOfRelease({
        resultsStatus: 'FAILED',
        resultsComputedAt: null,
        resultsReleased: false,
      }),
    ).toBe('CYCLE_RESULTS_NOT_READY');
  });

  it('"already released" is tested before "not ready", so a repeat reads as done while results are computed again', () => {
    expect(
      refusalOfRelease({
        resultsStatus: 'COMPUTING',
        resultsComputedAt: ready.resultsComputedAt,
        resultsReleased: true,
      }),
    ).toBe('CYCLE_RESULTS_ALREADY_RELEASED');
  });

  it('a release may be withdrawn whether or not results are ready', () => {
    expect(refusalOfWithdrawal({ resultsReleased: true })).toBeNull();
  });

  it('withdrawing what is not released is refused', () => {
    expect(refusalOfWithdrawal({ resultsReleased: false })).toBe(
      'CYCLE_RESULTS_NOT_RELEASED',
    );
  });
});
