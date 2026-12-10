import { HttpErrorResponse, type HttpHeaders } from '@angular/common/http';
import {
  REQUEST_ID_HEADER,
  isErrorCode,
  type ApiError,
  type ErrorCode,
} from '@orbit360/contract';

/** The words of a failure nobody foresaw, where the answer gave none that can be shown. */
export const GENERAL_FAILURE_MESSAGE =
  'The request could not be completed. Try again. If it keeps happening, quote the reference.';

/** The details the contract defines for a code; `undefined` where it defines none. */
type DetailsOf<Code extends ErrorCode> = Extract<
  ApiError,
  { readonly code: Code }
>['details'];

/**
 * A call the API refused, or that failed, handed to the caller in place of the
 * framework's error: the status, the contract's error code, the
 * message, the details and the request identifier. The interface chooses its
 * words and its next step from `code`, never from `message`.
 *
 * An answer that does not keep the contract (a proxy's page, a truncated body,
 * a code outside the closed set) is an `INTERNAL_ERROR` with the general
 * message, its own status, and the request identifier where one can be had.
 */
export class ApiFailure extends Error {
  override readonly name = 'ApiFailure';
  /** An answer arrived. This field, not a status, tells it from `NoAnswer`. */
  readonly answered = true;

  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details: unknown,
    readonly requestId: string | null,
  ) {
    super(message);
  }

  /** The details of `code`, typed as the contract types them, when this failure has that code. */
  detailsFor<Code extends ErrorCode>(code: Code): DetailsOf<Code> | undefined {
    return (this.code === code ? this.details : undefined) as
      | DetailsOf<Code>
      | undefined;
  }
}

/**
 * A call that had no answer at all: the network failed before one arrived.
 * Nothing is known of what the API would have said, so there is no status and
 * no code. It lets a caller tell "refused" from "could not find out".
 */
export class NoAnswer extends Error {
  override readonly name = 'NoAnswer';
  readonly answered = false;

  constructor() {
    super('Orbit 360 could not be reached.');
  }
}

/** Everything a call through the access layer can fail with. */
export type CallFailure = ApiFailure | NoAnswer;

type Fields = Readonly<Record<string, unknown>>;

export function fieldsOf(value: unknown): Fields | null {
  return typeof value === 'object' && value !== null ? (value as Fields) : null;
}

/** The request identifier of an answer: from the envelope, or else from the header. */
export function requestIdOf(
  body: unknown,
  headers: HttpHeaders,
): string | null {
  const inEnvelope = fieldsOf(fieldsOf(body)?.['meta'])?.['requestId'];
  return typeof inEnvelope === 'string'
    ? inEnvelope
    : headers.get(REQUEST_ID_HEADER);
}

/** An answer that is not a success, as the failure the caller is handed. */
export function failureOf(
  status: number,
  body: unknown,
  headers: HttpHeaders,
): ApiFailure {
  const error = fieldsOf(fieldsOf(body)?.['error']);
  const code = error?.['code'];
  const message = error?.['message'];
  const requestId = requestIdOf(body, headers);
  return isErrorCode(code) && typeof message === 'string'
    ? new ApiFailure(status, code, message, error?.['details'], requestId)
    : new ApiFailure(
        status,
        'INTERNAL_ERROR',
        GENERAL_FAILURE_MESSAGE,
        undefined,
        requestId,
      );
}

/** Whether what a call threw is the framework's report that no answer arrived. */
export function hadNoAnswer(thrown: unknown): boolean {
  return thrown instanceof HttpErrorResponse && thrown.status === 0;
}

/**
 * What the caller is handed for whatever a call threw. The framework's error
 * becomes one of the two kinds above; anything else is passed on as it is.
 */
export function handOver(thrown: unknown): unknown {
  if (!(thrown instanceof HttpErrorResponse)) {
    return thrown;
  }
  return hadNoAnswer(thrown)
    ? new NoAnswer()
    : failureOf(thrown.status, thrown.error, thrown.headers);
}
