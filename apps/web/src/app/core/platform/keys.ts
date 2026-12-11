import { WORKSPACE_KEY } from './workspace.store';

/**
 * What the platform keeps in the tab's own storage, and nowhere else. All of
 * it goes with the tab; none of it is shared with another tab.
 */
export const KEYS = {
  /** The refresh token of the account's session. */
  refreshToken: 'orbit.rt',
  /** When the account signed in, in milliseconds: the session is over twelve hours later. */
  since: 'orbit.since',
  /** The chosen organisation: an identifier, a name, a role and its slug. */
  workspace: WORKSPACE_KEY,
  /** The secret of a sign-in under way, until the code comes back. */
  pkce: 'orbit.pkce',
  /** Where the person was going when they were sent to sign in: a place and a path in it, never a whole address. */
  returnTo: 'orbit.return',
  /** Why a sign-in did not finish, for the sign-in page to say once. */
  notice: 'orbit.notice',
} as const;

/** The prefix of each organisation's small logo, kept so it is not fetched at every load. */
export const LOGO_PREFIX = 'orbit.logo.';

export interface Kept {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * The tab's storage. A browser that forbids it keeps nothing: every read is
 * then empty and every write is dropped, and the person signs in again.
 */
export function tabStorage(): Kept {
  const run = <T>(act: (storage: Storage) => T): T | null => {
    try {
      return act(globalThis.sessionStorage);
    } catch {
      return null;
    }
  };
  return {
    getItem: (key) => run((storage) => storage.getItem(key)),
    setItem: (key, value) => void run((storage) => storage.setItem(key, value)),
    removeItem: (key) => void run((storage) => storage.removeItem(key)),
  };
}

/** Removes every small logo kept for this tab. */
export function forgetLogos(): void {
  try {
    const storage = globalThis.sessionStorage;
    const names = Array.from({ length: storage.length }, (_, at) =>
      storage.key(at),
    );
    for (const name of names) {
      if (name?.startsWith(LOGO_PREFIX)) {
        storage.removeItem(name);
      }
    }
  } catch {
    // Nothing was kept.
  }
}
