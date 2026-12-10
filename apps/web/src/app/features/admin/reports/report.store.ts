import {
  DestroyRef,
  Injectable,
  computed,
  inject,
  signal,
} from '@angular/core';
import type {
  CycleId,
  CycleResultsDetail,
  RateeReportDetail,
  UserId,
} from '@orbit360/contract';
import { type Subscription, catchError, forkJoin, of } from 'rxjs';
import { SessionService, roleAtLeast } from '../../../core/auth';
import {
  LOADING,
  type Loaded,
  content,
  failed,
} from '../../reports/data/loaded';
import { ReportsApi } from '../../reports/data/reports.api';

/**
 * What the administrator's report page holds: one report, which is loading, there or
 * failed and never two of those at once, and the state of the cycle's
 * results, from which the page decides whether to offer the export. Nothing is kept
 * once the page is left: a report is confidential and is fetched each time.
 */
@Injectable()
export class ReportStore {
  private readonly api = inject(ReportsApi);
  private readonly session = inject(SessionService);

  private readonly loaded = signal<Loaded<RateeReportDetail>>(LOADING);
  private readonly results = signal<CycleResultsDetail | null>(null);
  private reading: Subscription | null = null;

  readonly report = this.loaded.asReadonly();

  /** Results are being computed again: the report on the page is from the earlier computation. */
  readonly computingAgain = computed(
    () =>
      this.loaded().kind === 'CONTENT' &&
      this.results()?.resultsStatus === 'COMPUTING',
  );

  /**
   * Whether the export has its place: for an administrator, and only while the results
   * are computed, so that the control never leads to a refusal. A report
   * carries no flag for it, because a report is the same for every reader.
   */
  readonly exportOffered = computed(() => {
    const role = this.session.person()?.role;
    return (
      this.loaded().kind === 'CONTENT' &&
      !!role &&
      roleAtLeast(role, 'HR_ADMIN') &&
      this.results()?.resultsStatus === 'COMPUTED'
    );
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.reading?.unsubscribe());
  }

  /** Reads one report and the state of its cycle's results. A newer request replaces an older one. */
  load(cycleId: CycleId, rateeId: UserId): void {
    this.reading?.unsubscribe();
    this.loaded.set(LOADING);
    this.results.set(null);
    this.reading = forkJoin({
      report: this.api.report(cycleId, rateeId),
      // Without the state the report is still shown; only the export is not offered.
      results: this.api.resultsState(cycleId).pipe(catchError(() => of(null))),
    }).subscribe({
      next: ({ report, results }) => {
        this.results.set(results);
        this.loaded.set(content(report));
      },
      error: (thrown: unknown) => this.loaded.set(failed(thrown)),
    });
  }
}
