import type { BackendRequest } from '../answers';
import type { PlatformConfig } from '../platform-config';
import type { PlatformAuth } from '../platform-seam';
import type { LogoDrawer } from './logo';

/** A small store of text by key that lasts as long as the tab: the browser's own, or memory in a test. */
export interface TabStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * What every operation of the platform backend is given: the request taken
 * apart, and the two ways to call the database. A refused call is thrown as
 * the application's own refusal, so an operation states only the path where
 * everything went well.
 */
export interface Asked {
  /** The identifiers in the address, by the names the route gives them. Each is well formed. */
  readonly params: Readonly<Record<string, string>>;
  readonly query: BackendRequest['query'];
  readonly body: unknown;
  readonly now: Date;
  /** The chosen workspace. Refuses as "nobody signed in" where none is chosen, before any call. */
  workspace(): string;
  /** Calls a function of the chosen workspace: `ws` is added as its first argument. */
  call<T = unknown>(
    name: string,
    args?: Readonly<Record<string, unknown>>,
  ): Promise<T>;
  /** Calls a function that belongs to no workspace. */
  callAccount<T = unknown>(
    name: string,
    args?: Readonly<Record<string, unknown>>,
  ): Promise<T>;
  readonly auth: PlatformAuth;
  readonly config: PlatformConfig;
  /** Values that last until the page is loaded again, by a key of the operation's choosing. */
  readonly memory: Map<string, unknown>;
  /** Values that last as long as the tab. */
  readonly kept: TabStore;
  /** A new identifier, for what exists in the browser only. */
  newId(): string;
  /** How a chosen logo is drawn small. The browser's canvas, unless given. */
  readonly drawLogo?: LogoDrawer;
  /** How the one call that is not the Data API's is sent: the AI coach's function. The browser's own, unless given. */
  readonly fetch?: typeof fetch;
}

/** One operation: from the request to the data of its answer. */
export type Built = (asked: Asked) => Promise<unknown>;

/**
 * An operation of the registry on the platform: built, or hidden because the
 * platform has no counterpart and no page reaches it.
 */
export type Operation = Built | 'hidden';

/** The body as a record of fields, whatever was sent. */
export function fieldsOf(body: unknown): Readonly<Record<string, unknown>> {
  return typeof body === 'object' && body !== null && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : {};
}

/**
 * The query as the one document a listing function takes: each parameter by
 * name, a number where it is a whole number, true or false where it says so.
 * The function checks and refuses; nothing is checked twice here.
 */
export function filterOf(query: BackendRequest['query']): string {
  const filter: Record<string, unknown> = {};
  query.forEach((values, name) => {
    const text = values[values.length - 1];
    filter[name] = /^\d{1,9}$/.test(text)
      ? Number(text)
      : text === 'true' || text === 'false'
        ? text === 'true'
        : text;
  });
  return JSON.stringify(filter);
}
