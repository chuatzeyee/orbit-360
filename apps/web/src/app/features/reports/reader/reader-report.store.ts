import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import type { CycleId, RateeReportDetail, UserId } from '@orbit360/contract';
import type { Subscription } from 'rxjs';
import { LOADING, type Loaded, content, failed } from '../data/loaded';
import { ReportsApi } from '../data/reports.api';
import { ReportsToRead } from '../data/reports-to-read';

/**
 * One report as its ratee or their recorded manager reads it: loading, there or failed,
 * never two at once. Only the route is read; the state of the cycle's results
 * is an administrator's concern. A refusal as not released reads the availability again,
 * so that the navigation stops offering what has been withdrawn.
 */
@Injectable()
export class ReaderReportStore {
  private readonly api = inject(ReportsApi);
  private readonly reader = inject(ReportsToRead);
  private readonly loaded = signal<Loaded<RateeReportDetail>>(LOADING);
  private reading: Subscription | null = null;

  readonly report = this.loaded.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.reading?.unsubscribe());
  }

  load(cycleId: CycleId, rateeId: UserId): void {
    this.reading?.unsubscribe();
    this.loaded.set(LOADING);
    this.reading = this.api.report(cycleId, rateeId).subscribe({
      next: (report) => this.loaded.set(content(report)),
      error: (thrown: unknown) => {
        const state = failed(thrown);
        this.loaded.set(state);
        if (state.kind === 'FAILED' && state.code === 'REPORT_NOT_RELEASED') {
          this.reader.refresh();
        }
      },
    });
  }
}
