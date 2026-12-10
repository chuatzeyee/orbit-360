import { Injectable, inject } from '@angular/core';
import {
  MAX_PAGE_SIZE,
  type CycleId,
  type CycleSummary,
  type Page,
  type RateeReportSummary,
  type ReportPreview,
  type ReportPreviewRequest,
} from '@orbit360/contract';
import type { Observable } from 'rxjs';
import { ApiClientService } from '../../../../core/api/api-client.service';
import { ReportsApi } from '../../../reports/data/reports.api';
import { CyclesApi } from '../../cycles/cycles.api';

/**
 * What the preview pane calls: the route, and, to choose real data, the closed cycles and the list of a
 * cycle's reports. One method each, typed by the contract; nothing is kept here.
 */
@Injectable({ providedIn: 'root' })
export class PreviewApi {
  private readonly api = inject(ApiClientService);
  private readonly cycles = inject(CyclesApi);
  private readonly reports = inject(ReportsApi);

  /** The report as the definition would build it. */
  preview(request: ReportPreviewRequest): Observable<ReportPreview> {
    return this.api.post('/report-templates/preview', request);
  }

  /** The closed cycles, the latest end date first, the first hundred. */
  closedCycles(): Observable<Page<CycleSummary>> {
    return this.cycles.list({
      status: 'CLOSED',
      sort: 'endDate',
      direction: 'desc',
      pageSize: MAX_PAGE_SIZE,
    });
  }

  /** The people with a report in a cycle, the first hundred. */
  ratees(cycleId: CycleId): Observable<Page<RateeReportSummary>> {
    return this.reports.ratees(cycleId, { page: 1, pageSize: MAX_PAGE_SIZE });
  }
}
