import { Injectable, InjectionToken, signal } from '@angular/core';
import type {
  AccountSession,
  ApiResult,
  PlatformApi,
} from '../backend/platform/platform-api';
import { LAZY_PLATFORM_AUTH } from './platform-auth.lazy';

/** The calls that belong to no workspace, on the backend this page already uses. */
export async function accountApi(): Promise<PlatformApi | null> {
  const { platformApi } = await import('../backend/platform/platform-backend');
  return platformApi(LAZY_PLATFORM_AUTH);
}

const UNREACHABLE = {
  ok: false,
  code: 'SERVICE_UNAVAILABLE',
  platformCode: null,
  message: 'Orbit could not be reached. Try again in a moment.',
  details: null,
} as const;

/** Calls one function of the account, or says that Orbit could not be reached. */
export async function callAccount<T>(
  call: (api: PlatformApi) => Promise<ApiResult<T>>,
): Promise<ApiResult<T>> {
  const api = await accountApi();
  return api ? call(api) : UNREACHABLE;
}

/** How a page calls the account's functions: a seam, so a spec can stand in for them. */
export const CALL_ACCOUNT = new InjectionToken<typeof callAccount>(
  'call account',
  { providedIn: 'root', factory: () => callAccount },
);

/**
 * What the platform says of the signed-in account: its verified address, its
 * workspaces, its invitations and whether it may create a workspace. Read
 * again whenever a page changes any of it.
 */
@Injectable({ providedIn: 'root' })
export class PlatformSessionStore {
  private readonly held = signal<AccountSession | null>(null);
  private readonly unread = signal(false);

  readonly session = this.held.asReadonly();
  /** True when the last read failed. */
  readonly failed = this.unread.asReadonly();

  async load(): Promise<ApiResult<AccountSession>> {
    const result = await callAccount((api) => api.session());
    if (result.ok) {
      this.held.set(result.data);
    }
    this.unread.set(!result.ok);
    return result;
  }
}
