import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import type { LandingPage } from '@orbit360/contract';
import type { Subscription } from 'rxjs';
import { AssignmentsApi } from '../data/assignments.api';

/**
 * What My surveys has to show: exactly one of four states. A refusal, or
 * no answer at all, is always `FAILED`; only an answer that holds no entry is
 * `NOTHING`, so a failed load can never be shown as nothing assigned.
 */
export type LandingState =
  | { readonly kind: 'LOADING' }
  | { readonly kind: 'LIST'; readonly page: LandingPage }
  | { readonly kind: 'NOTHING'; readonly page: LandingPage }
  | { readonly kind: 'FAILED'; readonly failure: unknown };

const LOADING: LandingState = { kind: 'LOADING' };

/** Holds the answer of the route exactly as the server last sent it, in the server's order. */
@Injectable()
export class LandingStore {
  private readonly api = inject(AssignmentsApi);
  private readonly held = signal<LandingState>(LOADING);
  private reading: Subscription | null = null;

  readonly state = this.held.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.reading?.unsubscribe());
  }

  /** Reads everything asked of the signed-in person. Also "Try again". */
  load(): void {
    this.reading?.unsubscribe();
    this.held.set(LOADING);
    this.reading = this.api.landing().subscribe({
      next: (page) =>
        this.held.set({
          kind: page.items.length > 0 ? 'LIST' : 'NOTHING',
          page,
        }),
      error: (failure: unknown) => this.held.set({ kind: 'FAILED', failure }),
    });
  }
}
