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
import { vi } from 'vitest';
import { ANSWERED_EVENT } from '../fixture/fixture-door.fixture';
import {
  BEFORE_PLATFORM,
  FIXTURE_DOOR,
  backendInterceptor,
} from './backend.interceptor';
import { demoBackend } from './demo/demo-backend';
import { DemoKeeping } from './demo-keeping';
import { clearBackendMode, setBackendMode } from './backend-mode';
import { forgetPlatformConfig } from './platform-config';
import { NOBODY_SIGNED_IN, PLATFORM_AUTH } from './platform-seam';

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

describe('backendInterceptor, with the test-only backend behind the door', () => {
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

describe('backendInterceptor, in a tab of the platform', () => {
  const CONFIG = {
    supabaseUrl: 'https://project.example.test',
    publishableKey: 'key',
    googleEnabled: true,
  };
  let asked: { address: string; headers: Record<string, string> }[];

  function serve(config: unknown, me: unknown = { id: 'person' }): void {
    asked = [];
    vi.stubGlobal('fetch', (address: string, init?: RequestInit) => {
      asked.push({
        address: String(address),
        headers: (init?.headers ?? {}) as Record<string, string>,
      });
      return Promise.resolve(
        String(address).endsWith('platform.config.json')
          ? new Response(JSON.stringify(config), { status: config ? 200 : 404 })
          : new Response(JSON.stringify(me), { status: 200 }),
      );
    });
  }

  beforeEach(() => {
    forgetPlatformConfig();
    setBackendMode('platform');
  });
  afterEach(() => {
    clearBackendMode();
    vi.unstubAllGlobals();
    TestBed.inject(HttpTestingController).verify();
  });

  it('says the service cannot be reached where the build has no configuration, and asks again next time', async () => {
    serve(null);
    const { http } = setUp();
    const failure = await failureOf(
      firstValueFrom(http.get('/api/v1/public-config')),
    );
    expect(failure.status).toBe(503);
    expect(failure.error.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(asked).toHaveLength(1);
  });

  it('is answered by the platform: the session keeper\'s token and workspace go with the call, once whatever must come first has settled, and the test-only backend is left alone', async () => {
    serve(CONFIG);
    let entered = false;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([backendInterceptor])),
        provideHttpClientTesting(),
        {
          provide: BEFORE_PLATFORM,
          useValue: async () => {
            await Promise.resolve();
            entered = true;
          },
        },
        {
          provide: PLATFORM_AUTH,
          useValue: {
            ...NOBODY_SIGNED_IN,
            accessToken: () => Promise.resolve('token'),
            workspaceId: () => 'workspace',
          },
        },
      ],
    });
    const http = TestBed.inject(HttpClient);
    const lasting = TestBed.inject(DemoKeeping).lasting();
    const heard: unknown[] = [];
    const listen = (event: Event) => heard.push((event as CustomEvent).detail);
    document.addEventListener(ANSWERED_EVENT, listen);
    try {
      const config = await firstValueFrom(
        http.get<{ data: { signInProvider: string } }>('/api/v1/public-config'),
      );
      expect(config.data.signInProvider).toBe('GOOGLE');
      expect(entered).toBe(true);
      const me = await firstValueFrom(
        http.get<{ data: { id: string } }>('/api/v1/users/me'),
      );
      expect(me.data.id).toBe('person');
    } finally {
      document.removeEventListener(ANSWERED_EVENT, listen);
    }
    expect(asked.map(({ address }) => address).slice(1)).toEqual([
      'https://project.example.test/rest/v1/rpc/me',
    ]);
    expect(asked[1].headers).toMatchObject({
      apikey: 'key',
      Authorization: 'Bearer token',
    });
    // Real answers are said to nobody: only the test-only backend announces.
    expect(heard).toEqual([]);
    expect(TestBed.inject(DemoKeeping).lasting()).toBe(lasting);
  });
});

describe('backendInterceptor, in the build that ships, where nobody is signed in', () => {
  function shipped() {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([backendInterceptor])),
        provideHttpClientTesting(),
        { provide: FIXTURE_DOOR, useValue: null },
      ],
    });
    return TestBed.inject(HttpClient);
  }
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('says that people sign in with Google, that nobody is signed in, and that the site is Orbit’s own, with nothing fetched', async () => {
    const fetched = vi.fn();
    vi.stubGlobal('fetch', fetched);
    try {
      const http = shipped();
      const config = await firstValueFrom(
        http.get<{ data: { signInProvider: string } }>('/api/v1/public-config'),
      );
      expect(config.data.signInProvider).toBe('GOOGLE');
      const me = await failureOf(firstValueFrom(http.get('/api/v1/users/me')));
      expect(me.status).toBe(401);
      expect(me.error.error.code).toBe('UNAUTHENTICATED');
      const settings = await firstValueFrom(
        http.get<{
          data: {
            companyName: string;
            logo: unknown;
            copyrightLine: string;
            privacyPolicy: { content: { content: unknown[] } };
          };
        }>('/api/v1/site-settings'),
      );
      expect(settings.data).toMatchObject({
        companyName: 'Orbit',
        logo: null,
        copyrightLine: '',
      });
      expect(settings.data.privacyPolicy.content.content).toEqual([]);
      expect(fetched).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('refuses everything else as it would be refused for anyone not signed in, and announces nothing', async () => {
    const http = shipped();
    const heard: unknown[] = [];
    const listen = (event: Event) => heard.push(event);
    document.addEventListener(ANSWERED_EVENT, listen);
    try {
      for (const path of ['users', 'cycles', 'demo/people', 'reports/mine']) {
        const refused = await failureOf(
          firstValueFrom(http.get(`/api/v1/${path}`)),
        );
        expect(refused.status).toBe(401);
      }
      const signIn = await failureOf(
        firstValueFrom(http.post('/api/v1/auth/sign-in', { userId: 'x' })),
      );
      expect(signIn.status).toBe(401);
    } finally {
      document.removeEventListener(ANSWERED_EVENT, listen);
    }
    expect(heard).toEqual([]);
  });
});
