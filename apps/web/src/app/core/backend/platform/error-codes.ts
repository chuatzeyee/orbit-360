import { ERROR_CODES, ERROR_STATUS, type ErrorCode } from '@orbit360/contract';
import { Refusal } from '../answers';

/**
 * A call the Data API did not answer with success: its HTTP status (0 where
 * no answer arrived at all) and whatever body came with it.
 */
export interface Refused {
  readonly ok: false;
  readonly status: number;
  readonly body: unknown;
}

/**
 * The platform's own refusals, which the contract's closed set does not hold,
 * each as the contract code a page already has words for. The original stays
 * in `details.platformCode` for the platform's own pages.
 */
export const PLATFORM_CODES: Readonly<Record<string, ErrorCode>> = {
  EMAIL_NOT_VERIFIED: 'FORBIDDEN',
  ACCOUNT_BLOCKED: 'FORBIDDEN',
  WORKSPACE_SUSPENDED: 'FORBIDDEN',
  PREVIEW_ONLY: 'FORBIDDEN',
  LISTED_ONLY: 'FORBIDDEN',
  SLUG_TAKEN: 'CONFLICT',
  SLUG_NOT_ALLOWED: 'VALIDATION_FAILED',
  ASSIGNMENT_HELD: 'FORBIDDEN',
  PERSON_LINKED: 'CONFLICT',
  QUOTA_EXCEEDED: 'CONFLICT',
  PLATFORM_FULL: 'SERVICE_UNAVAILABLE',
  OUTSIDE_SINGAPORE: 'FORBIDDEN',
  COUNTRY_UNKNOWN: 'FORBIDDEN',
  NOTICE_NOT_SEEN: 'CONFLICT',
  AGREEMENT_REQUIRED: 'CONFLICT',
  // The AI coach. A turn's refusals never come this way (they are data of the
  // turn); these are what the switches and the yes-or-no are refused with.
  COACH_OFF: 'FORBIDDEN',
  COACH_BUSY: 'RATE_LIMITED',
  COACH_LIMIT_SERVICE: 'RATE_LIMITED',
  COACH_LIMIT_ORGANISATION: 'RATE_LIMITED',
  COACH_LIMIT_PERSON: 'RATE_LIMITED',
};

/** The database's own states that mean "busy, try again": a time limit, a lock not granted, a transaction that lost. */
const BUSY_STATES: ReadonlySet<string> = new Set([
  '57014',
  '55P03',
  '40001',
  '40P01',
]);

const SENTENCES = {
  UNAUTHENTICATED: 'Sign in to carry on.',
  FORBIDDEN: 'You do not have access to this.',
  VALIDATION_FAILED: 'The request is not valid.',
  SERVICE_UNAVAILABLE: 'Orbit is busy. Try again in a moment.',
  RATE_LIMITED: 'Too many requests. Try again in a moment.',
  INTERNAL_ERROR: 'Something went wrong. Please try again.',
} as const;

const CONTRACT_CODES: ReadonlySet<string> = new Set(ERROR_CODES);

function isContractCode(code: unknown): code is ErrorCode {
  return typeof code === 'string' && CONTRACT_CODES.has(code);
}

interface Wire {
  readonly code?: unknown;
  readonly message?: unknown;
  readonly details?: unknown;
}

const wireOf = (body: unknown): Wire =>
  typeof body === 'object' && body !== null ? (body as Wire) : {};

/** The platform's own code of a refusal, where it has one the contract does not. */
export function platformCodeOf(body: unknown): string | null {
  const { code } = wireOf(body);
  return typeof code === 'string' && code in PLATFORM_CODES ? code : null;
}

const general = (code: keyof typeof SENTENCES, details?: unknown): Refusal =>
  new Refusal(code, SENTENCES[code], details);

/** The details a contract code must carry, made whole where the wire left them out. */
function detailsFor(code: ErrorCode, details: unknown): unknown {
  const given =
    typeof details === 'object' && details !== null
      ? (details as Record<string, unknown>)
      : undefined;
  if (code === 'VALIDATION_FAILED') {
    return { ...given, fields: Array.isArray(given?.['fields']) ? given['fields'] : [] };
  }
  if (code === 'RATE_LIMITED') {
    const seconds = given?.['retryAfterSeconds'];
    return { ...given, retryAfterSeconds: typeof seconds === 'number' ? seconds : 60 };
  }
  if (code === 'PAYLOAD_TOO_LARGE') {
    const limit = given?.['limitBytes'] ?? given?.['maxBytes'];
    return { ...given, limitBytes: typeof limit === 'number' ? limit : 0 };
  }
  return given;
}

/**
 * A refused call as the application's own refusal: a code of the contract's
 * closed set with the one status registered for it, whatever the wire said.
 *
 * - a code of the closed set: that code, the sentence and the details given;
 * - one of the platform's additions: the nearest contract code, the sentence
 *   given, and the original in `details.platformCode`;
 * - too large (413, 411): the request is not valid;
 * - no answer, 402, 503, 540, or the database busy: try again;
 * - 401, or the Data API refusing the token: nobody is signed in;
 * - the database's own "permission denied": no access;
 * - 429: too many requests;
 * - anything else: the general failure, with nothing of the cause.
 */
export function refusalFrom(refused: Refused): Refusal {
  const { status, body } = refused;
  const wire = wireOf(body);
  const code = typeof wire.code === 'string' ? wire.code : '';
  const sentence =
    typeof wire.message === 'string' && wire.message !== ''
      ? wire.message
      : null;

  if (code === 'PAYLOAD_TOO_LARGE' || status === 413 || status === 411) {
    const given = detailsFor('PAYLOAD_TOO_LARGE', wire.details) as Record<
      string,
      unknown
    >;
    return general('VALIDATION_FAILED', {
      fields: [{ path: '', message: 'This is too large to save.' }],
      ...(given['limitBytes'] ? { limitBytes: given['limitBytes'] } : {}),
    });
  }
  if (isContractCode(code)) {
    return new Refusal(
      code,
      sentence ?? code,
      detailsFor(code, wire.details),
      ERROR_STATUS[code],
    );
  }
  if (code in PLATFORM_CODES) {
    const mapped = PLATFORM_CODES[code];
    return new Refusal(mapped, sentence ?? SENTENCES.FORBIDDEN, {
      ...(detailsFor(mapped, wire.details) as object | undefined),
      platformCode: code,
    });
  }
  if (
    status === 0 ||
    status === 402 ||
    status === 503 ||
    status === 540 ||
    BUSY_STATES.has(code)
  ) {
    return general('SERVICE_UNAVAILABLE');
  }
  if (status === 401 || /^PGRST30[1-3]$/.test(code)) {
    return general('UNAUTHENTICATED');
  }
  if (code === '42501') {
    return general('FORBIDDEN');
  }
  if (status === 429) {
    return general('RATE_LIMITED', { retryAfterSeconds: 60 });
  }
  return general('INTERNAL_ERROR');
}
