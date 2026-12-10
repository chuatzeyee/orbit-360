import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { CreateExportJobRequest } from '@orbit360/contract';
import { type Observable, firstValueFrom } from 'rxjs';
import { ApiFailure } from '../../../core/api/api-failure';
import { SessionService, sessionInterceptor } from '../../../core/auth';
import { ExportJobsService } from './export-jobs.service';
import { CYCLE, JOB_ID, RATEE, aJob } from './export.testing';

// The test environment's Blob cannot be read as text, which every supported browser's
// can; the access layer reads a refused download that way.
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

const META = { requestId: 'req-9', timestamp: '2026-11-26T06:30:00.000Z' };
const DOWNLOAD = `/api/v1/exports/${JOB_ID}/download`;
const NAME = 'orbit360-mid-year-360-review-2026-tanwl-26Nov2026-1429.xlsx';

/** What a call ends in: its value, or the failure it was handed. */
async function outcomeOf<T>(call: Observable<T>, answer: () => void) {
  const settled = firstValueFrom(call).then(
    (value) => ({ value, failure: undefined }),
    (failure: unknown) => ({ value: undefined, failure }),
  );
  answer();
  return settled;
}

describe('ExportJobsService: the export operations as the contract has them', () => {
  let jobs: ExportJobsService;
  let sent: HttpTestingController;
  let saved: { href: string; name: string }[];
  const urls = {
    createObjectURL: URL.createObjectURL,
    revokeObjectURL: URL.revokeObjectURL,
  };

  beforeEach(() => {
    saved = [];
    URL.createObjectURL = vi.fn(() => 'blob:orbit360/3f9c');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      saved.push({ href: this.href, name: this.download });
    });
    TestBed.configureTestingModule({
      providers: [
        // The real interceptor, so that what the web client sends is what is seen here.
        provideHttpClient(withInterceptors([sessionInterceptor])),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: {} },
      ],
    });
    jobs = TestBed.inject(ExportJobsService);
    sent = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    sent.verify();
    vi.restoreAllMocks();
    Object.assign(URL, urls);
  });

  describe('requesting an export', () => {
    it('posts the body unchanged and hands over the job', async () => {
      const body: CreateExportJobRequest = {
        cycleId: CYCLE.id,
        rateeId: RATEE.id,
        format: 'XLSX',
      };
      const job = aJob();

      const { value } = await outcomeOf(jobs.request(body), () => {
        const request = sent.expectOne({
          method: 'POST',
          url: '/api/v1/exports',
        });
        expect(request.request.body).toEqual(body);
        request.flush(
          { data: job, meta: META },
          { status: 201, statusText: 'Created' },
        );
      });

      expect(value).toEqual(job);
    });

    it('sends a whole cycle as rateeId null, never left out', async () => {
      await outcomeOf(
        jobs.request({ cycleId: CYCLE.id, rateeId: null, format: 'CSV' }),
        () => {
          const request = sent.expectOne('/api/v1/exports');
          const body = request.request.body as CreateExportJobRequest;
          expect(Object.keys(body).sort()).toEqual([
            'cycleId',
            'format',
            'rateeId',
          ]);
          expect(body.rateeId).toBeNull();
          request.flush({
            data: aJob({ ratee: null, format: 'CSV' }),
            meta: META,
          });
        },
      );
    });

    it('hands a refusal to the caller as a failure with its code', async () => {
      const { failure } = await outcomeOf(
        jobs.request({ cycleId: CYCLE.id, rateeId: null, format: 'CSV' }),
        () =>
          sent.expectOne('/api/v1/exports').flush(
            {
              data: null,
              error: {
                code: 'EXPORT_RESULTS_NOT_READY',
                message: 'A sentence from the server.',
              },
              meta: META,
            },
            { status: 409, statusText: 'Conflict' },
          ),
      );

      expect(failure).toBeInstanceOf(ApiFailure);
      expect(failure).toMatchObject({
        status: 409,
        code: 'EXPORT_RESULTS_NOT_READY',
        requestId: 'req-9',
      });
    });
  });

  describe('reading one job', () => {
    it('gets the job by its identifier', async () => {
      const job = aJob({ status: 'PROCESSING' });

      const { value } = await outcomeOf(jobs.read(JOB_ID), () =>
        sent
          .expectOne({ method: 'GET', url: `/api/v1/exports/${JOB_ID}` })
          .flush({ data: job, meta: META }),
      );

      expect(value).toEqual(job);
    });
  });

  describe('downloading a file', () => {
    const answerWithFile = () => {
      const request = sent.expectOne(DOWNLOAD);
      request.flush(new Blob(['PK']), {
        headers: { 'Content-Disposition': `attachment; filename="${NAME}"` },
      });
      return request.request;
    };

    it('asks through the access layer with a POST that has no body and carries the request header', async () => {
      let asked: ReturnType<typeof answerWithFile> | undefined;

      const { failure } = await outcomeOf(jobs.download(JOB_ID), () => {
        asked = answerWithFile();
      });

      expect(failure).toBeUndefined();
      expect(asked?.method).toBe('POST');
      expect(asked?.body).toBeNull();
      expect(asked?.responseType).toBe('blob');
      expect(asked?.headers.get('X-Orbit360-Request')).toBe('1');
      expect(asked?.headers.has('Content-Type')).toBe(false);
    });

    it('saves the file from the answer under the name the answer gives', async () => {
      await outcomeOf(jobs.download(JOB_ID), answerWithFile);

      expect(saved).toEqual([{ href: 'blob:orbit360/3f9c', name: NAME }]);
    });

    it('never sends the browser to an address of the file', async () => {
      const address = location.href;
      const opened = vi.spyOn(window, 'open');

      await outcomeOf(jobs.download(JOB_ID), answerWithFile);

      expect(location.href).toBe(address);
      expect(opened).not.toHaveBeenCalled();
      expect(saved.every(({ href }) => href.startsWith('blob:'))).toBe(true);
    });

    it('hands a refused download over by its code, saves nothing and asks once', async () => {
      const { failure } = await outcomeOf(jobs.download(JOB_ID), () =>
        sent.expectOne(DOWNLOAD).flush(
          new Blob([
            JSON.stringify({
              data: null,
              error: {
                code: 'EXPORT_EXPIRED',
                message: 'A sentence from the server.',
              },
              meta: META,
            }),
          ]),
          { status: 410, statusText: 'Gone' },
        ),
      );

      expect(failure).toBeInstanceOf(ApiFailure);
      expect(failure).toMatchObject({ status: 410, code: 'EXPORT_EXPIRED' });
      expect(saved).toEqual([]);
      sent.expectNone(DOWNLOAD);
    });
  });
});
