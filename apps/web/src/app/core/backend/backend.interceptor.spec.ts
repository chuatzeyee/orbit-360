import {
  HttpClient,
  HttpErrorResponse,
  HttpParams,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ANSWERED_EVENT, backendInterceptor } from './backend.interceptor';
import { demoBackend } from './demo/demo-backend';
import { DemoKeeping } from './demo-keeping';

function setUp() {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withInterceptors([backendInterceptor])),
      provideHttpClientTesting(),
    ],
  });
  return {
    http: TestBed.inject(HttpClient),
    sent: TestBed.inject(HttpTestingController),
  };
}

const failureOf = (call: Promise<unknown>) =>
  call.then(
    () => {
      throw new Error('The call was answered, not refused.');
    },
    (failure: unknown) => failure as HttpErrorResponse,
  );

describe('backendInterceptor', () => {
  beforeEach(() => demoBackend().store.reset());
  // The snapshot is this spec's alone: other specs find the storage as they left it.
  afterAll(() => localStorage.clear());
  // Nothing under the API prefix ever reaches the network.
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('answers a read under the API prefix with the envelope, and sends nothing', async () => {
    const { http } = setUp();
    const body = await firstValueFrom(
      http.get<{ data: { signInProvider: string }; meta: unknown }>(
        '/api/v1/public-config',
      ),
    );
    expect(body.data.signInProvider).toBe('DEMO');
    expect(body.meta).toBeTruthy();
  });

  it('throws a refusal as the HTTP client does, with the status and the envelope', async () => {
    const { http } = setUp();
    const failure = await failureOf(
      firstValueFrom(http.get('/api/v1/users/me')),
    );
    expect(failure).toBeInstanceOf(HttpErrorResponse);
    expect(failure.status).toBe(401);
    expect(failure.error.error.code).toBe('UNAUTHENTICATED');
    expect(failure.headers.get('X-Request-Id')).toBe(
      failure.error.meta.requestId,
    );
  });

  it('answers an address nobody defined as not found, without sending it', async () => {
    const { http } = setUp();
    const missing = await failureOf(
      firstValueFrom(http.get('/api/v1/nothing')),
    );
    expect(missing.status).toBe(404);
  });

  it('announces each answer on the document, refusals included', async () => {
    const { http } = setUp();
    const heard: unknown[] = [];
    const listen = (event: Event) => heard.push((event as CustomEvent).detail);
    document.addEventListener(ANSWERED_EVENT, listen);
    try {
      await firstValueFrom(http.get('/api/v1/public-config'));
      await failureOf(firstValueFrom(http.get('/api/v1/users/me')));
    } finally {
      document.removeEventListener(ANSWERED_EVENT, listen);
    }
    expect(heard).toMatchObject([
      { method: 'GET', path: '/public-config', status: 200 },
      {
        method: 'GET',
        path: '/users/me',
        status: 401,
        body: { error: { code: 'UNAUTHENTICATED' } },
      },
    ]);
  });

  it('reads the query from the address and from the parameters alike', async () => {
    const { http } = setUp();
    const people = (
      await firstValueFrom(
        http.get<{ data: { items: { id: string }[] } }>('/api/v1/demo/people'),
      )
    ).data.items;
    await firstValueFrom(
      http.post('/api/v1/auth/sign-in', { userId: people[0].id }),
    );
    const inAddress = await failureOf(
      firstValueFrom(http.get('/api/v1/cycles?pageSize=0')),
    );
    const asParameters = await failureOf(
      firstValueFrom(
        http.get('/api/v1/cycles', {
          params: new HttpParams().set('pageSize', '0'),
        }),
      ),
    );
    for (const failure of [inAddress, asParameters]) {
      expect(failure.status).toBe(400);
      expect(failure.error.error.details.fields[0].path).toBe('pageSize');
    }
  });

  it('hands a caller that asked for a file its refusal as a file', async () => {
    const { http } = setUp();
    const failure = await failureOf(
      firstValueFrom(http.get('/api/v1/users/me', { responseType: 'blob' })),
    );
    expect(failure.error).toBeInstanceOf(Blob);
    expect((failure.error as Blob).type).toBe('application/json');
  });

  it('passes on a request that is not under the API prefix', () => {
    const { http, sent } = setUp();
    http.get('/assets/picture.svg', { responseType: 'text' }).subscribe();
    sent.expectOne('/assets/picture.svg').flush('');
    http.get('/api/v10/thing').subscribe();
    sent.expectOne('/api/v10/thing').flush({});
  });

  it('tells the page how long what was changed will last, after each answer', async () => {
    const { http } = setUp();
    const keeping = TestBed.inject(DemoKeeping);
    await firstValueFrom(http.post('/api/v1/demo/reset', null));
    expect(keeping.lasting()).toBe('BROWSER');

    const refused = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new DOMException('full', 'QuotaExceededError');
      });
    try {
      await firstValueFrom(http.post('/api/v1/demo/reset', null));
      // Neither storage accepts: the name of the window carries it for the tab.
      expect(keeping.lasting()).toBe('TAB');
      expect(localStorage.length).toBe(0);
    } finally {
      refused.mockRestore();
      window.name = '';
    }
  });
});
