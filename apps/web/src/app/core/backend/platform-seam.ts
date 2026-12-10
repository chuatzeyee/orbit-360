import { InjectionToken } from '@angular/core';

/**
 * What the platform's backend needs from whoever keeps the account's session.
 * The answering side is written against this alone, so it holds no token and
 * knows nothing of how a person signed in.
 */
export interface PlatformAuth {
  /** A fresh access token, refreshing if needed; null when nobody is signed in. */
  accessToken(): Promise<string | null>;
  /** Called on a 401 from the Data API: one refresh; null ends the session. */
  refreshed(): Promise<string | null>;
  /** The server refused a fresh token: forget everything, without a navigation. */
  ended(): void;
  /** Sign-out on the Auth server and locally; the caller loads the sign-in page. */
  signOut(): Promise<void>;
  /** The chosen workspace, or null. */
  workspaceId(): string | null;
}

/** Nobody is signed in and no workspace is chosen: what stands until a session keeper is provided. */
export const NOBODY_SIGNED_IN: PlatformAuth = {
  accessToken: () => Promise.resolve(null),
  refreshed: () => Promise.resolve(null),
  ended: () => undefined,
  signOut: () => Promise.resolve(),
  workspaceId: () => null,
};

export const PLATFORM_AUTH = new InjectionToken<PlatformAuth>('platform auth', {
  providedIn: 'root',
  factory: () => NOBODY_SIGNED_IN,
});
