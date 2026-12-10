import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type {
  CreateExportJobRequest,
  ExportJobDetail,
  ExportJobId,
  ExportJobStatus,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import { NoAnswer } from '../../../core/api/api-failure';
import { SessionService } from '../../../core/auth';
import { ExportJobStore } from './export-job.store';
import { ExportJobsService } from './export-jobs.service';
import {
  CYCLE,
  JOB_ID,
  RATEE,
  aJob,
  completed,
  refusedWith,
} from './export.testing';

/** A stand-in for the access layer's calls: each is answered by the test, when it chooses. */
function setUp() {
  const requests: {
    body: CreateExportJobRequest;
    answer: Subject<ExportJobDetail>;
  }[] = [];
  const readings: { id: ExportJobId; answer: Subject<ExportJobDetail> }[] = [];
  const downloads: { id: ExportJobId; answer: Subject<void> }[] = [];
  const jobs: Pick<ExportJobsService, 'request' | 'read' | 'download'> = {
    request: (body) => {
      const answer = new Subject<ExportJobDetail>();
      requests.push({ body, answer });
      return answer;
    },
    read: (id) => {
      const answer = new Subject<ExportJobDetail>();
      readings.push({ id, answer });
      return answer;
    },
    download: (id) => {
      const answer = new Subject<void>();
      downloads.push({ id, answer });
      return answer;
    },
  };
  const session = { ended: signal(false), restored: new Subject<void>() };
  TestBed.configureTestingModule({
    providers: [
      ExportJobStore,
      { provide: ExportJobsService, useValue: jobs },
      { provide: SessionService, useValue: session },
    ],
  });
  const store = TestBed.inject(ExportJobStore);
  const answered = <T>(answer: Subject<T>, value: T) => {
    answer.next(value);
    answer.complete();
  };
  return {
    store,
    session,
    requests,
    readings,
    downloads,
    answered,
    /** Asks for the report of one reviewee and has the request answered with a job. */
    following(job = aJob()) {
      store.request(CYCLE.id, RATEE.id);
      answered(requests[0].answer, job);
    },
    /** Answers the latest reading. */
    read(job: ExportJobDetail) {
      answered(readings[readings.length - 1].answer, job);
    },
  };
}

describe('ExportJobStore: one request and its job', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-26T06:30:00.000Z'));
  });

  afterEach(() => vi.useRealTimers());

  describe('asking for an export', () => {
    it('starts by choosing, with XLSX chosen', () => {
      const { store } = setUp();

      expect(store.phase()).toBe('CHOOSING');
      expect(store.format()).toBe('XLSX');
      expect(store.job()).toBeNull();
    });

    it('sends the cycle, the reviewee and the chosen format, then follows the job', () => {
      const { store, requests, answered } = setUp();
      store.format.set('CSV');

      store.request(CYCLE.id, RATEE.id);

      expect(store.phase()).toBe('REQUESTING');
      expect(requests.map(({ body }) => body)).toEqual([
        { cycleId: CYCLE.id, rateeId: RATEE.id, format: 'CSV' },
      ]);

      answered(requests[0].answer, aJob({ format: 'CSV' }));

      expect(store.phase()).toBe('FOLLOWING');
      expect(store.job()?.status).toBe('QUEUED');
    });

    it('sends PDF when that is the format set', () => {
      const { store, requests } = setUp();
      store.format.set('PDF');

      store.request(CYCLE.id, RATEE.id);

      expect(requests[0].body).toEqual({
        cycleId: CYCLE.id,
        rateeId: RATEE.id,
        format: 'PDF',
      });
    });

    it('sends a whole cycle as no reviewee', () => {
      const { store, requests } = setUp();

      store.request(CYCLE.id, null);

      expect(requests[0].body).toEqual({
        cycleId: CYCLE.id,
        rateeId: null,
        format: 'XLSX',
      });
    });

    it('sends nothing for a second press while the request is in flight', () => {
      const { store, requests } = setUp();

      store.request(CYCLE.id, RATEE.id);
      store.request(CYCLE.id, RATEE.id);

      expect(requests).toHaveLength(1);
    });

    it('asks for nothing more once it has a job: a new export is a new control', () => {
      const { store, requests, following } = setUp();
      following();

      store.request(CYCLE.id, RATEE.id);

      expect(requests).toHaveLength(1);
    });

    it('returns to choosing when refused, with the format kept and the words for the code', () => {
      const { store, requests } = setUp();
      store.format.set('CSV');
      store.request(CYCLE.id, RATEE.id);

      requests[0].answer.error(refusedWith('EXPORT_RESULTS_NOT_READY'));

      expect(store.phase()).toBe('CHOOSING');
      expect(store.format()).toBe('CSV');
      expect(store.job()).toBeNull();
      expect(store.refusal()).toEqual({
        happened: 'The results of this cycle are not ready.',
        next: 'Try again once they are computed.',
      });
    });

    it('never sends a refused request again of its own accord, and clears the refusal on the next try', async () => {
      const { store, requests } = setUp();
      store.request(CYCLE.id, RATEE.id);
      requests[0].answer.error(refusedWith('RATE_LIMITED'));

      await vi.advanceTimersByTimeAsync(60_000);
      expect(requests).toHaveLength(1);

      store.request(CYCLE.id, RATEE.id);
      expect(requests).toHaveLength(2);
      expect(store.refusal()).toBeNull();
    });
  });

  describe('following a job', () => {
    it('reads the job at 3 seconds and again at 6, one reading at a time', async () => {
      const { readings, following, read } = setUp();
      following();

      await vi.advanceTimersByTimeAsync(2_999);
      expect(readings).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(1);
      expect(readings.map(({ id }) => id)).toEqual([JOB_ID]);

      read(aJob({ status: 'PROCESSING' }));
      await vi.advanceTimersByTimeAsync(3_000);
      expect(readings).toHaveLength(2);
    });

    it('does not read again while a reading is unanswered', async () => {
      const { readings, following } = setUp();
      following();

      await vi.advanceTimersByTimeAsync(30_000);

      expect(readings).toHaveLength(1);
    });

    it.each<ExportJobStatus>(['COMPLETED', 'FAILED', 'EXPIRED'])(
      'stops reading once the job is %s',
      async (status) => {
        const { store, readings, following, read } = setUp();
        following();
        await vi.advanceTimersByTimeAsync(3_000);

        read(aJob({ status }));
        await vi.advanceTimersByTimeAsync(60_000);

        expect(readings).toHaveLength(1);
        expect(store.phase()).toBe('ENDED');
        expect(store.job()?.status).toBe(status);
      },
    );

    it('reads nothing at all for a job that is already at an end when it is first answered', async () => {
      const { readings, following } = setUp();
      following(completed());

      await vi.advanceTimersByTimeAsync(60_000);

      expect(readings).toHaveLength(0);
    });

    it('never holds a status more than 5 seconds old while the job is in progress', async () => {
      const { store, readings, following, answered } = setUp();
      following();
      const sentAt: number[] = [];
      let answers = 0;

      // Half a minute, in which every reading takes a second and a half to be answered.
      for (let elapsed = 0; elapsed < 30_000; elapsed += 100) {
        await vi.advanceTimersByTimeAsync(100);
        if (sentAt.length < readings.length) sentAt.push(Date.now());
        if (
          answers < readings.length &&
          Date.now() - sentAt[answers] >= 1_500
        ) {
          answered(readings[answers].answer, aJob({ status: 'PROCESSING' }));
          answers += 1;
        }
        const age = Date.now() - (store.readAt()?.getTime() ?? 0);
        expect(age).toBeLessThanOrEqual(5_000);
      }

      expect(answers).toBeGreaterThan(5);
      expect(store.stale()).toBe(false);
    });

    it('stops the timer when the store is destroyed', async () => {
      const { readings, following } = setUp();
      following();

      TestBed.resetTestingModule();
      await vi.advanceTimersByTimeAsync(60_000);

      expect(readings).toHaveLength(0);
    });
  });

  describe('a reading that fails', () => {
    it.each([
      ['with no answer at all', () => new NoAnswer()],
      ['with a refusal', () => refusedWith('RATE_LIMITED')],
    ])(
      '%s: keeps the last job, says it is not current and when it was last read, and reads again',
      async (_how, failure) => {
        const { store, readings, following, read } = setUp();
        following();
        const lastRead = store.readAt();
        await vi.advanceTimersByTimeAsync(3_000);

        readings[0].answer.error(failure());

        expect(store.job()?.status).toBe('QUEUED');
        expect(store.stale()).toBe(true);
        expect(store.readAt()).toEqual(lastRead);
        expect(store.phase()).toBe('FOLLOWING');

        await vi.advanceTimersByTimeAsync(3_000);
        expect(readings).toHaveLength(2);

        read(aJob({ status: 'PROCESSING' }));
        expect(store.stale()).toBe(false);
        expect(store.readAt()).toEqual(new Date());
      },
    );
  });

  describe('when the sign-in session ends', () => {
    it('sends no reading while the session has ended, and reads at once when the person has signed in again', async () => {
      const { session, readings, following } = setUp();
      following();
      session.ended.set(true);

      await vi.advanceTimersByTimeAsync(60_000);
      expect(readings).toHaveLength(0);

      session.ended.set(false);
      session.restored.next();
      expect(readings).toHaveLength(1);
    });

    it('does not read twice when a reading was being held for the sign-in', async () => {
      const { session, readings, following } = setUp();
      following();
      await vi.advanceTimersByTimeAsync(3_000);
      session.ended.set(true);

      session.ended.set(false);
      session.restored.next();

      expect(readings).toHaveLength(1);
    });

    it('reads nothing on signing in again when no job is in progress', () => {
      const { session, readings, following } = setUp();
      following(completed());

      session.restored.next();

      expect(readings).toHaveLength(0);
    });
  });

  describe('downloading the file', () => {
    it('asks once for the job’s file, and is busy until it is saved', () => {
      const { store, downloads, following, answered } = setUp();
      following(completed());

      store.download();
      store.download();

      expect(downloads.map(({ id }) => id)).toEqual([JOB_ID]);
      expect(store.phase()).toBe('DOWNLOADING');

      answered(downloads[0].answer, undefined);

      expect(store.phase()).toBe('ENDED');
      expect(store.refusal()).toBeNull();
    });

    it.each([
      ['FORBIDDEN', 'You no longer have access to exports.'],
      ['INTERNAL_ERROR', 'The download failed.'],
    ] as const)(
      'a download refused with %s keeps its words and leaves everything else as it was',
      async (code, happened) => {
        const { store, downloads, readings, following } = setUp();
        const job = completed();
        following(job);
        store.download();

        downloads[0].answer.error(refusedWith(code));
        await vi.advanceTimersByTimeAsync(60_000);

        expect(store.refusal()?.happened).toBe(happened);
        expect(store.job()).toEqual(job);
        expect(store.phase()).toBe('ENDED');
        expect(downloads).toHaveLength(1);
        expect(readings).toHaveLength(0);
      },
    );

    it('a download refused as expired reads the job again, which then shows as Expired', () => {
      const { store, downloads, readings, following, read } = setUp();
      following(completed());
      store.download();

      downloads[0].answer.error(refusedWith('EXPORT_EXPIRED'));

      expect(store.refusal()?.happened).toBe(
        'This file is no longer available.',
      );
      expect(readings.map(({ id }) => id)).toEqual([JOB_ID]);

      read(completed({ status: 'EXPIRED' }));

      expect(store.job()?.status).toBe('EXPIRED');
      expect(downloads).toHaveLength(1);
    });

    it('a download refused as not ready reads the job again and follows it', async () => {
      const { store, downloads, readings, following, read } = setUp();
      following(completed());
      store.download();

      downloads[0].answer.error(refusedWith('EXPORT_NOT_READY'));
      read(aJob({ status: 'PROCESSING' }));

      expect(store.phase()).toBe('FOLLOWING');
      await vi.advanceTimersByTimeAsync(3_000);
      expect(readings).toHaveLength(2);
    });

    it('a download that had no answer says so and is not asked for again', async () => {
      const { store, downloads, following } = setUp();
      following(completed());
      store.download();

      downloads[0].answer.error(new NoAnswer());
      await vi.advanceTimersByTimeAsync(60_000);

      expect(store.refusal()?.happened).toBe('Orbit 360 could not be reached.');
      expect(downloads).toHaveLength(1);
    });

    it('clears an earlier refusal when the download is tried again', () => {
      const { store, downloads, following } = setUp();
      following(completed());
      store.download();
      downloads[0].answer.error(refusedWith('INTERNAL_ERROR'));

      store.download();

      expect(store.refusal()).toBeNull();
      expect(downloads).toHaveLength(2);
    });

    it('asks for nothing where there is no job', () => {
      const { store, downloads } = setUp();

      store.download();

      expect(downloads).toHaveLength(0);
    });
  });
});
