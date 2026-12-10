import { HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { AdminHome, CycleId } from '@orbit360/contract';
import type { Observable } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';

/**
 * The administrators' home: the route's identity document. One read,
 * taken by the server at one moment; nothing is counted or kept here.
 */
@Injectable({ providedIn: 'root' })
export class AdminHomeApi {
  private readonly api = inject(ApiClientService);

  /** With no cycle named, the server chooses the cycle in view by the rule. */
  home(cycleId?: CycleId): Observable<AdminHome> {
    return this.api.get(
      '/admin-home',
      cycleId ? new HttpParams().set('cycleId', cycleId) : undefined,
    );
  }
}
