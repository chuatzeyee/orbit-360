import { Injectable, inject } from '@angular/core';
import type {
  CreateExportJobRequest,
  ExportJobDetail,
  ExportJobId,
} from '@orbit360/contract';
import type { Observable } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';

/**
 * The export operations, each as the contract has it and each made through the access layer.
 * It declares no shape and maps nothing: what the API sends is what a caller gets.
 */
@Injectable({ providedIn: 'root' })
export class ExportJobsService {
  private readonly api = inject(ApiClientService);

  /** Asks for an export. `rateeId` is always sent: a person, or null for every reviewee. */
  request(body: CreateExportJobRequest): Observable<ExportJobDetail> {
    return this.api.post<ExportJobDetail>('/exports', body);
  }

  read(id: ExportJobId): Observable<ExportJobDetail> {
    return this.api.get<ExportJobDetail>(`/exports/${id}`);
  }

  /**
   * Fetches a completed job's file and saves it from the answer. A `POST` with
   * no body, because the download is audited: one press is one request.
   */
  download(id: ExportJobId): Observable<void> {
    return this.api.download(`/exports/${id}/download`, undefined, 'POST');
  }
}
