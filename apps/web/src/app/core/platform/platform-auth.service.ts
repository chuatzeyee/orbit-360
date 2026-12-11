import { forgetArrival } from '../tenant/arrival';
import { clearBackendMode, setBackendMode } from '../backend/backend-mode';
import {
  loadPlatformConfig,
  type PlatformConfig,
} from '../backend/platform-config';
import type { PlatformAuth } from '../backend/platform-seam';
import { isSlug } from '@orbit360/contract';
import { returnAddress } from '../auth/return-address';
import { here } from '../tenant/here';
import { KEYS, forgetLogos, tabStorage, type Kept } from './keys';
import { challengeOf, newVerifier } from './pkce';
import {
  authoriseAddress,
  callbackAddress,
  exchange,
  logout,
  refresh,
  type Tokens,
} from './supabase-auth';

/** A session lasts twelve hours from sign-in. The server decides; the tab only stops asking for more. */
export const SESSION_LIMIT_MS = 12 * 60 * 60 * 1000;
/** A new access token is fetched this long before the one held runs out. */
export const REFRESH_BEFORE_MS = 60 * 1000;

/** Why a sign-in did not finish, in the two ways the sign-in page tells apart. */
export type SignInFailure = 'google' | 'unreachable';

export type Completed =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: SignInFailure };

/** Where a person was going: an organisation's place (or the root place) and a path inside it. */
export interface ReturnPlace {
  readonly slug: string | null;
  readonly path: string;
}

export interface KeeperOptions {
  /** The slug of the place this page is in, or null in the root place. */
  readonly placeSlug?: () => string | null;
  readonly config?: () => Promise<PlatformConfig | null>;
  readonly fetch?: typeof fetch;
  readonly kept?: Kept;
  readonly now?: () => number;
  readonly setTimer?: (run: () => void, ms: number) => unknown;
  readonly clearTimer?: (timer: unknown) => void;
  /** Leaves the application for another address: the sign-in server's. */
  readonly leaveFor?: (address: string) => void;
  readonly baseUri?: () => string;
}

/** Stands for "the last refresh had no answer": nothing held was refused. */
const NO_ANSWER = Symbol('no answer');

/**
 * Keeps the session of the signed-in account for this tab. The access token
 * lives in memory and nowhere else; the refresh token lives in the tab's
 * storage, so a reload carries on and a closed tab is signed out. It knows
 * nothing of organisations beyond forgetting the chosen one at sign-out.
 */
export class PlatformAuthKeeper implements PlatformAuth {
  private readonly config: () => Promise<PlatformConfig | null>;
  private readonly send: typeof fetch | undefined;
  private readonly kept: Kept;
  private readonly now: () => number;
  private readonly setTimer: (run: () => void, ms: number) => unknown;
  private readonly clearTimer: (timer: unknown) => void;
  private readonly leaveFor: (address: string) => void;
  private readonly baseUri: () => string;
  private readonly placeSlug: () => string | null;

  private access: { readonly token: string; readonly until: number } | null =
    null;
  private refreshing: Promise<string | null> | null = null;
  private settling: Promise<unknown> | null = null;
  private timer: unknown = null;
  /** The refresh token the last failed refresh was made with; undefined after one that worked. */
  private failedFor: string | null | typeof NO_ANSWER | undefined = undefined;

  constructor(options: KeeperOptions = {}) {
    this.config = options.config ?? (() => loadPlatformConfig());
    this.send = options.fetch;
    this.kept = options.kept ?? tabStorage();
    this.now = options.now ?? (() => Date.now());
    this.setTimer =
      options.setTimer ?? ((run, ms) => globalThis.setTimeout(run, ms));
    this.clearTimer =
      options.clearTimer ??
      ((timer) => globalThis.clearTimeout(timer as number));
    this.leaveFor =
      options.leaveFor ?? ((address) => globalThis.location.assign(address));
    this.baseUri = options.baseUri ?? (() => globalThis.document.baseURI);
    this.placeSlug = options.placeSlug ?? (() => here().place.slug);
  }

  /** Whether this tab holds a session to carry on with. */
  hasSession(): boolean {
    return this.kept.getItem(KEYS.refreshToken) !== null;
  }

  /**
   * Starts a Google sign-in: the tab becomes the platform's, keeps where the
   * person was going (this page's place and a path in it) and the secret, and
   * leaves for the sign-in server.
   * False where this build offers no Google sign-in: nothing is then changed.
   */
  async begin(goingTo: string | null = null): Promise<boolean> {
    const config = await this.config();
    if (!config?.googleEnabled) {
      return false;
    }
    const verifier = newVerifier();
    const challenge = await challengeOf(verifier);
    // Kept as a place and a path, never as an address: only the resolver writes addresses.
    const path = returnAddress(goingTo);
    const slug = this.placeSlug();
    if (path || slug) {
      this.kept.setItem(
        KEYS.returnTo,
        JSON.stringify({ slug, path: path ?? '/' } satisfies ReturnPlace),
      );
    } else {
      this.kept.removeItem(KEYS.returnTo);
    }
    this.kept.setItem(KEYS.pkce, verifier);
    this.kept.removeItem(KEYS.notice);
    setBackendMode('platform');
    this.leaveFor(
      authoriseAddress(config, challenge, callbackAddress(this.baseUri())),
    );
    return true;
  }

  /**
   * Finishes a sign-in from the query the sign-in server came back with. A
   * sign-in that did not finish leaves the tab signed out, with the reason
   * kept for the sign-in page to say once.
   */
  complete(search: string): Promise<Completed> {
    const query = new URLSearchParams(search);
    const code = query.get('code');
    const verifier = this.kept.getItem(KEYS.pkce);
    this.kept.removeItem(KEYS.pkce);
    // No sign-in was under way in this tab: whatever the address says was not
    // asked for here. A link must not be able to sign anybody out.
    if (!verifier && this.hasSession()) {
      return Promise.resolve({ ok: true });
    }
    if (query.has('error') || !code || !verifier) {
      return Promise.resolve(this.notFinished('google'));
    }
    const settling = this.config().then(async (config): Promise<Completed> => {
      if (!config) {
        return this.notFinished('unreachable');
      }
      const result = await exchange(config, code, verifier, this.send);
      if (!result.ok) {
        return this.notFinished(
          result.kind === 'refused' ? 'google' : 'unreachable',
        );
      }
      this.kept.setItem(KEYS.since, String(this.now()));
      this.hold(result.tokens);
      forgetArrival();
      return { ok: true };
    });
    this.settling = settling.finally(() => {
      this.settling = null;
    });
    return settling;
  }

  /** Where the person was going when they were sent to sign in, read once and checked again. */
  takeReturnPlace(): ReturnPlace | null {
    const text = this.kept.getItem(KEYS.returnTo);
    this.kept.removeItem(KEYS.returnTo);
    try {
      const { slug, path } = JSON.parse(text ?? 'null') as Record<
        string,
        unknown
      >;
      const inside = returnAddress(typeof path === 'string' ? path : null);
      const into = isSlug(slug) ? slug : null;
      return inside || into ? { slug: into, path: inside ?? '/' } : null;
    } catch {
      return null;
    }
  }

  async accessToken(): Promise<string | null> {
    await this.settling;
    if (this.access && this.now() < this.access.until - REFRESH_BEFORE_MS) {
      return this.access.token;
    }
    return this.refreshed();
  }

  /** One refresh, shared by everyone who asks while it is under way. */
  refreshed(): Promise<string | null> {
    this.refreshing ??= this.refreshOnce().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  private async refreshOnce(): Promise<string | null> {
    await this.settling;
    const held = this.kept.getItem(KEYS.refreshToken);
    if (held === null) {
      this.failedFor = null;
      return null;
    }
    const config = await this.config();
    if (!config) {
      this.failedFor = NO_ANSWER;
      return null;
    }
    const result = await refresh(config, held, this.send);
    if (result.ok) {
      this.failedFor = undefined;
      // The new refresh token is kept before anyone waiting carries on.
      this.hold(result.tokens);
      return result.tokens.accessToken;
    }
    if (result.kind === 'unreachable') {
      // No answer is not a refusal: what is held stays.
      this.failedFor = NO_ANSWER;
      return null;
    }
    this.failedFor = held;
    this.forget();
    return null;
  }

  /**
   * The server would not take a token. The session is forgotten, unless what
   * was refused is no longer what is held (a sign-in finished meanwhile) or
   * the last refresh simply had no answer. The workspace and the mode stay:
   * the person signs in again and carries on where they were.
   */
  ended(): void {
    const failedFor = this.failedFor;
    this.failedFor = undefined;
    if (
      failedFor === undefined ||
      failedFor === this.kept.getItem(KEYS.refreshToken)
    ) {
      this.forget();
    }
  }

  /** Ends the session on the server and forgets everything of the platform in this tab. */
  async signOut(): Promise<void> {
    // A token that has run out would be refused, and the session would live on.
    const token = await this.accessToken();
    const config = await this.config();
    if (token && config) {
      await logout(config, token, this.send);
    }
    this.leave();
  }

  /** Forgets everything of the platform in this tab: it is signed out. */
  leave(): void {
    this.forget();
    this.kept.removeItem(KEYS.workspace);
    this.kept.removeItem(KEYS.pkce);
    this.kept.removeItem(KEYS.returnTo);
    forgetLogos();
    clearBackendMode();
  }

  /** The seam asks; the workspace itself is chosen by the pages. */
  workspaceId(): string | null {
    try {
      const text = this.kept.getItem(KEYS.workspace);
      const id = text ? (JSON.parse(text) as { id?: unknown }).id : null;
      return typeof id === 'string' ? id : null;
    } catch {
      return null;
    }
  }

  private notFinished(reason: SignInFailure): Completed {
    this.forget();
    // With no session there is no workspace either, nor anything drawn for one.
    this.kept.removeItem(KEYS.workspace);
    forgetLogos();
    this.kept.removeItem(KEYS.returnTo);
    this.kept.setItem(KEYS.notice, reason);
    clearBackendMode();
    return { ok: false, reason };
  }

  private hold(tokens: Tokens): void {
    const now = this.now();
    this.access = {
      token: tokens.accessToken,
      until: now + tokens.expiresIn * 1000,
    };
    this.kept.setItem(KEYS.refreshToken, tokens.refreshToken);
    this.stopTimer();
    const at = this.access.until - REFRESH_BEFORE_MS;
    const since = Number(this.kept.getItem(KEYS.since) ?? now);
    // Past twelve hours the server refuses the session whatever token it is shown: nothing more is asked for.
    if (at < since + SESSION_LIMIT_MS) {
      this.timer = this.setTimer(
        () => void this.refreshed(),
        Math.max(at - now, 0),
      );
    }
  }

  private forget(): void {
    this.access = null;
    this.stopTimer();
    this.kept.removeItem(KEYS.refreshToken);
    this.kept.removeItem(KEYS.since);
  }

  private stopTimer(): void {
    if (this.timer !== null) {
      this.clearTimer(this.timer);
      this.timer = null;
    }
  }
}

let shared: PlatformAuthKeeper | undefined;

/** The one keeper of this page. */
export function keeper(): PlatformAuthKeeper {
  shared ??= new PlatformAuthKeeper();
  return shared;
}
