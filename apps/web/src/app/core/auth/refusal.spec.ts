import { HttpErrorResponse } from '@angular/common/http';
import { refusalOf } from './refusal';

const envelope = (code: string, details?: unknown) => ({
  data: null,
  error: { code, message: 'A sentence.', details },
  meta: { requestId: 'req-1', timestamp: '2026-11-26T00:00:00.000Z' },
});

describe('refusalOf', () => {
  it('reads the code, the details and the request identifier of a refusal in the envelope', () => {
    const refused = new HttpErrorResponse({
      status: 429,
      error: envelope('RATE_LIMITED', { retryAfterSeconds: 40 }),
    });

    expect(refusalOf(refused)).toEqual({
      code: 'RATE_LIMITED',
      details: { retryAfterSeconds: 40 },
      requestId: 'req-1',
    });
  });

  it('reads the same from a failure the access layer has already unwrapped', () => {
    const failure = {
      status: 401,
      code: 'UNAUTHENTICATED',
      message: 'A sentence.',
      details: undefined,
      requestId: 'req-2',
    };

    expect(refusalOf(failure)).toEqual({
      code: 'UNAUTHENTICATED',
      details: undefined,
      requestId: 'req-2',
    });
  });

  it('gives no code where no answer arrived, or the answer is not an envelope', () => {
    const nothing = { code: null, details: undefined, requestId: null };

    expect(refusalOf(new HttpErrorResponse({ status: 0 }))).toEqual(nothing);
    expect(
      refusalOf(new HttpErrorResponse({ status: 502, error: '<html></html>' })),
    ).toEqual(nothing);
    expect(refusalOf(new Error('offline'))).toEqual(nothing);
    expect(refusalOf(null)).toEqual(nothing);
  });

  it('gives no code for one the contract does not hold', () => {
    const refused = new HttpErrorResponse({
      status: 400,
      error: envelope('MADE_UP'),
    });

    expect(refusalOf(refused).code).toBeNull();
  });
});
