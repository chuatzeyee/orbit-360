import { Injectable, inject } from '@angular/core';
import {
  DATA_PROTECTION_ROUTES,
  type AcceptAgreementRequest,
  type CloseDataRequest,
  type CycleDetail,
  type CycleNotice,
  type CyclePurpose,
  type DataProtection,
  type DataRequest,
  type DataRequestForAdmin,
  type MakeDataRequest,
  type MyData,
  type NoticeSeen,
  type PendingNotices,
  type SaveDataProtectionRequest,
} from '@orbit360/contract';
import type { Observable } from 'rxjs';
import { ApiClientService } from '../../core/api/api-client.service';

/**
 * Personal data: the officer and the retention period, a person's own data,
 * requests for access or a correction, and the purpose and notice of a
 * cycle. One method a route, typed by the contract; no state and no rule.
 */
@Injectable({ providedIn: 'root' })
export class DataProtectionApi {
  private readonly api = inject(ApiClientService);

  read(): Observable<DataProtection> {
    return this.api.get(DATA_PROTECTION_ROUTES.read);
  }

  save(request: SaveDataProtectionRequest): Observable<DataProtection> {
    return this.api.put(DATA_PROTECTION_ROUTES.update, request);
  }

  acceptAgreement(request: AcceptAgreementRequest): Observable<DataProtection> {
    return this.api.post(DATA_PROTECTION_ROUTES.agreement, request);
  }

  myData(): Observable<MyData> {
    return this.api.get(DATA_PROTECTION_ROUTES.myData);
  }

  myRequests(): Observable<{ readonly items: readonly DataRequest[] }> {
    return this.api.get(DATA_PROTECTION_ROUTES.myRequests);
  }

  ask(request: MakeDataRequest): Observable<DataRequest> {
    return this.api.post(DATA_PROTECTION_ROUTES.requests, request);
  }

  requests(): Observable<{
    readonly items: readonly DataRequestForAdmin[];
    readonly total: number;
  }> {
    return this.api.get(DATA_PROTECTION_ROUTES.requests);
  }

  close(id: string, request: CloseDataRequest): Observable<DataRequestForAdmin> {
    return this.api.post(DATA_PROTECTION_ROUTES.close(id), request);
  }

  setPurpose(cycleId: string, purpose: CyclePurpose): Observable<CycleDetail> {
    return this.api.put(`/cycles/${cycleId}/purpose`, { purpose });
  }

  pendingNotices(): Observable<PendingNotices> {
    return this.api.get(DATA_PROTECTION_ROUTES.notices);
  }

  notice(cycleId: string): Observable<CycleNotice> {
    return this.api.get(`/cycles/${cycleId}/notice`);
  }

  noticeSeen(cycleId: string): Observable<NoticeSeen> {
    return this.api.post(`/cycles/${cycleId}/notice/seen`, {});
  }
}
