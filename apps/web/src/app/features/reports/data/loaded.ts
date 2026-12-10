import type { ErrorCode } from '@orbit360/contract';
import { ApiFailure } from '../../../core/api/api-failure';

/**
 * What a refused or failed call said: the contract's code, whatever details the code
 * defines, and the request identifier. `code` is null when no answer arrived at all.
 */
export interface Failure {
  readonly code: ErrorCode | null;
  readonly details: unknown;
  readonly requestId: string | null;
}

/** The one state of anything a page loads. Nothing can be loading and empty at once. */
export type Loaded<T> =
  | { readonly kind: 'LOADING' }
  | { readonly kind: 'CONTENT'; readonly value: T }
  | { readonly kind: 'EMPTY' }
  | ({ readonly kind: 'FAILED' } & Failure);

export const LOADING = { kind: 'LOADING' } as const;

export function content<T>(value: T): Loaded<T> {
  return { kind: 'CONTENT', value };
}

/** Whatever a call through the access layer threw, as the facts a page words it from. */
export function failureOf(thrown: unknown): Failure {
  return thrown instanceof ApiFailure
    ? {
        code: thrown.code,
        details: thrown.details,
        requestId: thrown.requestId,
      }
    : { code: null, details: undefined, requestId: null };
}

export function failed(thrown: unknown): Loaded<never> {
  return { kind: 'FAILED', ...failureOf(thrown) };
}
