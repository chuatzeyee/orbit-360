import { Injectable, computed, inject, signal } from '@angular/core';
import { SessionService } from '../auth/session.service';
import { HERE } from '../tenant/here';
import {
  NOTHING_KEPT,
  type PersonMemory,
  guidesOff,
  personKey,
  remember,
  remembered,
} from './onboarding-memory';

/**
 * The device's memory of the signed-in person's first steps, as signals:
 * what was shown, and a way to keep a change. Nobody signed in: nothing is
 * kept and nothing is shown.
 */
@Injectable({ providedIn: 'root' })
export class OnboardingService {
  private readonly session = inject(SessionService);
  private readonly here = inject(HERE);
  /** Raised by every change kept, so that what is read is read again. */
  private readonly kept = signal(0);
  /**
   * What was kept since the page was loaded, by person. A browser that
   * refuses to store anything still remembers for as long as the page lives,
   * so a thing shown once is not shown again at every turn.
   */
  private readonly held = new Map<string, Partial<PersonMemory>>();

  private readonly key = computed(() => {
    const person = this.session.person();
    return person ? personKey(this.here.place.slug, person.id) : null;
  });

  /** Nothing is shown unasked: nobody is signed in, or the device has guides switched off. */
  readonly quiet = computed(() => this.key() === null || guidesOff());

  readonly memory = computed((): PersonMemory => {
    this.kept();
    const key = this.key();
    return key ? { ...remembered(key), ...this.held.get(key) } : NOTHING_KEPT;
  });

  keep(change: Partial<PersonMemory>): void {
    const key = this.key();
    if (key) {
      this.held.set(key, { ...this.held.get(key), ...change });
      remember(key, change);
      this.kept.update((count) => count + 1);
    }
  }
}
