import { TestBed } from '@angular/core/testing';
import type { AdminHome } from '@orbit360/contract';
import { Subject } from 'rxjs';
import { ApiFailure, NoAnswer } from '../../../core/api/api-failure';
import { AdminHomeApi } from './admin-home.api';
import { YEAR_END, aHome } from './home.testing';
import { HomeStore } from './home.store';

function setUp() {
  const reads: { cycleId?: string; answer: Subject<AdminHome> }[] = [];
  const home = vi.fn((cycleId?: string) => {
    const answer = new Subject<AdminHome>();
    reads.push({ cycleId, answer });
    return answer;
  });
  TestBed.configureTestingModule({
    providers: [HomeStore, { provide: AdminHomeApi, useValue: { home } }],
  });
  return { store: TestBed.inject(HomeStore), reads };
}

const notFound = new ApiFailure(
  404,
  'NOT_FOUND',
  'No such cycle.',
  undefined,
  'req-1',
);
const broken = new ApiFailure(
  500,
  'INTERNAL_ERROR',
  'Broken.',
  undefined,
  'req-2',
);

describe('HomeStore', () => {
  it('is loading from the moment it is asked, and holds no figure', () => {
    const { store, reads } = setUp();

    store.load(undefined);

    expect(store.state()).toEqual({ kind: 'LOADING' });
    expect(reads).toHaveLength(1);
    expect(reads[0].cycleId).toBeUndefined();
  });

  it('holds the answer exactly as the server sent it', () => {
    const { store, reads } = setUp();
    const home = aHome();
    store.load(undefined);

    reads[0].answer.next(home);

    const state = store.state();
    expect(state.kind).toBe('CONTENT');
    expect(state.kind === 'CONTENT' && state.home).toBe(home);
  });

  it('names the cycle the address holds', () => {
    const { store, reads } = setUp();

    store.load(YEAR_END);

    expect(reads[0].cycleId).toBe(YEAR_END);
  });

  it('a cycle the product does not have is not found, not a failure', () => {
    const { store, reads } = setUp();
    store.load(YEAR_END);

    reads[0].answer.error(notFound);

    expect(store.state()).toEqual({ kind: 'NOT_FOUND' });
  });

  it('with no cycle named there is no cycle to be missing: "not found" is then a failed read', () => {
    const { store, reads } = setUp();
    store.load(undefined);

    reads[0].answer.error(notFound);

    expect(store.state()).toEqual({ kind: 'FAILED', error: notFound });
  });

  it('an address that names no identifier in form is not found without asking the server', () => {
    const { store, reads } = setUp();

    store.load('not-a-cycle');

    expect(store.state()).toEqual({ kind: 'NOT_FOUND' });
    expect(reads).toHaveLength(0);
  });

  it.each([
    ['an unexpected failure', broken],
    ['no answer at all', new NoAnswer()],
  ])(
    '%s is a failed read, which keeps what failed',
    (_what, error) => {
      const { store, reads } = setUp();
      store.load(undefined);

      reads[0].answer.error(error);

      expect(store.state()).toEqual({ kind: 'FAILED', error });
    },
  );

  it('"Try again" reads once more, for the same cycle', () => {
    const { store, reads } = setUp();
    store.load(YEAR_END);
    reads[0].answer.error(broken);

    store.tryAgain();

    expect(store.state()).toEqual({ kind: 'LOADING' });
    expect(reads).toHaveLength(2);
    expect(reads[1].cycleId).toBe(YEAR_END);
  });

  it('an answer for a cycle that is no longer asked for never replaces the newer one', () => {
    const { store, reads } = setUp();
    store.load(undefined);
    store.load(YEAR_END);
    const newer = aHome();

    reads[1].answer.next(newer);
    reads[0].answer.next(aHome(null));

    const state = store.state();
    expect(state.kind === 'CONTENT' && state.home).toBe(newer);
  });
});
