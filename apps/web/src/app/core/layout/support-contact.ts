import { InjectionToken, WritableSignal, signal } from '@angular/core';

/**
 * The support contact configured for the environment, as one line of text, or null when
 * none is configured. The session service sets it from the public configuration,
 * which it reads once with the sign-in session; nothing else writes it.
 */
export const SUPPORT_CONTACT = new InjectionToken<
  WritableSignal<string | null>
>('support contact', {
  providedIn: 'root',
  factory: () => signal<string | null>(null),
});
