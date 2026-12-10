import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { type Observable, firstValueFrom } from 'rxjs';
import { ApiClientService } from './api-client.service';
import { ApiFailure, GENERAL_FAILURE_MESSAGE, NoAnswer } from './api-failure';

// The test environment's Blob cannot be read as text, which every supported
// browser's can. This stands in for that one method, over the reader the
// environment does have.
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

const FILE = '/api/v1/exports/e-1/file';
const OBJECT_URL = 'blob:orbit360/3f9c';

/** What a download ends in: nothing, or the failure it was handed. */
async function outcomeOf(call: Observable<void>, answer: () => void) {
  const settled = firstValueFrom(call).then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  answer();
  return settled;
}

describe('ApiClientService.download: a file fetched through the layer and saved from the answer', () => {
  let api: ApiClientService;
  let sent: HttpTestingController;
  let saved: { href: string; name: string }[];
  const urls = {
    createObjectURL: URL.createObjectURL,
    revokeObjectURL: URL.revokeObjectURL,
  };

  beforeEach(() => {
    saved = [];
    URL.createObjectURL = vi.fn(() => OBJECT_URL);
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push({ href: this.href, name: this.download });
    });
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ApiClientService);
    sent = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    sent.verify();
    vi.restoreAllMocks();
    Object.assign(URL, urls);
  });

  const answerWithFile = (disposition?: string) => () =>
    sent.expectOne({ method: 'GET', url: FILE }).flush(new Blob(['a,b\n1,2']), {
      headers: disposition ? { 'Content-Disposition': disposition } : {},
    });

  it('asks for the file like any other call and saves it under the name the answer gives', async () => {
    const file = new Blob(['a,b\n1,2'], { type: 'text/csv' });

    const failed = await outcomeOf(api.download('/exports/e-1/file'), () => {
      const request = sent.expectOne({ method: 'GET', url: FILE });
      expect(request.request.responseType).toBe('blob');
      request.flush(file, {
        headers: {
          'Content-Disposition':
            'attachment; filename="cycle-2026-results.csv"',
        },
      });
    });

    expect(failed).toBeUndefined();
    expect(URL.createObjectURL).toHaveBeenCalledWith(file);
    expect(saved).toEqual([
      { href: OBJECT_URL, name: 'cycle-2026-results.csv' },
    ]);
  });

  it('sends the method the contract gives the route: the download of an export is a POST with no body', async () => {
    const download = '/api/v1/exports/e-1/download';
    const file = new Blob(['a,b\n1,2'], { type: 'text/csv' });

    const failed = await outcomeOf(
      api.download('/exports/e-1/download', undefined, 'POST'),
      () => {
        const request = sent.expectOne({ method: 'POST', url: download });
        expect(request.request.body).toBeNull();
        expect(request.request.responseType).toBe('blob');
        request.flush(file, {
          headers: {
            'Content-Disposition': 'attachment; filename="report.csv"',
          },
        });
      },
    );

    expect(failed).toBeUndefined();
    expect(saved).toEqual([{ href: OBJECT_URL, name: 'report.csv' }]);
  });

  it('never sends the browser to an address of the file', async () => {
    const address = location.href;
    const opened = vi.spyOn(window, 'open');

    await outcomeOf(
      api.download('/exports/e-1/file'),
      answerWithFile('attachment; filename="results.xlsx"'),
    );

    expect(location.href).toBe(address);
    expect(opened).not.toHaveBeenCalled();
    expect(saved.every(({ href }) => href.startsWith('blob:'))).toBe(true);
  });

  it('lets go of the saved copy once the browser has taken it', async () => {
    vi.useFakeTimers();
    try {
      await outcomeOf(
        api.download('/exports/e-1/file'),
        answerWithFile('attachment; filename="results.xlsx"'),
      );
      expect(URL.revokeObjectURL).not.toHaveBeenCalled();

      vi.runAllTimers();

      expect(URL.revokeObjectURL).toHaveBeenCalledWith(OBJECT_URL);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    [
      'the encoded name where the answer gives one',
      `attachment; filename="results.xlsx"; filename*=UTF-8''R%C3%A9sultats%202026.xlsx`,
      'Résultats 2026.xlsx',
    ],
    [
      'a name given without quotation marks',
      'attachment; filename=results.csv',
      'results.csv',
    ],
    [
      'the last part of a name that holds a path',
      'attachment; filename="../../etc/results.csv"',
      'results.csv',
    ],
    [
      'the plain name when the encoded one cannot be read',
      `attachment; filename="results.csv"; filename*=UTF-8''%E0%A4%A`,
      'results.csv',
    ],
    ['a general name where the answer names none', 'attachment', 'download'],
    [
      'a general name where the answer has no such header',
      undefined,
      'download',
    ],
  ])('saves under %s', async (_what, disposition, name) => {
    await outcomeOf(
      api.download('/exports/e-1/file'),
      answerWithFile(disposition),
    );

    expect(saved.map((file) => file.name)).toEqual([name]);
  });

  describe('a download that is refused', () => {
    const refuse = (status: number, body: unknown) => () =>
      sent
        .expectOne(FILE)
        .flush(
          new Blob([typeof body === 'string' ? body : JSON.stringify(body)]),
          {
            status,
            statusText: 'Refused',
          },
        );

    it('hands the caller the code, the message, the details and the request identifier, and saves nothing', async () => {
      const failed = await outcomeOf(
        api.download('/exports/e-1/file'),
        refuse(410, {
          data: null,
          error: { code: 'EXPORT_EXPIRED', message: 'The export has expired.' },
          meta: { requestId: 'req-9', timestamp: '2026-11-26T08:00:00.000Z' },
        }),
      );

      expect(failed).toBeInstanceOf(ApiFailure);
      expect(failed).toMatchObject({
        answered: true,
        status: 410,
        code: 'EXPORT_EXPIRED',
        message: 'The export has expired.',
        requestId: 'req-9',
      });
      expect(saved).toEqual([]);
      expect(URL.createObjectURL).not.toHaveBeenCalled();
    });

    it('is an unexpected failure when the answer is not the envelope', async () => {
      const failed = await outcomeOf(
        api.download('/exports/e-1/file'),
        refuse(502, '<html>Bad gateway</html>'),
      );

      expect(failed).toMatchObject({
        status: 502,
        code: 'INTERNAL_ERROR',
        message: GENERAL_FAILURE_MESSAGE,
      });
      expect(saved).toEqual([]);
    });

    it('is not asked for again, and the page is not replaced', async () => {
      const address = location.href;

      await outcomeOf(
        api.download('/exports/e-1/file'),
        refuse(403, {
          data: null,
          error: { code: 'FORBIDDEN', message: 'No.' },
          meta: { requestId: 'req-9', timestamp: '2026-11-26T08:00:00.000Z' },
        }),
      );

      sent.expectNone(FILE);
      expect(location.href).toBe(address);
    });
  });

  it('hands over a download that had no answer as a kind of its own', async () => {
    const failed = await outcomeOf(api.download('/exports/e-1/file'), () =>
      sent
        .expectOne(FILE)
        .error(new ProgressEvent('error'), { status: 0, statusText: '' }),
    );

    expect(failed).toBeInstanceOf(NoAnswer);
    expect(saved).toEqual([]);
    // A download is audited when it is asked for, so it is asked for once.
    sent.expectNone(FILE);
  });

  it('is an unexpected failure when a success carries no file', async () => {
    const failed = await outcomeOf(api.download('/exports/e-1/file'), () =>
      sent.expectOne(FILE).flush(null),
    );

    expect(failed).toBeInstanceOf(ApiFailure);
    expect((failed as ApiFailure).code).toBe('INTERNAL_ERROR');
    expect(saved).toEqual([]);
  });
});
