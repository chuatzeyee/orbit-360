import { signal, type Signal } from '@angular/core';

/**
 * Which backend answers this tab: the demonstration inside the browser, or
 * the platform. A tab that never chose is the demonstration's.
 */
export type BackendMode = 'demo' | 'platform';

/** Where the choice is kept: for this tab only, gone when it closes. */
export const MODE_KEY = 'orbit.mode';

function stored(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/** The mode as the tab's storage has it now. Anything but `platform` reads as the demonstration. */
export function readBackendMode(): BackendMode {
  try {
    return stored()?.getItem(MODE_KEY) === 'platform' ? 'platform' : 'demo';
  } catch {
    return 'demo';
  }
}

const mode = signal<BackendMode>(readBackendMode());

/** The mode of this tab. */
export const backendMode: Signal<BackendMode> = mode.asReadonly();

/**
 * Chooses the backend. The two never mix in one tab: whoever calls this loads
 * the page afresh, so that no page keeps what the other backend answered.
 */
export function setBackendMode(next: BackendMode): void {
  try {
    if (next === 'platform') {
      stored()?.setItem(MODE_KEY, 'platform');
    } else {
      stored()?.removeItem(MODE_KEY);
    }
  } catch {
    // A browser that keeps nothing stays with the demonstration after a load.
  }
  mode.set(next);
}

/** Back to the demonstration: at sign-out, and when a sign-in did not finish. */
export function clearBackendMode(): void {
  setBackendMode('demo');
}
