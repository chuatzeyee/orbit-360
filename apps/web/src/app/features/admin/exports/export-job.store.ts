import {
  DestroyRef,
  Injectable,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type {
  CycleId,
  ErrorCode,
  ExportFormat,
  ExportJobDetail,
  UserId,
} from '@orbit360/contract';
import type { Subscription } from 'rxjs';
import { ApiFailure } from '../../../core/api/api-failure';
import { SessionService } from '../../../core/auth';
import { ExportJobsService } from './export-jobs.service';
import { refusalWords, type Words } from './export-words';

/**
 * The time between two readings of a job in progress. With the reading's own time it
 * keeps the status on screen under five seconds old.
 */
const READ_EVERY_MS = 3_000;

/** Where one request for an export has got to. */
export type ExportPhase =
  | 'CHOOSING'
  | 'REQUESTING'
  | 'FOLLOWING'
  | 'ENDED'
  | 'DOWNLOADING';

/** A refused download that means the job is no longer what the screen shows. */
const JOB_HAS_MOVED_ON: readonly ErrorCode[] = [
  'EXPORT_EXPIRED',
  'EXPORT_NOT_READY',
];

function inProgress(job: ExportJobDetail | null): job is ExportJobDetail {
  return job?.status === 'QUEUED' || job?.status === 'PROCESSING';
}

/**
 * One request for an export and the job it made. Provided by the export control, so
 * that each control follows its own job and the job outlives its dialog being closed.
 *
 * A job in progress is read again and again, one reading at a time, until it reaches
 * an end; the server brings every job to one, so there is no time limit here. A
 * reading that fails leaves the last job on screen, said to be not current. Nothing
 * that changes data is ever sent a second time of the store's own accord.
 */
@Injectable()
export class ExportJobStore {
  private readonly jobs = inject(ExportJobsService);
  private readonly session = inject(SessionService);

  private readonly held = signal<ExportJobDetail | null>(null);
  private readonly asking = signal(false);
  private readonly fetching = signal(false);
  private readonly refused = signal<Words | null>(null);
  private readonly lastRead = signal<Date | null>(null);
  private readonly notCurrent = signal(false);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private reading: Subscription | null = null;

  /** The kind of file wanted. It is kept when a request is refused. */
  readonly format = signal<ExportFormat>('XLSX');
  /** The job as it was last read; null until a request has been accepted. */
  readonly job = this.held.asReadonly();
  /** Why the last request or download was refused, in words; null once it is tried again. */
  readonly refusal = this.refused.asReadonly();
  /** When the job on screen was last read. */
  readonly readAt = this.lastRead.asReadonly();
  /** The last reading failed: the job on screen is as it was at `readAt`. */
  readonly stale = this.notCurrent.asReadonly();

  readonly phase = computed<ExportPhase>(() => {
    if (this.asking()) return 'REQUESTING';
    if (this.fetching()) return 'DOWNLOADING';
    const job = this.held();
    if (!job) return 'CHOOSING';
    return inProgress(job) ? 'FOLLOWING' : 'ENDED';
  });

  constructor() {
    // Nothing is read while the session has ended; the job is read at once when the
    // same person has signed in again.
    this.session.restored.pipe(takeUntilDestroyed()).subscribe(() => {
      if (inProgress(this.held())) this.read();
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      this.reading?.unsubscribe();
    });
  }

  /** Asks for an export of one reviewee's report, or of every reviewee's where none is named. */
  request(cycleId: CycleId, rateeId: UserId | null): void {
    if (this.asking() || this.held()) return;
    this.asking.set(true);
    this.refused.set(null);
    this.jobs.request({ cycleId, rateeId, format: this.format() }).subscribe({
      next: (job) => {
        this.asking.set(false);
        this.readNow(job);
      },
      error: (failure: unknown) => {
        this.asking.set(false);
        this.refused.set(refusalWords('REQUEST', failure));
      },
    });
  }

  /** Fetches the job's file. One press is one request, and one audit entry. */
  download(): void {
    const job = this.held();
    if (!job || this.fetching()) return;
    this.fetching.set(true);
    this.refused.set(null);
    this.jobs.download(job.id).subscribe({
      complete: () => this.fetching.set(false),
      error: (failure: unknown) => {
        this.fetching.set(false);
        this.refused.set(refusalWords('DOWNLOAD', failure));
        if (
          failure instanceof ApiFailure &&
          JOB_HAS_MOVED_ON.includes(failure.code)
        ) {
          this.read();
        }
      },
    });
  }

  private readNow(job: ExportJobDetail): void {
    this.held.set(job);
    this.lastRead.set(new Date());
    this.notCurrent.set(false);
    this.readLater();
  }

  private readLater(): void {
    clearTimeout(this.timer);
    if (inProgress(this.held())) {
      this.timer = setTimeout(() => this.read(), READ_EVERY_MS);
    }
  }

  private read(): void {
    const job = this.held();
    if (!job || this.reading || this.session.ended()) return;
    this.reading = this.jobs.read(job.id).subscribe({
      next: (now) => {
        this.reading = null;
        this.readNow(now);
      },
      error: () => {
        this.reading = null;
        this.notCurrent.set(true);
        this.readLater();
      },
    });
  }
}
