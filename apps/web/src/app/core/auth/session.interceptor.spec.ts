import {
  HttpClient,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ERROR_STATUS, type ErrorCode } from '@orbit360/contract';
import { Subject } from 'rxjs';
import { sessionInterceptor } from './session.interceptor';
import { SessionService } from './session.service';

const HEADER = 'X-Orbit360-Request';

function setUp({ signedIn = true } = {}) {
  const ended = signal(false);
  const restored = new Subject<void>();
  const session = {
    ended,
    restored,
    // As the service does it: only a signed-in page can find its session ended.
    sessionEnded: vi.fn(() => ended.set(signedIn)),
  };
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withInterceptors([sessionInterceptor])),
      provideHttpClientTesting(),
      { provide: SessionService, useValue: session },
    ],
  });
  return {
    http: TestBed.inject(HttpClient),
    sent: TestBed.inject(HttpTestingController),
    session,
    /** The same person has signed in again in the dialog. */
    restore: () => {
      ended.set(false);
      restored.next();
    },
  };
}

function refuse(request: TestRequest, code: ErrorCode): void {
  request.flush(
    {
      data: null,
      error: { code, message: 'A sentence from the server.' },
      meta: { requestId: 'req-1', timestamp: '2026-11-26T00:00:00.000Z' },
    },
    { status: ERROR_STATUS[code], statusText: 'Refused' },
  );
}

/** What a caller is handed: its answer, or its refusal. */
function outcomeOf(call: ReturnType<HttpClient['get']>) {
  const outcome = {
    answer: undefined as unknown,
    status: undefined as number | undefined,
  };
  call.subscribe({
    next: (answer) => (outcome.answer = answer),
    error: (error: { status: number }) => (outcome.status = error.status),
  });
  return outcome;
}

describe('sessionInterceptor', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  describe('what every call to the API carries', () => {
    it('sends the request header and the credentials with a change', () => {
      const { http, sent } = setUp();

      http
        .post('/api/v1/auth/sign-in', { username: 'kolbyjw', password: 'x' })
        .subscribe();

      const { request } = sent.expectOne('/api/v1/auth/sign-in');
      expect(request.headers.get(HEADER)).toBe('1');
      expect(request.withCredentials).toBe(true);
      expect(request.body).toEqual({ username: 'kolbyjw', password: 'x' });
    });

    it('sends them with a read as well', () => {
      const { http, sent } = setUp();

      http.get('/api/v1/users/me').subscribe();

      const { request } = sent.expectOne('/api/v1/users/me');
      expect(request.headers.get(HEADER)).toBe('1');
      expect(request.withCredentials).toBe(true);
    });

    it.each([
      '/assets/icons.svg',
      'https://elsewhere.example/api/v1/users/me',
      '/apiary',
    ])('leaves a request to %s as it was', (address) => {
      const { http, sent } = setUp();

      http.get(address).subscribe();

      const { request } = sent.expectOne(address);
      expect(request.headers.has(HEADER)).toBe(false);
      expect(request.withCredentials).toBe(false);
    });

    it('sets no credential of its own: the cookie is the browser’s business', () => {
      const { http, sent } = setUp();

      http.get('/api/v1/cycles').subscribe();

      expect(sent.expectOne('/api/v1/cycles').request.headers.keys()).toEqual([
        HEADER,
      ]);
    });
  });

  describe('a session that has ended', () => {
    it('says so, and sends nothing again while the person has not signed in', () => {
      const { http, sent, session } = setUp();
      const outcome = outcomeOf(
        http.put('/api/v1/responses/a-1', { text: 'typed' }),
      );

      refuse(sent.expectOne('/api/v1/responses/a-1'), 'UNAUTHENTICATED');

      expect(session.sessionEnded).toHaveBeenCalledTimes(1);
      expect(outcome).toEqual({ answer: undefined, status: undefined });
      sent.expectNone('/api/v1/responses/a-1');
    });

    it('sends the refused request once more when the same person has signed in again', () => {
      const { http, sent, restore } = setUp();
      const outcome = outcomeOf(
        http.put('/api/v1/responses/a-1', { text: 'typed' }),
      );
      refuse(sent.expectOne('/api/v1/responses/a-1'), 'UNAUTHENTICATED');

      restore();

      const again = sent.expectOne('/api/v1/responses/a-1');
      expect(again.request.body).toEqual({ text: 'typed' });
      expect(again.request.headers.get(HEADER)).toBe('1');
      again.flush({ data: { saved: true } });
      expect(outcome.answer).toEqual({ data: { saved: true } });
    });

    it('holds every request refused together, and sends each once', () => {
      const { http, sent, session, restore } = setUp();
      const paths = [1, 2, 3, 4, 5].map((n) => `/api/v1/cycles/${n}`);
      const outcomes = paths.map((path) => outcomeOf(http.get(path)));
      paths.forEach((path) => refuse(sent.expectOne(path), 'UNAUTHENTICATED'));

      expect(session.ended()).toBe(true);
      restore();

      paths.forEach((path) => sent.expectOne(path).flush({ data: path }));
      expect(outcomes.map(({ answer }) => answer)).toEqual(
        paths.map((data) => ({ data })),
      );
    });

    // A download asks for a file, so its refusal arrives as a file too: the
    // code is inside it, and is read before anything is decided.
    describe('a download', () => {
      const DOWNLOAD = '/api/v1/exports/e-1/download';
      const asFile = (code: ErrorCode) =>
        new Blob([
          JSON.stringify({
            data: null,
            error: { code, message: 'A sentence from the server.' },
            meta: { requestId: 'req-1', timestamp: '2026-11-26T00:00:00.000Z' },
          }),
        ]);
      const refuseFile = (request: TestRequest, code: ErrorCode) =>
        request.flush(asFile(code), {
          status: ERROR_STATUS[code],
          statusText: 'Refused',
        });
      const download = (http: HttpClient) => {
        const outcome = { file: undefined as unknown, status: 0 };
        http.post(DOWNLOAD, null, { responseType: 'blob' }).subscribe({
          next: (file) => (outcome.file = file),
          error: (error: { status: number }) => (outcome.status = error.status),
        });
        return outcome;
      };
      /** Lets the file be read, which takes a moment. */
      const read = () => new Promise((resolve) => setTimeout(resolve, 20));

      beforeAll(() => {
        // The test environment's Blob cannot be read as text, which every supported
        // browser's can.
        if (typeof Blob.prototype.text !== 'function') {
          Blob.prototype.text = function (this: Blob): Promise<string> {
            return new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = () => reject(reader.error);
              reader.readAsText(this);
            });
          };
        }
      });

      it('refused as signed out is a session that has ended, and is sent once more after signing in again', async () => {
        const { http, sent, session, restore } = setUp();
        const outcome = download(http);

        refuseFile(sent.expectOne(DOWNLOAD), 'UNAUTHENTICATED');
        await read();

        expect(session.sessionEnded).toHaveBeenCalledTimes(1);
        expect(outcome).toEqual({ file: undefined, status: 0 });
        sent.expectNone(DOWNLOAD);

        restore();
        const file = new Blob(['a,b']);
        sent.expectOne(DOWNLOAD).flush(file);
        expect(outcome.file).toBe(file);
      });

      it('refused for any other reason is handed to its caller, and nothing is held', async () => {
        const { http, sent, session } = setUp();
        const outcome = download(http);

        refuseFile(sent.expectOne(DOWNLOAD), 'EXPORT_EXPIRED');
        await read();

        expect(session.sessionEnded).not.toHaveBeenCalled();
        expect(outcome.status).toBe(ERROR_STATUS.EXPORT_EXPIRED);
      });
    });

    it('sends it once only: a second refusal is the caller’s', () => {
      const { http, sent, session, restore } = setUp();
      const outcome = outcomeOf(http.get('/api/v1/cycles'));
      refuse(sent.expectOne('/api/v1/cycles'), 'UNAUTHENTICATED');
      restore();

      refuse(sent.expectOne('/api/v1/cycles'), 'UNAUTHENTICATED');

      expect(outcome.status).toBe(401);
      expect(session.sessionEnded).toHaveBeenCalledTimes(2);
      restore();
      sent.expectNone('/api/v1/cycles');
    });

    it('sends nothing for a person who never comes back: another person gets a fresh page', () => {
      const { http, sent } = setUp();
      const outcome = outcomeOf(
        http.put('/api/v1/responses/a-1', { text: 'typed' }),
      );

      refuse(sent.expectOne('/api/v1/responses/a-1'), 'UNAUTHENTICATED');
      // No restoration: the session service reloads the address for a different person.

      expect(outcome).toEqual({ answer: undefined, status: undefined });
    });

    it('hands a refusal to its caller when nobody was signed in, and holds nothing', () => {
      const { http, sent, session } = setUp({ signedIn: false });
      const outcome = outcomeOf(http.get('/api/v1/cycles'));

      refuse(sent.expectOne('/api/v1/cycles'), 'UNAUTHENTICATED');

      expect(outcome.status).toBe(401);
      expect(session.ended()).toBe(false);
    });

    it.each(['/api/v1/users/me', '/api/v1/auth/sign-out'])(
      'leaves a refusal of %s to the session service, whose call it is',
      (address) => {
        const { http, sent, session } = setUp();
        const outcome = outcomeOf(http.get(address));

        refuse(sent.expectOne(address), 'UNAUTHENTICATED');

        expect(outcome.status).toBe(401);
        expect(session.sessionEnded).not.toHaveBeenCalled();
      },
    );

    it('does not take a refused sign-in for a session that has ended', () => {
      const { http, sent, session } = setUp();
      const outcome = outcomeOf(http.post('/api/v1/auth/sign-in', {}));

      refuse(sent.expectOne('/api/v1/auth/sign-in'), 'SIGN_IN_FAILED');

      expect(outcome.status).toBe(401);
      expect(session.sessionEnded).not.toHaveBeenCalled();
    });

    it('says that the session has ended when a password change is refused, and never sends a password again', () => {
      const { http, sent, session, restore } = setUp();
      const outcome = outcomeOf(http.post('/api/v1/auth/change-password', {}));

      refuse(sent.expectOne('/api/v1/auth/change-password'), 'UNAUTHENTICATED');

      expect(session.sessionEnded).toHaveBeenCalledTimes(1);
      expect(outcome.status).toBe(401);
      restore();
      sent.expectNone('/api/v1/auth/change-password');
    });

    it.each<ErrorCode>([
      'FORBIDDEN',
      'PASSWORD_CHANGE_REQUIRED',
      'INTERNAL_ERROR',
      'RATE_LIMITED',
    ])(
      'hands a %s refusal to its caller unchanged, and sends nothing again',
      (code) => {
        const { http, sent, session } = setUp();
        const outcome = outcomeOf(http.get('/api/v1/cycles'));

        refuse(sent.expectOne('/api/v1/cycles'), code);

        expect(outcome.status).toBe(ERROR_STATUS[code]);
        expect(session.sessionEnded).not.toHaveBeenCalled();
      },
    );

    it('hands over a call that had no answer', () => {
      const { http, sent, session } = setUp();
      const outcome = outcomeOf(http.get('/api/v1/cycles'));

      sent.expectOne('/api/v1/cycles').error(new ProgressEvent('error'));

      expect(outcome.status).toBe(0);
      expect(session.sessionEnded).not.toHaveBeenCalled();
    });
  });
});
