import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { noBackendInterceptor } from './no-backend.interceptor';

const CONFIGURATION = '/api/v1/public-config';
const ME = '/api/v1/users/me';
const NOT_FOUND = { status: 404, statusText: 'Not Found' };
const REFUSAL = {
  data: null,
  error: { code: 'INTERNAL_ERROR', message: 'A sentence from the server.' },
  meta: { requestId: 'req-1', timestamp: '2026-11-26T00:00:00.000Z' },
};

function setUp() {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withInterceptors([noBackendInterceptor])),
      provideHttpClientTesting(),
    ],
  });
  return {
    http: TestBed.inject(HttpClient),
    sent: TestBed.inject(HttpTestingController),
  };
}

/** What a caller is handed: the answer's body, or the failure. */
const outcomeOf = (call: ReturnType<HttpClient['get']>) =>
  firstValueFrom(call).then(
    (body) => ({ body, failure: null }),
    (failure: unknown) => ({ body: null, failure: failure as HttpErrorResponse }),
  );

describe('noBackendInterceptor', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('still sends the read of the public configuration', () => {
    const { http, sent } = setUp();
    http.get(CONFIGURATION).subscribe({ error: () => undefined });
    sent.expectOne(CONFIGURATION).flush('<html></html>', NOT_FOUND);
  });

  it("answers the public configuration where a static host's page came back", async () => {
    const { http, sent } = setUp();
    const outcome = outcomeOf(http.get(CONFIGURATION));
    sent.expectOne(CONFIGURATION).flush('<html></html>', NOT_FOUND);
    expect((await outcome).body).toEqual({
      data: {
        signInProvider: 'LOCAL',
        environment: 'static',
        supportContact: null,
      },
      meta: { requestId: 'static', timestamp: expect.any(String) },
    });
  });

  it('answers the public configuration where no answer arrived', async () => {
    const { http, sent } = setUp();
    const outcome = outcomeOf(http.get(CONFIGURATION));
    sent.expectOne(CONFIGURATION).error(new ProgressEvent('error'));
    expect((await outcome).failure).toBeNull();
  });

  it('refuses the read of the signed-in person as unauthenticated', async () => {
    const { http, sent } = setUp();
    const outcome = outcomeOf(http.get(ME));
    sent.expectOne(ME).flush('<html></html>', NOT_FOUND);
    const { failure } = await outcome;
    expect(failure?.status).toBe(401);
    expect(failure?.error).toMatchObject({
      data: null,
      error: { code: 'UNAUTHENTICATED' },
      meta: { requestId: 'static' },
    });
  });

  it('hands over an answer an API gave, success or refusal, as it came', async () => {
    const { http, sent } = setUp();
    const answered = outcomeOf(http.get(CONFIGURATION));
    sent.expectOne(CONFIGURATION).flush({ data: 'theirs', meta: {} });
    expect((await answered).body).toEqual({ data: 'theirs', meta: {} });

    const refused = outcomeOf(http.get(ME));
    sent
      .expectOne(ME)
      .flush(REFUSAL, { status: 500, statusText: 'Server Error' });
    const { failure } = await refused;
    expect(failure?.status).toBe(500);
    expect(failure?.error).toEqual(REFUSAL);
  });

  it('leaves every other call to fail as it fails', async () => {
    const { http, sent } = setUp();
    const read = outcomeOf(http.get('/api/v1/cycles'));
    sent.expectOne('/api/v1/cycles').flush('<html></html>', NOT_FOUND);
    expect((await read).failure?.status).toBe(404);

    const change = outcomeOf(http.post(ME, {}));
    sent.expectOne(ME).flush('<html></html>', NOT_FOUND);
    expect((await change).failure?.status).toBe(404);
  });
});
