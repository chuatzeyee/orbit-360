import {
  HttpClient,
  HttpParams,
  type HttpInterceptorFn,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ERROR_STATUS,
  type ErrorCode,
  type PublicConfiguration,
} from '@orbit360/contract';
import { type Observable, firstValueFrom } from 'rxjs';
import { ApiClientService } from './api-client.service';
import { ApiFailure, GENERAL_FAILURE_MESSAGE, NoAnswer } from './api-failure';

const META = { requestId: 'req-42', timestamp: '2026-11-26T08:00:00.000Z' };
const CONFIGURATION: PublicConfiguration = {
  signInProvider: 'LOCAL',
  environment: 'test',
  supportContact: null,
};

function success<T>(data: T) {
  return { data, meta: META };
}

function failure(code: string, details?: unknown) {
  return {
    data: null,
    error: { code, message: 'A sentence from the server.', details },
    meta: META,
  };
}

/** What a call ends in: its data, or the failure it was handed. */
async function outcomeOf(call: Observable<unknown>, answer: () => void) {
  const settled = firstValueFrom(call).then(
    (data) => ({ data, failure: undefined }),
    (thrown: unknown) => ({ data: undefined, failure: thrown }),
  );
  answer();
  return settled;
}

describe('ApiClientService: the one way the web client calls the API', () => {
  let api: ApiClientService;
  let sent: HttpTestingController;
  /** What the interceptors below the layer saw, as the identity interceptor would. */
  let seen: { url: string; headers: string[]; withCredentials: boolean }[];

  beforeEach(() => {
    seen = [];
    const observe: HttpInterceptorFn = (request, next) => {
      seen.push({
        url: request.url,
        headers: request.headers.keys(),
        withCredentials: request.withCredentials,
      });
      return next(request);
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([observe])),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(ApiClientService);
    sent = TestBed.inject(HttpTestingController);
    // The clock is the test's, so that a repeat after a pause would be seen.
    vi.useFakeTimers();
  });

  afterEach(() => {
    sent.verify();
    vi.useRealTimers();
  });

  describe('a call that succeeds', () => {
    it('is sent to the API on the page’s own origin and hands over the data of the envelope', async () => {
      const { data } = await outcomeOf(
        api.get<PublicConfiguration>('/public-config'),
        () =>
          sent
            .expectOne({ method: 'GET', url: '/api/v1/public-config' })
            .flush(success(CONFIGURATION)),
      );

      expect(data).toEqual(CONFIGURATION);
    });

    it('sends the query parameters it is given', async () => {
      const params = new HttpParams().set('page', 2).set('search', 'tan');

      await outcomeOf(api.get('/users', params), () =>
        sent
          .expectOne(
            (request) =>
              request.url === '/api/v1/users' &&
              request.params.get('page') === '2' &&
              request.params.get('search') === 'tan',
          )
          .flush(success({ items: [] })),
      );
    });

    it.each(['post', 'put', 'patch'] as const)(
      'sends the body of a %s as JSON and hands over the data',
      async (method) => {
        const body = { displayName: 'Tansy Wynn Lowe' };

        const { data } = await outcomeOf(
          api[method]('/users/u-1', body),
          () => {
            const request = sent.expectOne({
              method: method.toUpperCase(),
              url: '/api/v1/users/u-1',
            });
            expect(request.request.body).toEqual(body);
            expect(request.request.responseType).toBe('json');
            request.flush(success({ id: 'u-1' }));
          },
        );

        expect(data).toEqual({ id: 'u-1' });
      },
    );

    it('hands over null for an operation with nothing to return', async () => {
      const { data, failure: failed } = await outcomeOf(
        api.post('/auth/sign-out', null),
        () =>
          sent.expectOne('/api/v1/auth/sign-out').flush(success(null), {
            status: 200,
            statusText: 'OK',
          }),
      );

      expect(failed).toBeUndefined();
      expect(data).toBeNull();
    });

    it('sends a deletion with no body and completes with nothing', async () => {
      const { data, failure: failed } = await outcomeOf(
        api.delete('/surveys/s-1'),
        () => {
          const request = sent.expectOne({
            method: 'DELETE',
            url: '/api/v1/surveys/s-1',
          });
          expect(request.request.body).toBeNull();
          request.flush(success(null));
        },
      );

      expect(failed).toBeUndefined();
      expect(data).toBeUndefined();
    });
  });

  describe('a call that is refused or fails', () => {
    it('hands the caller the code, the message, the details and the request identifier', async () => {
      const details = {
        fields: [{ path: 'username', message: 'is already in use' }],
      };

      const { failure: failed } = await outcomeOf(
        api.post('/users', { username: 'tan.wl' }),
        () =>
          sent
            .expectOne('/api/v1/users')
            .flush(failure('VALIDATION_FAILED', details), {
              status: 400,
              statusText: 'Bad Request',
            }),
      );

      expect(failed).toBeInstanceOf(ApiFailure);
      expect(failed).toMatchObject({
        answered: true,
        status: 400,
        code: 'VALIDATION_FAILED',
        message: 'A sentence from the server.',
        details,
        requestId: 'req-42',
      });
    });

    it.each<ErrorCode>([
      'UNAUTHENTICATED',
      'FORBIDDEN',
      'REQUEST_HEADER_MISSING',
      'NOT_FOUND',
      'CONFLICT',
      'RATE_LIMITED',
      'INTERNAL_ERROR',
      'SERVICE_UNAVAILABLE',
      'SIGN_IN_FAILED',
      'PASSWORD_CHANGE_REQUIRED',
    ])('hands over %s under its own code and status', async (code) => {
      const { failure: failed } = await outcomeOf(api.get('/users/me'), () =>
        sent.expectOne('/api/v1/users/me').flush(failure(code), {
          status: ERROR_STATUS[code],
          statusText: 'Refused',
        }),
      );

      expect(failed).toBeInstanceOf(ApiFailure);
      expect((failed as ApiFailure).code).toBe(code);
      expect((failed as ApiFailure).status).toBe(ERROR_STATUS[code]);
    });

    it.each(['get', 'post', 'put', 'patch', 'delete'] as const)(
      'never sends a refused %s again of its own accord',
      async (method) => {
        const call =
          method === 'get' || method === 'delete'
            ? api[method]('/cycles/c-1')
            : api[method]('/cycles/c-1', {});

        const { failure: failed } = await outcomeOf(call, () =>
          sent
            .expectOne('/api/v1/cycles/c-1')
            .flush(failure('SERVICE_UNAVAILABLE'), {
              status: 503,
              statusText: 'Service Unavailable',
            }),
        );

        expect(failed).toBeInstanceOf(ApiFailure);
        // However long it is left, nothing more is sent.
        await vi.advanceTimersByTimeAsync(60_000);
        sent.expectNone('/api/v1/cycles/c-1');
        expect(seen).toHaveLength(1);
      },
    );

    it('hands over a session that has ended like any other refusal, and leaves the page where it is', async () => {
      const address = location.href;

      const { failure: failed } = await outcomeOf(
        api.put('/assignments/a-1/answers', { answers: [] }),
        () =>
          sent
            .expectOne('/api/v1/assignments/a-1/answers')
            .flush(failure('UNAUTHENTICATED'), {
              status: 401,
              statusText: 'Unauthorized',
            }),
      );

      expect((failed as ApiFailure).code).toBe('UNAUTHENTICATED');
      expect(location.href).toBe(address);
    });

    it('gives the details of a code their type, and none for another code', async () => {
      const { failure: failed } = await outcomeOf(api.get('/users'), () =>
        sent
          .expectOne('/api/v1/users')
          .flush(failure('RATE_LIMITED', { retryAfterSeconds: 30 }), {
            status: 429,
            statusText: 'Too Many Requests',
          }),
      );
      const refused = failed as ApiFailure;

      const seconds: number | undefined =
        refused.detailsFor('RATE_LIMITED')?.retryAfterSeconds;
      expect(seconds).toBe(30);
      expect(refused.detailsFor('VALIDATION_FAILED')).toBeUndefined();
    });
  });

  describe('an answer that does not keep the contract', () => {
    it.each([
      ['a proxy’s page', '<html><body>Bad gateway</body></html>', 502],
      ['an envelope with no error', { data: null, meta: META }, 500],
      [
        'an error with no message',
        { data: null, error: { code: 'CONFLICT' }, meta: META },
        409,
      ],
      ['nothing at all', null, 500],
    ])(
      'is handed over as an unexpected failure with the general message when it is %s',
      async (_what, body, status) => {
        const { failure: failed } = await outcomeOf(api.get('/users'), () =>
          sent
            .expectOne('/api/v1/users')
            .flush(body, { status, statusText: 'Failed' }),
        );

        expect(failed).toBeInstanceOf(ApiFailure);
        expect(failed).toMatchObject({
          answered: true,
          status,
          code: 'INTERNAL_ERROR',
          message: GENERAL_FAILURE_MESSAGE,
          details: undefined,
        });
      },
    );

    it('carries the request identifier of the header where the body has none', async () => {
      const { failure: failed } = await outcomeOf(api.get('/users'), () =>
        sent.expectOne('/api/v1/users').flush('<html></html>', {
          status: 502,
          statusText: 'Bad Gateway',
          headers: { 'X-Request-Id': 'req-from-the-header' },
        }),
      );

      expect((failed as ApiFailure).requestId).toBe('req-from-the-header');
    });

    it('has no request identifier where there is none to be had', async () => {
      const { failure: failed } = await outcomeOf(api.get('/users'), () =>
        sent
          .expectOne('/api/v1/users')
          .flush('', { status: 504, statusText: 'Gateway Timeout' }),
      );

      expect((failed as ApiFailure).requestId).toBeNull();
    });

    it('is an unexpected failure when its code is outside the contract’s closed set, with the status and the identifier kept', async () => {
      const { failure: failed } = await outcomeOf(api.get('/surveys/s-1'), () =>
        sent
          .expectOne('/api/v1/surveys/s-1')
          .flush(failure('SURVEY_NOT_EDITABLE'), {
            status: 409,
            statusText: 'Conflict',
          }),
      );

      expect(failed).toMatchObject({
        status: 409,
        code: 'INTERNAL_ERROR',
        message: GENERAL_FAILURE_MESSAGE,
        requestId: 'req-42',
      });
    });

    it.each([
      ['a page in place of the envelope', '<html></html>'],
      ['an envelope without its metadata', { data: {} }],
      ['a failure envelope sent as a success', failure('CONFLICT')],
      ['a bare value', 7],
    ])('is an unexpected failure when a success is %s', async (_what, body) => {
      const { data, failure: failed } = await outcomeOf(api.get('/users'), () =>
        sent.expectOne('/api/v1/users').flush(body),
      );

      expect(data).toBeUndefined();
      expect(failed).toBeInstanceOf(ApiFailure);
      expect((failed as ApiFailure).code).toBe('INTERNAL_ERROR');
    });
  });

  describe('a call that had no answer at all', () => {
    const noAnswer = (url: string) =>
      sent
        .expectOne(url)
        .error(new ProgressEvent('error'), { status: 0, statusText: '' });

    it('is handed over as a kind of its own, told apart by a field and not by a status', async () => {
      const { failure: failed } = await outcomeOf(
        api.post('/auth/sign-in', { username: 'x' }),
        () => noAnswer('/api/v1/auth/sign-in'),
      );

      expect(failed).toBeInstanceOf(NoAnswer);
      expect(failed).toMatchObject({ answered: false });
      expect(failed).not.toHaveProperty('status');
      expect(failed).not.toHaveProperty('code');
    });

    it('a read is sent once more, and the caller has its data when the second attempt is answered', async () => {
      const { data, failure: failed } = await outcomeOf(
        api.get<PublicConfiguration>('/public-config'),
        () => {
          noAnswer('/api/v1/public-config');
          sent.expectOne('/api/v1/public-config').flush(success(CONFIGURATION));
        },
      );

      expect(failed).toBeUndefined();
      expect(data).toEqual(CONFIGURATION);
      expect(seen).toHaveLength(2);
    });

    it('a read is sent a second time and never a third', async () => {
      const { failure: failed } = await outcomeOf(api.get('/users/me'), () => {
        noAnswer('/api/v1/users/me');
        noAnswer('/api/v1/users/me');
      });

      expect(failed).toBeInstanceOf(NoAnswer);
      await vi.advanceTimersByTimeAsync(60_000);
      sent.expectNone('/api/v1/users/me');
      expect(seen).toHaveLength(2);
    });

    it('a read refused on its second attempt is handed over, and not sent again', async () => {
      const { failure: failed } = await outcomeOf(api.get('/users/me'), () => {
        noAnswer('/api/v1/users/me');
        sent.expectOne('/api/v1/users/me').flush(failure('UNAUTHENTICATED'), {
          status: 401,
          statusText: 'Unauthorized',
        });
      });

      expect((failed as ApiFailure).code).toBe('UNAUTHENTICATED');
      await vi.advanceTimersByTimeAsync(60_000);
      sent.expectNone('/api/v1/users/me');
      expect(seen).toHaveLength(2);
    });

    it.each(['post', 'put', 'patch', 'delete'] as const)(
      'a request that changes data is never sent again: a %s is made once',
      async (method) => {
        const call =
          method === 'delete'
            ? api.delete('/users/u-1')
            : api[method]('/users/u-1', {});

        const { failure: failed } = await outcomeOf(call, () =>
          noAnswer('/api/v1/users/u-1'),
        );

        expect(failed).toBeInstanceOf(NoAnswer);
        await vi.advanceTimersByTimeAsync(60_000);
        sent.expectNone('/api/v1/users/u-1');
        expect(seen).toHaveLength(1);
      },
    );
  });

  describe('credentials and the request header are not this layer’s', () => {
    it('sets no credential, no request header and no header of its own on any call', async () => {
      await outcomeOf(api.get('/users/me'), () =>
        sent.expectOne('/api/v1/users/me').flush(success({})),
      );
      await outcomeOf(api.post('/auth/sign-in', { username: 'x' }), () =>
        sent.expectOne('/api/v1/auth/sign-in').flush(success({})),
      );
      await outcomeOf(api.delete('/surveys/s-1'), () =>
        sent.expectOne('/api/v1/surveys/s-1').flush(success(null)),
      );
      await outcomeOf(api.download('/exports/e-1/file'), () =>
        sent
          .expectOne('/api/v1/exports/e-1/file')
          .flush(new Blob(['not a file']), { status: 404, statusText: 'No' }),
      );

      expect(seen).toHaveLength(4);
      for (const request of seen) {
        expect(request.headers).toEqual([]);
        expect(request.withCredentials).toBe(false);
      }
    });

    it('passes every call through the interceptors, where the identity code adds both', async () => {
      await outcomeOf(api.get('/users/me'), () =>
        sent.expectOne('/api/v1/users/me').flush(success({})),
      );

      expect(seen.map((request) => request.url)).toEqual(['/api/v1/users/me']);
      expect(TestBed.inject(HttpClient)).toBeDefined();
    });

    it('holds nothing in the browser’s storage', async () => {
      await outcomeOf(api.get('/users/me'), () =>
        sent.expectOne('/api/v1/users/me').flush(success({})),
      );

      expect(localStorage.length).toBe(0);
      expect(sessionStorage.length).toBe(0);
    });
  });
});
