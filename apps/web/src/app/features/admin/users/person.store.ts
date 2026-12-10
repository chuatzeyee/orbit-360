import {
  DestroyRef,
  Injectable,
  computed,
  inject,
  signal,
} from '@angular/core';
import { type PersonDetail, type UserId, isId } from '@orbit360/contract';
import type { Subscription } from 'rxjs';
import { ApiFailure } from '../../../core/api/api-failure';
import { PeopleApi } from './people.api';

/** What a page about one person has to show: exactly one of four states. */
export type PersonState =
  | { readonly kind: 'LOADING' }
  | { readonly kind: 'CONTENT'; readonly person: PersonDetail }
  | { readonly kind: 'NOT_FOUND' }
  | { readonly kind: 'FAILED'; readonly error: unknown };

const LOADING: PersonState = { kind: 'LOADING' };
const NOT_FOUND: PersonState = { kind: 'NOT_FOUND' };

/**
 * One person as the server last sent them, shared by the person's page and the form
 * that edits them. Every action that changes a person answers
 * with the person as they then stand, which replaces the one held; nothing is ever
 * changed here by guesswork.
 */
@Injectable()
export class PersonStore {
  private readonly api = inject(PeopleApi);
  private readonly held = signal<PersonState>(LOADING);
  private asked: string | null = null;
  private reading: Subscription | null = null;

  readonly state = this.held.asReadonly();
  readonly person = computed(() => {
    const state = this.held();
    return state.kind === 'CONTENT' ? state.person : null;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.reading?.unsubscribe());
  }

  /**
   * Reads the person afresh. Where they are the one already held, they stay on show
   * until the answer replaces them; anyone else starts from loading.
   */
  load(userId: string): void {
    this.reading?.unsubscribe();
    this.asked = userId;
    if (!isId<UserId>(userId)) {
      this.held.set(NOT_FOUND);
      return;
    }
    if (this.person()?.id !== userId) {
      this.held.set(LOADING);
    }
    this.reading = this.api.read(userId).subscribe({
      next: (person) => this.held.set({ kind: 'CONTENT', person }),
      error: (error: unknown) =>
        this.held.set(
          error instanceof ApiFailure && error.code === 'NOT_FOUND'
            ? NOT_FOUND
            : { kind: 'FAILED', error },
        ),
    });
  }

  /** For the form: the person already held, where it is the one asked for; otherwise a read. */
  open(userId: string): void {
    if (this.person()?.id !== userId) {
      this.load(userId);
    }
  }

  /** The person as the server now has them, from the answer of an action. */
  apply(person: PersonDetail): void {
    this.reading?.unsubscribe();
    this.asked = person.id;
    this.held.set({ kind: 'CONTENT', person });
  }

  /** Reads the same person again: after a refusal, or for "Try again". */
  reload(): void {
    if (this.asked !== null) {
      this.load(this.asked);
    }
  }
}
