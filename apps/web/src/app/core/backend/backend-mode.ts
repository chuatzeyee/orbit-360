import { signal, type Signal } from '@angular/core';
import { FIXTURE } from '../fixture/fixture-door';

/**
 * Which backend answers this tab. `none`: nobody is signed in, and the few
 * questions a signed-out page asks are answered from the first download.
 * `platform`: the database of a signed-in account's organisation. `fixture`:
 * the in-browser backend of the test-only build, which the shipped build does
 * not hold.
 */
export type BackendMode = 'none' | 'platform' | 'fixture';

/** Where the choice is kept: for this tab only, gone when it closes. */
export const MODE_KEY = 'orbit.mode';

/** What a tab that never chose is answered by: nothing, unless the build holds the test-only backend. */
export function unchosenMode(door: unknown): BackendMode {
  return door ? 'fixture' : 'none';
}

const UNCHOSEN = unchosenMode(FIXTURE);

function stored(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/** The mode as the tab's storage has it now. Anything but `platform` reads as unchosen. */
export function readBackendMode(): BackendMode {
  try {
    return stored()?.getItem(MODE_KEY) === 'platform' ? 'platform' : UNCHOSEN;
  } catch {
    return UNCHOSEN;
  }
}

const mode = signal<BackendMode>(readBackendMode());

/** The mode of this tab. */
export const backendMode: Signal<BackendMode> = mode.asReadonly();

/**
 * Chooses the backend. Two never mix in one tab: whoever calls this loads
 * the page afresh, so that no page keeps what another backend answered.
 */
export function setBackendMode(next: BackendMode): void {
  try {
    if (next === 'platform') {
      stored()?.setItem(MODE_KEY, 'platform');
    } else {
      stored()?.removeItem(MODE_KEY);
    }
  } catch {
    // A browser that keeps nothing is unchosen again after a load.
  }
  mode.set(next === 'platform' ? 'platform' : UNCHOSEN);
}

/** Back to unchosen: at sign-out, and when a sign-in did not finish. */
export function clearBackendMode(): void {
  setBackendMode(UNCHOSEN);
}
