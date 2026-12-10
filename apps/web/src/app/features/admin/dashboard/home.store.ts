import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { type AdminHome, type CycleId, isId } from '@orbit360/contract';
import type { Subscription } from 'rxjs';
import { ApiFailure } from '../../../core/api/api-failure';
import { AdminHomeApi } from './admin-home.api';

/**
 * What the administrators' home has to show: exactly one of four states. "No cycle" is content, with its own headline; there is no empty state.
 */
export type HomeState =
  | { readonly kind: 'LOADING' }
  | { readonly kind: 'CONTENT'; readonly home: AdminHome }
  | { readonly kind: 'NOT_FOUND' }
  | { readonly kind: 'FAILED'; readonly error: unknown };

const LOADING: HomeState = { kind: 'LOADING' };
const NOT_FOUND: HomeState = { kind: 'NOT_FOUND' };

/**
 * Holds the answer of the route exactly as the server last sent it. It never alters a
 * figure, and a figure that could not be read is never held as nought.
 */
@Injectable()
export class HomeStore {
  private readonly api = inject(AdminHomeApi);
  private readonly held = signal<HomeState>(LOADING);
  private asked: string | undefined;
  private reading: Subscription | null = null;

  readonly state = this.held.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.reading?.unsubscribe());
  }

  /** Reads the home for the cycle the address names, or for the one the rule chooses. */
  load(cycle: string | undefined): void {
    // A newer question replaces the one in flight, so that a late answer is dropped.
    this.reading?.unsubscribe();
    this.asked = cycle;
    if (cycle !== undefined && !isId<CycleId>(cycle)) {
      this.held.set(NOT_FOUND);
      return;
    }
    this.held.set(LOADING);
    this.reading = this.api.home(cycle).subscribe({
      next: (home) => this.held.set({ kind: 'CONTENT', home }),
      error: (error: unknown) =>
        this.held.set(
          // Only a cycle that was named can be missing: with none named, "not found"
          // says that the read itself has no answer, which is a failure.
          cycle !== undefined &&
            error instanceof ApiFailure &&
            error.code === 'NOT_FOUND'
            ? NOT_FOUND
            : { kind: 'FAILED', error },
        ),
    });
  }

  tryAgain(): void {
    this.load(this.asked);
  }
}
