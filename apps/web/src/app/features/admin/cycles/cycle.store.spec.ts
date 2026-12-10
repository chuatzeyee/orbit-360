import { TestBed } from '@angular/core/testing';
import type { CycleDetail } from '@orbit360/contract';
import { Subject } from 'rxjs';
import { NoAnswer } from '../../../core/api/api-failure';
import { CycleStore } from './cycle.store';
import { CYCLE, aCycle, aRefusal, anActiveCycle } from './cycle.testing';
import { CyclesApi } from './cycles.api';

function setUp() {
  const reads: Subject<CycleDetail>[] = [];
  const api = {
    read: vi.fn(() => {
      const answer = new Subject<CycleDetail>();
      reads.push(answer);
      return answer;
    }),
  };
  TestBed.configureTestingModule({
    providers: [CycleStore, { provide: CyclesApi, useValue: api }],
  });
  return { store: TestBed.inject(CycleStore), api, reads };
}

describe('CycleStore', () => {
  it('is loading from the moment a cycle is opened until the route answers, then holds the cycle as sent', () => {
    const { store, api, reads } = setUp();
    const cycle = aCycle();

    store.open(CYCLE);
    expect(store.state()).toEqual({ kind: 'LOADING' });
    expect(api.read).toHaveBeenCalledWith(CYCLE);

    reads[0].next(cycle);
    expect(store.state()).toEqual({ kind: 'READY', cycle });
    expect(store.cycle()).toBe(cycle);
  });

  it('an unknown cycle is not found', () => {
    const { store, reads } = setUp();

    store.open(CYCLE);
    reads[0].error(aRefusal('NOT_FOUND', undefined, 404));

    expect(store.state()).toEqual({ kind: 'NOT_FOUND' });
    expect(store.cycle()).toBeNull();
  });

  it('an address whose identifier is not well formed is not found, and asks the server nothing', () => {
    const { store, api } = setUp();

    store.open('new-cycle');

    expect(store.state()).toEqual({ kind: 'NOT_FOUND' });
    expect(api.read).not.toHaveBeenCalled();
  });

  it('a load that fails is failed, with what failed, and "Try again" loads once more', () => {
    const { store, reads } = setUp();
    const failure = new NoAnswer();

    store.open(CYCLE);
    reads[0].error(failure);
    expect(store.state()).toEqual({ kind: 'FAILED', failure });

    store.tryAgain();
    expect(store.state()).toEqual({ kind: 'LOADING' });
    reads[1].next(aCycle());
    expect(store.state().kind).toBe('READY');
  });

  it('apply replaces the cycle with the answer of an action, and no second read is made', () => {
    const { store, api, reads } = setUp();
    store.open(CYCLE);
    reads[0].next(aCycle());
    const active = anActiveCycle();

    store.apply(active);

    expect(store.cycle()).toBe(active);
    expect(api.read).toHaveBeenCalledTimes(1);
  });

  it('reload reads the cycle again and goes on showing it meanwhile', () => {
    const { store, reads } = setUp();
    store.open(CYCLE);
    const draft = aCycle();
    reads[0].next(draft);

    store.reload();
    expect(store.cycle()).toBe(draft);

    const withReviewees = aCycle({ rateeCount: 2 });
    reads[1].next(withReviewees);
    expect(store.cycle()).toBe(withReviewees);
  });

  it('a refusal that says the cycle is not as shown makes the store read it again', () => {
    const { store, api, reads } = setUp();
    store.open(CYCLE);
    reads[0].next(aCycle());

    store.refused(aRefusal('CYCLE_NOT_DRAFT', { status: 'ACTIVE' }));
    expect(api.read).toHaveBeenCalledTimes(2);
    reads[1].next(anActiveCycle());
    expect(store.cycle()?.status).toBe('ACTIVE');

    // A refusal that says nothing about the cycle's state changes nothing and asks nothing.
    store.refused(aRefusal('ASSIGNMENT_ALREADY_EXISTS'));
    expect(api.read).toHaveBeenCalledTimes(2);
  });

  it('a cycle that a colleague deleted is not found once it is read again', () => {
    const { store, reads } = setUp();
    store.open(CYCLE);
    reads[0].next(aCycle());

    store.reload();
    reads[1].error(aRefusal('NOT_FOUND', undefined, 404));

    expect(store.state()).toEqual({ kind: 'NOT_FOUND' });
  });

  it('a reload that fails leaves the cycle as the server last reported it', () => {
    const { store, reads } = setUp();
    store.open(CYCLE);
    const cycle = aCycle();
    reads[0].next(cycle);

    store.reload();
    reads[1].error(new NoAnswer());

    expect(store.state()).toEqual({ kind: 'READY', cycle });
  });

  it('drops the answer to an older read when a newer one has been asked', () => {
    const { store, reads } = setUp();
    store.open(CYCLE);
    reads[0].next(aCycle());

    store.reload();
    store.reload();
    const newer = aCycle({ rateeCount: 5 });
    reads[2].next(newer);
    reads[1].next(aCycle({ rateeCount: 1 }));

    expect(store.cycle()).toBe(newer);
  });
});
