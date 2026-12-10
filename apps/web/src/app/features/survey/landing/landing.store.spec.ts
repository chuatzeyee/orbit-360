import { TestBed } from '@angular/core/testing';
import type { LandingPage } from '@orbit360/contract';
import { Subject } from 'rxjs';
import { NoAnswer } from '../../../core/api/api-failure';
import { AssignmentsApi } from '../data/assignments.api';
import {
  aLandingPage,
  anEntry,
  refused,
} from '../testing/assignments.fixture';
import { LandingStore } from './landing.store';

function setUp() {
  const reads: Subject<LandingPage>[] = [];
  const landing = vi.fn(() => {
    const answer = new Subject<LandingPage>();
    reads.push(answer);
    return answer;
  });
  TestBed.configureTestingModule({
    providers: [LandingStore, { provide: AssignmentsApi, useValue: { landing } }],
  });
  return { store: TestBed.inject(LandingStore), reads, landing };
}

describe('LandingStore: four states and no fifth', () => {
  it('is loading from the moment it is asked, and reads the route', () => {
    const { store, landing } = setUp();

    store.load();

    expect(store.state()).toEqual({ kind: 'LOADING' });
    expect(landing).toHaveBeenCalledTimes(1);
  });

  it('holds the list exactly as the server sent it, in the server’s order', () => {
    const { store, reads } = setUp();
    const page = aLandingPage([anEntry()]);
    store.load();

    reads[0].next(page);

    expect(store.state()).toEqual({ kind: 'LIST', page });
  });

  it('an answer with no entry, and nothing else, is "nothing assigned"', () => {
    const { store, reads } = setUp();
    const page = aLandingPage([]);
    store.load();

    reads[0].next(page);

    expect(store.state()).toEqual({ kind: 'NOTHING', page });
  });

  it.each([
    ['no answer at all', new NoAnswer()],
    ['an unexpected failure', refused('INTERNAL_ERROR')],
    ['a survey version that cannot be read', refused('SURVEY_VERSION_UNREADABLE')],
  ])(
    '%s is "failed", and never "nothing assigned"',
    (_name, failure) => {
      const { store, reads } = setUp();
      store.load();

      reads[0].error(failure);

      expect(store.state()).toEqual({ kind: 'FAILED', failure });
    },
  );

  it('"Try again" reads the list again', () => {
    const { store, reads } = setUp();
    store.load();
    reads[0].error(new NoAnswer());

    store.load();
    expect(store.state()).toEqual({ kind: 'LOADING' });
    reads[1].next(aLandingPage([anEntry()]));

    expect(store.state().kind).toBe('LIST');
  });
});
