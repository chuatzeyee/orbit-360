import {
  DestroyRef,
  Injectable,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  MAX_PAGE_SIZE,
  type CycleId,
  type CycleListRequest,
  type CycleResultsDetail,
  type CycleSummary,
  type Page,
  type RateeReportListRequest,
  type RateeReportSummary,
} from '@orbit360/contract';
import type { Subscription } from 'rxjs';
import { SessionService, roleAtLeast } from '../../../core/auth';
import {
  type Failure,
  LOADING,
  type Loaded,
  content,
  failed,
  failureOf,
} from '../../reports/data/loaded';
import { ReportsApi } from '../../reports/data/reports.api';
import { CyclesApi } from '../cycles/cycles.api';
import { DEFAULT_QUERY, type ListQuery } from './list-query';

/** What the chooser asks for: archived cycles included, the latest end date first. */
const FIRST_HUNDRED = {
  includeArchived: true,
  sort: 'endDate',
  direction: 'desc',
  pageSize: MAX_PAGE_SIZE,
} as const satisfies CycleListRequest;

/** The states of the Reports page. */
export type ReportsView =
  | 'CHOOSING'
  | 'READING'
  | 'LOAD_FAILED'
  | 'NOT_CLOSED'
  | 'NOT_COMPUTED'
  | 'FIRST_COMPUTING'
  | 'FAILED'
  | 'LISTING';

/** Whether the state of the results is being read as it should be while they are computed. */
export type Checking = 'OK' | 'RETRYING' | 'STOPPED';

// How often the state is read while results are computed, and when the page gives up.
const EVERY_MS = 2_000;
const LATER_EVERY_MS = 5_000;
const LATER_AFTER_MS = 30_000;
const FAILURES_BEFORE_STOPPING = 5;

/** Which state of the page one answer of the route gives. Complete results mean a list, whatever is being computed. */
export function viewOf(detail: CycleResultsDetail): ReportsView {
  if (detail.resultsComputedAt) {
    return 'LISTING';
  }
  switch (detail.resultsStatus) {
    case null:
      return 'NOT_CLOSED';
    case 'COMPUTING':
      return 'FIRST_COMPUTING';
    case 'FAILED':
      return 'FAILED';
    default:
      return 'NOT_COMPUTED';
  }
}

/** The list's request: nothing is sent that only repeats the list's own default. */
function requestOf(query: ListQuery): RateeReportListRequest {
  const ordered =
    query.sort !== DEFAULT_QUERY.sort ||
    query.direction !== DEFAULT_QUERY.direction;
  return {
    page: query.page,
    ...(query.search ? { search: query.search } : {}),
    ...(ordered ? { sort: query.sort, direction: query.direction } : {}),
  };
}

function howItEnded(detail: CycleResultsDetail): string {
  if (detail.resultsStatus === 'FAILED') {
    return 'The results could not be computed.';
  }
  return detail.resultsFailureReason
    ? 'Computing again failed. The earlier results are shown.'
    : 'Results computed';
}

/**
 * What the Reports page holds. It reads the state of a cycle's results first and
 * decides from that one answer what else to ask for, so it never asks for the list of
 * a cycle that cannot have one. While results are computed it reads the
 * state again until they are not, and then says how it ended.
 */
@Injectable()
export class ReportsStore {
  private readonly api = inject(ReportsApi);
  private readonly cycleArea = inject(CyclesApi);
  private readonly session = inject(SessionService);

  private cycleId: CycleId | null = null;
  private query = DEFAULT_QUERY;
  private reading: Subscription | null = null;
  private listing: Subscription | null = null;
  private checkingAt: ReturnType<typeof setTimeout> | null = null;
  private watchedSince = 0;
  private failuresInARow = 0;

  private readonly results = signal<Loaded<CycleResultsDetail> | null>(null);
  private readonly rows = signal<Loaded<Page<RateeReportSummary>> | null>(null);
  private readonly chosenFrom =
    signal<Loaded<readonly CycleSummary[]>>(LOADING);
  private readonly busy = signal(false);
  private readonly refused = signal<Failure | null>(null);
  private readonly check = signal<Checking>('OK');
  private readonly announced = signal('');

  /** One page of the cycle's reports; null while the cycle has no list to ask for. */
  readonly list = this.rows.asReadonly();
  /** The cycles the chooser offers. */
  readonly cycles = this.chosenFrom.asReadonly();
  /** The request to compute again is out. */
  readonly starting = this.busy.asReadonly();
  /** A refusal to compute again, for the page to word by its code. */
  readonly refusal = this.refused.asReadonly();
  readonly checking = this.check.asReadonly();
  /** What is said politely: that a computation has started, and how it ended. */
  readonly said = this.announced.asReadonly();

  /** The state of the cycle's results as last read, or null. */
  readonly detail = computed(() => {
    const results = this.results();
    return results?.kind === 'CONTENT' ? results.value : null;
  });

  /** The failure to read the state of the results, or null. */
  readonly failure = computed(() => {
    const results = this.results();
    return results?.kind === 'FAILED' ? results : null;
  });

  readonly view = computed<ReportsView>(() => {
    const results = this.results();
    if (!results) {
      return 'CHOOSING';
    }
    if (results.kind === 'CONTENT') {
      return viewOf(results.value);
    }
    return results.kind === 'FAILED' ? 'LOAD_FAILED' : 'READING';
  });

  /** Results are being computed, for the first time or again. */
  readonly computing = computed(
    () => this.detail()?.resultsStatus === 'COMPUTING',
  );

  /** The export has its place for an administrator, and only while the results are computed. */
  readonly exportOffered = computed(() => {
    const role = this.session.person()?.role;
    return (
      !!role &&
      roleAtLeast(role, 'HR_ADMIN') &&
      this.detail()?.resultsStatus === 'COMPUTED' &&
      this.view() === 'LISTING'
    );
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.leave());
  }

  /** Shows what the address names. Another cycle is read afresh; another page of the same cycle reads the list alone. */
  open(cycleId: CycleId | null, query: ListQuery): void {
    const sameCycle = cycleId === this.cycleId;
    const sameList =
      sameCycle &&
      Object.entries(query).every(
        ([name, value]) => this.query[name as keyof ListQuery] === value,
      );
    this.cycleId = cycleId;
    this.query = query;
    if (!cycleId) {
      this.leave();
      this.results.set(null);
      this.rows.set(null);
    } else if (!sameCycle) {
      this.read();
    } else if (!sameList && this.view() === 'LISTING') {
      this.readList();
    }
  }

  /** After a failure: reads again what failed, the state or the list. */
  retry(): void {
    if (this.view() === 'LISTING') {
      this.readList();
    } else {
      this.read();
    }
  }

  /** Starts a computation. A second call while the first is out is ignored. */
  computeAgain(): void {
    const cycleId = this.cycleId;
    if (!cycleId || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.refused.set(null);
    this.api.computeAgain(cycleId).subscribe({
      next: (detail) => {
        this.busy.set(false);
        if (detail.resultsStatus === 'COMPUTING') {
          this.announced.set('The results are being computed.');
          this.took(detail);
        } else {
          // The computation had already ended when the answer was written.
          this.checked(detail);
        }
      },
      error: (thrown: unknown) => {
        this.busy.set(false);
        const failure = failureOf(thrown);
        if (failure.code === 'RESULTS_COMPUTATION_IN_PROGRESS') {
          this.announced.set('The results are already being computed.');
          this.watchedSince = Date.now();
          this.checkNow();
        } else {
          this.refused.set(failure);
        }
      },
    });
  }

  /** After the page stopped asking whether a computation has finished: asks once more, now. */
  checkAgain(): void {
    this.failuresInARow = 0;
    this.check.set('OK');
    this.checkNow();
  }

  /** Reads the first hundred cycles for the chooser. */
  loadCycles(): void {
    this.chosenFrom.set(LOADING);
    this.cycleArea.list(FIRST_HUNDRED).subscribe({
      next: (page) => this.chosenFrom.set(content(page.items)),
      error: (thrown: unknown) => this.chosenFrom.set(failed(thrown)),
    });
  }

  private read(): void {
    const cycleId = this.cycleId;
    if (!cycleId) {
      return;
    }
    this.leave();
    this.results.set(LOADING);
    this.rows.set(null);
    this.refused.set(null);
    this.reading = this.api.resultsState(cycleId).subscribe({
      next: (detail) => this.took(detail),
      error: (thrown: unknown) => this.results.set(failed(thrown)),
    });
  }

  /** One answer about the state: the page follows it, reads the list where there is one, and watches a computation. */
  private took(detail: CycleResultsDetail): void {
    const wasListed = this.rows() !== null;
    this.results.set(content(detail));
    if (viewOf(detail) === 'LISTING' && !wasListed) {
      this.readList();
    }
    if (detail.resultsStatus === 'COMPUTING') {
      this.watchedSince = Date.now();
      this.watch(EVERY_MS);
    }
  }

  private readList(): void {
    const cycleId = this.cycleId;
    if (!cycleId) {
      return;
    }
    this.listing?.unsubscribe();
    this.rows.set(LOADING);
    this.listing = this.api.ratees(cycleId, requestOf(this.query)).subscribe({
      next: (page) =>
        this.rows.set(page.total === 0 ? { kind: 'EMPTY' } : content(page)),
      error: (thrown: unknown) => this.rows.set(failed(thrown)),
    });
  }

  /** Reads the state again after a wait, and goes on for as long as results are being computed. */
  private watch(waitMs: number): void {
    this.stopWatching();
    this.checkingAt = setTimeout(() => this.checkNow(), waitMs);
  }

  private checkNow(): void {
    const cycleId = this.cycleId;
    if (!cycleId) {
      return;
    }
    this.stopWatching();
    this.reading = this.api.resultsState(cycleId).subscribe({
      next: (detail) => this.checked(detail),
      error: () => this.checkFailed(),
    });
  }

  private checked(detail: CycleResultsDetail): void {
    this.failuresInARow = 0;
    this.check.set('OK');
    if (detail.resultsStatus === 'COMPUTING') {
      const wasComputing = this.computing();
      this.results.set(content(detail));
      this.watchedSince = wasComputing ? this.watchedSince : Date.now();
      this.watch(
        Date.now() - this.watchedSince < LATER_AFTER_MS
          ? EVERY_MS
          : LATER_EVERY_MS,
      );
      return;
    }
    this.results.set(content(detail));
    this.announced.set(howItEnded(detail));
    if (viewOf(detail) === 'LISTING') {
      this.readList();
    }
  }

  /** A check that failed does not replace the page: it is tried again, five times at most. */
  private checkFailed(): void {
    this.failuresInARow += 1;
    if (this.failuresInARow >= FAILURES_BEFORE_STOPPING) {
      this.check.set('STOPPED');
      return;
    }
    this.check.set('RETRYING');
    this.watch(
      Date.now() - this.watchedSince < LATER_AFTER_MS
        ? EVERY_MS
        : LATER_EVERY_MS,
    );
  }

  private stopWatching(): void {
    if (this.checkingAt !== null) {
      clearTimeout(this.checkingAt);
      this.checkingAt = null;
    }
    this.reading?.unsubscribe();
    this.reading = null;
  }

  /** Lets go of every request and timer of the cycle the page is leaving. */
  private leave(): void {
    this.stopWatching();
    this.listing?.unsubscribe();
    this.listing = null;
    this.failuresInARow = 0;
    this.check.set('OK');
  }
}
