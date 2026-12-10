import type { Answered } from '../../demo/testing/harness';
import {
  createPlatformBackend,
  type PlatformBackend,
  type PlatformBackendOptions,
} from '../platform-backend';
import { HARNESS_CONFIG, signIn, type Signed } from './harness';

/**
 * One invented account at the platform backend, as the demonstration's own
 * test harness presents a person at its backend: requests by method and
 * address, answers taken out of the envelope.
 */
export interface Platform {
  readonly signed: Signed;
  readonly backend: PlatformBackend;
  /** The name of every function called at the Data API, in order. */
  readonly calls: string[];
  /** For every request answered: how many calls at the Data API it took. */
  readonly counts: { readonly request: string; readonly calls: number }[];
  call<T = unknown>(
    method: string,
    address: string,
    body?: unknown,
  ): Promise<Answered<T>>;
  get<T = unknown>(address: string): Promise<Answered<T>>;
  post<T = unknown>(address: string, body?: unknown): Promise<Answered<T>>;
  put<T = unknown>(address: string, body?: unknown): Promise<Answered<T>>;
  patch<T = unknown>(address: string, body?: unknown): Promise<Answered<T>>;
  delete<T = unknown>(address: string): Promise<Answered<T>>;
}

export async function platformAs(
  name: string,
  options: Pick<PlatformBackendOptions, 'drawLogo'> = {},
): Promise<Platform> {
  const signed = await signIn(name);
  const calls: string[] = [];
  const counts: { request: string; calls: number }[] = [];
  const backend = createPlatformBackend({
    config: HARNESS_CONFIG,
    auth: signed.auth,
    onCall: (called) => calls.push(called),
    ...options,
  });

  const call = async <T>(
    method: string,
    address: string,
    body: unknown = null,
  ): Promise<Answered<T>> => {
    const [path, search = ''] = address.split('?');
    const query = new Map<string, string[]>();
    new URLSearchParams(search).forEach((value, key) => {
      query.set(key, [...(query.get(key) ?? []), value]);
    });
    const before = calls.length;
    const answered = await backend.answer({ method, path, query, body });
    counts.push({ request: `${method} ${path}`, calls: calls.length - before });
    const envelope = answered.body as {
      data?: T;
      error?: Answered['error'];
    } | null;
    return {
      status: answered.status,
      data: (envelope instanceof Blob ? envelope : envelope?.data) as T,
      error: envelope instanceof Blob ? undefined : envelope?.error,
      headers: answered.headers,
    };
  };

  return {
    signed,
    backend,
    calls,
    counts,
    call,
    get: (address) => call('GET', address),
    post: (address, body) => call('POST', address, body),
    put: (address, body) => call('PUT', address, body),
    patch: (address, body) => call('PATCH', address, body),
    delete: (address) => call('DELETE', address),
  };
}

/** The data of an answer that must be a success; the refusal is the failure's message otherwise. */
export function dataOf<T>(answered: Answered<T>): T {
  if (answered.status >= 400) {
    throw new Error(
      `Refused ${answered.status} ${answered.error?.code}: ${answered.error?.message} ${JSON.stringify(answered.error?.details ?? null)}`,
    );
  }
  return answered.data;
}
