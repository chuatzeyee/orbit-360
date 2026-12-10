import { type ErrorCode, isErrorCode } from '@orbit360/contract';

/** What a refused or failed call says. */
export interface Refusal {
  /** The contract's code, or null where no answer in the envelope arrived. */
  readonly code: ErrorCode | null;
  /** Whatever the code defines; read it only after checking the code. */
  readonly details: unknown;
  /** The request identifier, to quote when a failure was not foreseen. */
  readonly requestId: string | null;
}

type Fields = Readonly<Record<string, unknown>>;

function fields(value: unknown): Fields | null {
  return typeof value === 'object' && value !== null ? (value as Fields) : null;
}

/**
 * Reads a failure in either form it can arrive in: the framework's error holding the
 * failure envelope, or the access layer's own failure with the same facts already taken
 * out. Anything else, a call that had no answer included, has
 * no code.
 */
export function refusalOf(error: unknown): Refusal {
  const failure = fields(error);
  const envelope = fields(failure?.['error']);
  const body = fields(envelope?.['error']) ?? failure;
  const code = body?.['code'];
  const requestId =
    fields(envelope?.['meta'])?.['requestId'] ?? failure?.['requestId'];
  return {
    code: isErrorCode(code) ? code : null,
    details: body?.['details'],
    requestId: typeof requestId === 'string' ? requestId : null,
  };
}

/** The seconds to wait that a `RATE_LIMITED` refusal states, or null where it states none. */
export function secondsToWait(refusal: Refusal): number | null {
  const seconds = fields(refusal.details)?.['retryAfterSeconds'];
  return typeof seconds === 'number' && seconds > 0 ? Math.ceil(seconds) : null;
}

/** The message a `VALIDATION_FAILED` refusal gives for one field, or '' where it gives none. */
export function fieldMessage(refusal: Refusal, path: string): string {
  const list = fields(refusal.details)?.['fields'];
  const found = Array.isArray(list)
    ? list.map(fields).find((entry) => entry?.['path'] === path)
    : null;
  const message = found?.['message'];
  return typeof message === 'string' ? message : '';
}
