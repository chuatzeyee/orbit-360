import { Injectable, inject } from '@angular/core';
import {
  COACH_ROUTES,
  type CoachStatus,
  type CoachTurn,
  type CoachTurnRequest,
} from '@orbit360/contract';
import type { Observable } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';

/**
 * A reader's side of the AI coach: whether it is offered for their own
 * report of a cycle, one turn of the conversation, and yes or no at the end.
 * No call names a reviewee: the report is the caller's own.
 */
@Injectable({ providedIn: 'root' })
export class CoachApi {
  private readonly api = inject(ApiClientService);

  status(cycleId: string): Observable<CoachStatus> {
    return this.api.get(COACH_ROUTES.status(cycleId));
  }

  turn(cycleId: string, request: CoachTurnRequest): Observable<CoachTurn> {
    return this.api.post(COACH_ROUTES.turn(cycleId), request);
  }

  useful(cycleId: string, useful: boolean): Observable<null> {
    return this.api.post(COACH_ROUTES.useful(cycleId), { useful });
  }
}
