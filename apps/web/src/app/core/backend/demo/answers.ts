import {
  ERROR_STATUS,
  type ApiError,
  type ErrorCode,
  type FieldError,
  type IsoDateTime,
  type RequestId,
  type ResponseMeta,
} from '@orbit360/contract';

/** What the interceptor hands the backend: one request, already taken apart. */
export interface DemoRequest {
  readonly method: string;
  /** The address after the API prefix, without its query: `/reports/mine`. */
  readonly path: string;
  /** Every query parameter by name, with each value it was sent with. */
  readonly query: ReadonlyMap<string, readonly string[]>;
  readonly body: unknown;
}

/** What the backend answers with: a status, the envelope or a file, and headers. */
export interface DemoAnswer {
  readonly status: number;
  readonly body: unknown;
  readonly headers: Readonly<Record<string, string>>;
}

/** The details the contract defines for a code; `undefined` where it defines none. */
type DetailsOf<Code extends ErrorCode> = Extract<
  ApiError,
  { readonly code: Code }
>['details'];

/**
 * The one code that is not the contract's: an operation the demonstration
 * does not answer yet. It is answered with status 501. No page chooses words
 * by it; it goes when the last operation is built.
 */
export const NOT_BUILT = 'DEMO_NOT_BUILT';

/**
 * A refusal with a code of the contract's closed set, the one status
 * registered for it and the details the code defines. A handler throws it;
 * the backend turns it into the failure envelope and nothing is changed.
 */
export class Refusal extends Error {
  constructor(
    readonly code: ErrorCode | typeof NOT_BUILT,
    message: string,
    readonly details?: unknown,
    readonly status: number = code === NOT_BUILT ? 501 : ERROR_STATUS[code],
  ) {
    super(message);
    this.name = 'Refusal';
  }
}

/** A refusal of the closed set: the code, one sentence that is safe to show, and the code's own details. */
export function refuse<Code extends ErrorCode>(
  code: Code,
  message: string,
  ...details: DetailsOf<Code> extends undefined ? [] : [DetailsOf<Code>]
): Refusal {
  return new Refusal(code, message, details[0]);
}

// The platform's refusals, each in the same words wherever it is given.

export const unauthenticated = (): Refusal =>
  refuse('UNAUTHENTICATED', 'Sign in to carry on.');

export const forbidden = (): Refusal =>
  refuse('FORBIDDEN', 'You do not have access to this.');

export const notFound = (): Refusal =>
  refuse('NOT_FOUND', 'There is nothing at this address.');

export const validationFailed = (fields: readonly FieldError[]): Refusal =>
  refuse('VALIDATION_FAILED', 'The request is not valid.', { fields });

/** One field at fault. */
export const invalid = (path: string, message: string): Refusal =>
  validationFailed([{ path, message }]);

export const notBuilt = (operation: string): Refusal =>
  new Refusal(NOT_BUILT, `The demonstration does not answer ${operation} yet.`);

/** The metadata of one answer. */
export function metaOf(requestId: string, now: Date): ResponseMeta {
  return {
    requestId: requestId as RequestId,
    timestamp: now.toISOString() as IsoDateTime,
  };
}

/** A file to save, in place of the envelope: the answer of a download. */
export class FileAnswer {
  constructor(
    readonly content: Blob,
    readonly fileName: string,
  ) {}
}

/** A copy as the wire would carry it: plain JSON, sharing nothing with the store. */
function overTheWire<T>(value: T): T {
  return value === undefined
    ? (null as T)
    : (JSON.parse(JSON.stringify(value)) as T);
}

const headersOf = (meta: ResponseMeta): Record<string, string> => ({
  'X-Request-Id': meta.requestId,
  'Cache-Control': 'no-store',
});

/** A success: the envelope with the data, or the file itself. */
export function success(data: unknown, meta: ResponseMeta): DemoAnswer {
  if (data instanceof FileAnswer) {
    return {
      status: 200,
      body: data.content,
      headers: {
        ...headersOf(meta),
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(data.fileName)}`,
      },
    };
  }
  return {
    status: 200,
    body: { data: overTheWire(data), meta },
    headers: headersOf(meta),
  };
}

/** A refusal as the failure envelope. */
export function failure(refusal: Refusal, meta: ResponseMeta): DemoAnswer {
  return {
    status: refusal.status,
    body: {
      data: null,
      error: {
        code: refusal.code,
        message: refusal.message,
        ...(refusal.details === undefined
          ? {}
          : { details: overTheWire(refusal.details) }),
      },
      meta,
    },
    headers: headersOf(meta),
  };
}

/** Anything nobody foresaw: a general message, and the cause on the console only. */
export function unforeseen(meta: ResponseMeta): DemoAnswer {
  return failure(
    new Refusal('INTERNAL_ERROR', 'Something went wrong. Please try again.'),
    meta,
  );
}
