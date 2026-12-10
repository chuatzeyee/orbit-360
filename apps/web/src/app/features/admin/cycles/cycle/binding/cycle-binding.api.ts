import { Injectable, inject } from '@angular/core';
import type {
  ChangeCycleReportTemplateRequest,
  CycleId,
  CycleReportTemplateBinding,
} from '@orbit360/contract';
import type { Observable } from 'rxjs';
import { ApiClientService } from '../../../../../core/api/api-client.service';

/** A cycle's binding, read and changed. */
@Injectable({ providedIn: 'root' })
export class CycleBindingApi {
  private readonly api = inject(ApiClientService);

  read(cycleId: CycleId): Observable<CycleReportTemplateBinding> {
    return this.api.get(`/cycles/${cycleId}/report-template`);
  }

  change(
    cycleId: CycleId,
    request: ChangeCycleReportTemplateRequest,
  ): Observable<CycleReportTemplateBinding> {
    return this.api.put(`/cycles/${cycleId}/report-template`, request);
  }
}
