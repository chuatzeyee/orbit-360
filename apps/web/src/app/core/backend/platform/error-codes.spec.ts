import { ERROR_CODES, ERROR_STATUS } from '@orbit360/contract';
import { PLATFORM_CODES, platformCodeOf, refusalFrom } from './error-codes';

const refused = (status: number, body: unknown = null) =>
  refusalFrom({ ok: false, status, body });

describe('a refused call as the application has it', () => {
  it('keeps every code of the contract, with the one status registered for it', () => {
    for (const code of ERROR_CODES) {
      if (code === 'PAYLOAD_TOO_LARGE') continue;
      const refusal = refused(400, { code, message: 'Said by the database.' });
      expect(refusal.code).toBe(code);
      expect(refusal.status).toBe(ERROR_STATUS[code]);
      expect(refusal.message).toBe('Said by the database.');
    }
  });

  it('maps each of the platform\'s own codes onto a contract code and keeps the original', () => {
    expect(Object.keys(PLATFORM_CODES).sort()).toEqual([
      'ACCOUNT_BLOCKED',
      'AGREEMENT_REQUIRED',
      'ASSIGNMENT_HELD',
      'COACH_BUSY',
      'COACH_LIMIT_ORGANISATION',
      'COACH_LIMIT_PERSON',
      'COACH_LIMIT_SERVICE',
      'COACH_OFF',
      'COUNTRY_UNKNOWN',
      'EMAIL_NOT_VERIFIED',
      'LISTED_ONLY',
      'NOTICE_NOT_SEEN',
      'OUTSIDE_SINGAPORE',
      'PERSON_LINKED',
      'PLATFORM_FULL',
      'PREVIEW_ONLY',
      'QUOTA_EXCEEDED',
      'SLUG_NOT_ALLOWED',
      'SLUG_TAKEN',
      'WORKSPACE_SUSPENDED',
    ]);
    for (const [code, mapped] of Object.entries(PLATFORM_CODES)) {
      const body = { code, message: 'Said.', details: { limit: 'people' } };
      const refusal = refused(403, body);
      expect(refusal.code).toBe(mapped);
      expect(refusal.status).toBe(ERROR_STATUS[mapped]);
      expect(refusal.details).toMatchObject({ platformCode: code, limit: 'people' });
      expect(platformCodeOf(body)).toBe(code);
    }
    expect(platformCodeOf({ code: 'NOT_FOUND' })).toBeNull();
  });

  it('makes the details of a contract code whole', () => {
    expect(refused(422, { code: 'VALIDATION_FAILED' }).details).toEqual({ fields: [] });
    expect(refused(429, { code: 'RATE_LIMITED' }).details).toEqual({
      retryAfterSeconds: 60,
    });
  });

  it('says a request too large is not valid, never a failure of the server', () => {
    for (const refusal of [
      refused(413),
      refused(411),
      refused(400, { code: 'PAYLOAD_TOO_LARGE', details: { maxBytes: 9 } }),
    ]) {
      expect(refusal.code).toBe('VALIDATION_FAILED');
      expect(refusal.status).toBe(ERROR_STATUS.VALIDATION_FAILED);
    }
  });

  it.each([
    [0, null, 'SERVICE_UNAVAILABLE'],
    [402, null, 'SERVICE_UNAVAILABLE'],
    [503, null, 'SERVICE_UNAVAILABLE'],
    [540, null, 'SERVICE_UNAVAILABLE'],
    [500, { code: '57014' }, 'SERVICE_UNAVAILABLE'],
    [500, { code: '55P03' }, 'SERVICE_UNAVAILABLE'],
    [500, { code: '40001' }, 'SERVICE_UNAVAILABLE'],
    [401, null, 'UNAUTHENTICATED'],
    [400, { code: 'PGRST301' }, 'UNAUTHENTICATED'],
    [403, { code: '42501', message: 'permission denied for function x' }, 'FORBIDDEN'],
    [429, null, 'RATE_LIMITED'],
    [500, { code: 'XX000', message: 'relation app.secret does not exist' }, 'INTERNAL_ERROR'],
    [404, { code: 'PGRST202', message: 'Could not find the function' }, 'INTERNAL_ERROR'],
    [500, 'not json', 'INTERNAL_ERROR'],
  ] as const)('%i %j is %s', (status, body, code) => {
    const refusal = refused(status, body);
    expect(refusal.code).toBe(code);
    // Nothing the database said about itself reaches a page.
    expect(refusal.message).not.toMatch(/relation|function|permission denied/);
  });
});
