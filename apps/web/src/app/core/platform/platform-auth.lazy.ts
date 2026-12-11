import type { Provider } from '@angular/core';
import { PLATFORM_AUTH, type PlatformAuth } from '../backend/platform-seam';
import { workspaceHere } from './workspace.store';

// The keeper of the session is fetched at first need: a visitor who never
// signs in never downloads it.
const keeper = () => import('./platform-auth.service').then((m) => m.keeper());

/** The session keeper as the backend sees it, each call passed to the keeper once it is loaded. */
export const LAZY_PLATFORM_AUTH: PlatformAuth = {
  accessToken: () => keeper().then((kept) => kept.accessToken()),
  refreshed: () => keeper().then((kept) => kept.refreshed()),
  ended: () => void keeper().then((kept) => kept.ended()),
  signOut: () => keeper().then((kept) => kept.signOut()),
  // The address decides: a page outside an organisation's place is in none.
  workspaceId: () => workspaceHere()?.id ?? null,
};

/** For `app.config.ts`: the platform's backend asks this keeper for its token. */
export function providePlatformAuth(): Provider {
  return { provide: PLATFORM_AUTH, useValue: LAZY_PLATFORM_AUTH };
}

/**
 * "Continue with Google": leaves for the sign-in server, to come back to the
 * address given. Resolves false where this build offers no Google sign-in.
 */
export function startGoogleSignIn(goingTo: string | null): Promise<boolean> {
  return keeper().then((kept) => kept.begin(goingTo));
}
