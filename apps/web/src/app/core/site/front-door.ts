import { DOCUMENT } from '@angular/common';
import {
  Injectable,
  InjectionToken,
  type Signal,
  computed,
  inject,
  signal,
} from '@angular/core';
import { SessionService } from '../auth/session.service';
import { backendMode } from '../backend/backend-mode';

/**
 * Whether this build offers a Google sign-in. The build's finishing step
 * writes it on the document from the platform configuration, so it is known
 * before anything is drawn and nothing has to be fetched to learn it.
 */
export const GOOGLE_OFFERED = new InjectionToken<boolean>('google offered', {
  providedIn: 'root',
  factory: () =>
    inject(DOCUMENT).documentElement?.getAttribute('data-sign-in') === 'google',
});

/**
 * The front door of a build that offers Google sign-in. Somebody about to
 * use a real account must not be told that everything is invented: until a
 * person is signed in, or has asked for the demonstration, the pages speak
 * as Orbit alone, with no invented company, no demonstration line and no
 * reset. A build with no Google sign-in is the demonstration throughout.
 */
@Injectable({ providedIn: 'root' })
export class FrontDoor {
  /** True once "Try the demonstration" is pressed, false again when the person goes back. */
  readonly demonstrationChosen = signal(false);

  /** Whether the pages speak as Orbit alone just now. */
  readonly orbitOnly: Signal<boolean> = inject(GOOGLE_OFFERED)
    ? this.asked(inject(SessionService))
    : signal(false).asReadonly();

  private asked(session: Pick<SessionService, 'person'>): Signal<boolean> {
    return computed(
      () =>
        backendMode() === 'demo' &&
        !this.demonstrationChosen() &&
        session.person() === null,
    );
  }
}
