import { HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
  CycleId,
  CycleResultsDetail,
  MyReportSummary,
  Page,
  RateeReportDetail,
  RateeReportListRequest,
  RateeReportSummary,
  TeamCycleReportsSummary,
  UnpagedList,
  UserId,
} from '@orbit360/contract';
import type { Observable } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';

/**
 * The reporting area's operations, one call for each route of
 * the report route notes, with the contract's types in and out. A
 * refusal is handed on as the access layer gave it. The route (availability) is not
 * built on the server; the reader derives it from the routes.
 */
@Injectable({ providedIn: 'root' })
export class ReportsApi {
  private readonly api = inject(ApiClientService);

  /** The state of a cycle's results. It answers for a cycle in any state. */
  resultsState(cycleId: CycleId): Observable<CycleResultsDetail> {
    return this.api.get<CycleResultsDetail>(`/reports/cycles/${cycleId}`);
  }

  /** Starts a computation and answers at once; it has no body and is never repeated. */
  computeAgain(cycleId: CycleId): Observable<CycleResultsDetail> {
    return this.api.post<CycleResultsDetail>(
      `/reports/cycles/${cycleId}/recompute`,
      undefined,
    );
  }

  /** One page of a cycle's reports. A parameter with no value is left out. */
  ratees(
    cycleId: CycleId,
    { page, pageSize, sort, direction, search }: RateeReportListRequest,
  ): Observable<Page<RateeReportSummary>> {
    const query = Object.entries({
      page,
      pageSize,
      sort,
      direction,
      search: search?.trim(),
    }).reduce(
      (params, [name, value]) =>
        value === undefined || value === '' ? params : params.set(name, value),
      new HttpParams(),
    );
    return this.api.get<Page<RateeReportSummary>>(
      `/reports/cycles/${cycleId}/ratees`,
      query,
    );
  }

  /** One person's report, the same for every reader permitted to read it. */
  report(cycleId: CycleId, rateeId: UserId): Observable<RateeReportDetail> {
    return this.api.get<RateeReportDetail>(
      `/reports/cycles/${cycleId}/ratees/${rateeId}`,
    );
  }

  /** The released reports about the caller, the most recently closed first. */
  mine(): Observable<UnpagedList<MyReportSummary>> {
    return this.api.get<UnpagedList<MyReportSummary>>('/reports/mine');
  }

  /** The released reports of the people whose recorded manager the caller is, by cycle. */
  team(): Observable<UnpagedList<TeamCycleReportsSummary>> {
    return this.api.get<UnpagedList<TeamCycleReportsSummary>>('/reports/team');
  }
}
