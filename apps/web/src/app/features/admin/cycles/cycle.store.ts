import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { type CycleDetail, type CycleId, isId } from '@orbit360/contract';
import { Subject, catchError, map, of, switchMap } from 'rxjs';
import { ApiFailure } from '../../../core/api/api-failure';
import { leavesCycleStale } from './cycle-messages';
import { CyclesApi } from './cycles.api';

/** The four things the pages of one cycle can be shown. */
export type CycleState =
  | { readonly kind: 'LOADING' }
  | { readonly kind: 'READY'; readonly cycle: CycleDetail }
  | { readonly kind: 'NOT_FOUND' }
  | { readonly kind: 'FAILED'; readonly failure: unknown };

const LOADING: CycleState = { kind: 'LOADING' };
const NOT_FOUND: CycleState = { kind: 'NOT_FOUND' };

const isNotFound = (failure: unknown): boolean =>
  failure instanceof ApiFailure && failure.code === 'NOT_FOUND';

/**
 * The cycle a page is about, exactly as the server last sent it. Provided on the
 * `:cycleId` route, so that every page of one cycle shares it and it is discarded on
 * leaving. Nothing here guesses: an action's answer replaces the cycle, and a refusal
 * which says the cycle is not as shown makes the store read it again.
 */
@Injectable()
export class CycleStore {
  private readonly api = inject(CyclesApi);
  private readonly held = signal<CycleState>(LOADING);
  private readonly asked = new Subject<CycleId>();
  private cycleId: CycleId | null = null;

  readonly state = this.held.asReadonly();
  /** The cycle, once it is known; null while it is not. */
  readonly cycle = computed(() => {
    const state = this.held();
    return state.kind === 'READY' ? state.cycle : null;
  });

  constructor() {
    this.asked
      .pipe(
        // A newer read cancels the one in flight: an older answer never overwrites it.
        switchMap((cycleId) =>
          this.api.read(cycleId).pipe(
            map((cycle): CycleState => ({ kind: 'READY', cycle })),
            catchError((failure: unknown) => of(this.afterFailure(failure))),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.held.set(state));
  }

  /** Opens the cycle the address names. One that is not an identifier in form asks the server nothing. */
  open(cycleId: string): void {
    if (!isId<CycleId>(cycleId)) {
      this.cycleId = null;
      this.held.set(NOT_FOUND);
      return;
    }
    this.cycleId = cycleId;
    this.tryAgain();
  }

  /** "Try again": the cycle is loading once more. */
  tryAgain(): void {
    if (this.cycleId) {
      this.held.set(LOADING);
      this.asked.next(this.cycleId);
    }
  }

  /** The answer of an action that changed the cycle: the cycle as it now stands. */
  apply(cycle: CycleDetail): void {
    this.held.set({ kind: 'READY', cycle });
  }

  /** Reads the cycle again after a change that answered with something else. The page goes on showing it. */
  reload(): void {
    if (this.cycleId) {
      this.asked.next(this.cycleId);
    }
  }

  /** An action was refused: where the refusal says the cycle is not as shown, it is read again. */
  refused(failure: unknown): void {
    if (leavesCycleStale(failure)) {
      this.reload();
    }
  }

  private afterFailure(failure: unknown): CycleState {
    if (isNotFound(failure)) {
      return NOT_FOUND;
    }
    // A failed re-read leaves the cycle as the server last reported it.
    const state = this.held();
    return state.kind === 'READY' ? state : { kind: 'FAILED', failure };
  }
}
