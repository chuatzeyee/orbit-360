import * as sample from '@orbit360/engine/sample';
import type { BackendAnswer } from '../../answers';
import {
  createDemoBackend,
  type DemoBackend,
  type DemoBackendOptions,
} from '../demo-backend';
import { memoryStorage } from '../storage';

/** The moment every handler spec runs at: 10:00 in product time on 10 December 2026. */
export const NOW = new Date('2026-12-10T02:00:00.000Z');

/** The invented people, by the short names the specs use. */
export const PEOPLE = sample.SAMPLE_PEOPLE;
export type PersonKey = sample.SamplePersonKey;

/** The three seeded cycles. */
export const CYCLES = sample.SAMPLE_CYCLES;

/** What a spec reads of an answer: the status, and the data or the error of the envelope. */
export interface Answered<T = unknown> {
  readonly status: number;
  readonly data: T;
  readonly error:
    | {
        readonly code: string;
        readonly message: string;
        readonly details?: unknown;
      }
    | undefined;
  readonly headers: BackendAnswer['headers'];
}

export interface Harness {
  readonly backend: DemoBackend;
  /** Sends a request. The address may carry a query: `/cycles?page=2`. */
  call<T = unknown>(
    method: string,
    address: string,
    body?: unknown,
  ): Answered<T>;
  get<T = unknown>(address: string): Answered<T>;
  post<T = unknown>(address: string, body?: unknown): Answered<T>;
  put<T = unknown>(address: string, body?: unknown): Answered<T>;
  patch<T = unknown>(address: string, body?: unknown): Answered<T>;
  delete<T = unknown>(address: string): Answered<T>;
  /** Signs in as one of the invented people; signs out with `null`. */
  as(person: PersonKey | null): Harness;
  /** Moves the clock. */
  at(moment: Date): Harness;
}

/**
 * A backend on the seed, in memory, with a clock that stands still and
 * identifiers that count up: what every handler spec starts from.
 *
 *     const demo = harness().as('priya');
 *     expect(demo.get('/cycles').status).toBe(200);
 */
export function harness(options: DemoBackendOptions = {}): Harness {
  let now = NOW;
  let issued = 0;
  const backend = createDemoBackend({
    storage: memoryStorage(),
    clock: () => now,
    newId: () =>
      `00000000-0000-4000-8000-${String((issued += 1)).padStart(12, '0')}`,
    ...options,
  });

  const call = <T>(method: string, address: string, body: unknown = null) => {
    const [path, search = ''] = address.split('?');
    const query = new Map<string, string[]>();
    new URLSearchParams(search).forEach((value, name) => {
      query.set(name, [...(query.get(name) ?? []), value]);
    });
    const answered = backend.answer({ method, path, query, body });
    const envelope = answered.body as {
      data?: T;
      error?: Answered['error'];
    } | null;
    return {
      status: answered.status,
      data: envelope?.data as T,
      error: envelope?.error,
      headers: answered.headers,
    };
  };

  const demo: Harness = {
    backend,
    call,
    get: (address) => call('GET', address),
    post: (address, body) => call('POST', address, body),
    put: (address, body) => call('PUT', address, body),
    patch: (address, body) => call('PATCH', address, body),
    delete: (address) => call('DELETE', address),
    as: (person) => {
      const answered =
        person === null
          ? call('POST', '/auth/sign-out')
          : call('POST', '/auth/sign-in', { userId: PEOPLE[person].id });
      if (person !== null && answered.status !== 200) {
        throw new Error(`Could not sign in as ${person}.`);
      }
      return demo;
    },
    at: (moment) => {
      now = moment;
      return demo;
    },
  };
  return demo;
}
