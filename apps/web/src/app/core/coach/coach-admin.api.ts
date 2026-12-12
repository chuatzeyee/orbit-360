import { Injectable, inject } from '@angular/core';
import {
  COACH_ROUTES,
  type CoachMeter,
  type CoachSettings,
  type CycleDetail,
  type SaveCoachSettingsRequest,
} from '@orbit360/contract';
import type { Observable } from 'rxjs';
import { ApiClientService } from '../api/api-client.service';

/**
 * A super administrator's side of the AI coach: the organisation's switch
 * and support contact, yesterday's use as a band, and the switch of a draft
 * cycle. One method a route; no state and no rule.
 */
@Injectable({ providedIn: 'root' })
export class CoachAdminApi {
  private readonly api = inject(ApiClientService);

  settings(): Observable<CoachSettings> {
    return this.api.get(COACH_ROUTES.settings);
  }

  save(request: SaveCoachSettingsRequest): Observable<CoachSettings> {
    return this.api.put(COACH_ROUTES.settings, request);
  }

  meter(): Observable<CoachMeter> {
    return this.api.get(COACH_ROUTES.meter);
  }

  /** The coach for a draft cycle. Fixed once the cycle starts. */
  setCycleCoach(cycleId: string, on: boolean): Observable<CycleDetail> {
    return this.api.put(COACH_ROUTES.cycle(cycleId), { on });
  }
}
