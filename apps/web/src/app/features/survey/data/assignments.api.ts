import { Injectable, inject } from '@angular/core';
import type {
  AssignmentDetail,
  AssignmentId,
  LandingPage,
  SaveAnswersRequest,
  SaveAnswersResult,
  SubmitAssignmentRequest,
  SubmitAssignmentResult,
} from '@orbit360/contract';
import type { Observable } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';

/**
 * The rater's four calls: the routes of the response area. This is
 * the only file of the feature that names an address. A refusal is handed over as an
 * `ApiFailure` and no answer at all as a `NoAnswer`, as the access layer has them.
 */
@Injectable({ providedIn: 'root' })
export class AssignmentsApi {
  private readonly api = inject(ApiClientService);

  /** Everything asked of the signed-in person. */
  landing(): Observable<LandingPage> {
    return this.api.get('/assignments/mine');
  }

  /** One assignment with its survey version, stored answers and save counter. */
  open(assignmentId: AssignmentId): Observable<AssignmentDetail> {
    return this.api.get(`/assignments/${assignmentId}`);
  }

  /** The answers changed since the last confirmed save, and no others. */
  save(
    assignmentId: AssignmentId,
    request: SaveAnswersRequest,
  ): Observable<SaveAnswersResult> {
    return this.api.patch(`/assignments/${assignmentId}/answers`, request);
  }

  /** The one final submission of what is stored. */
  submit(
    assignmentId: AssignmentId,
    request: SubmitAssignmentRequest,
  ): Observable<SubmitAssignmentResult> {
    return this.api.post(`/assignments/${assignmentId}/submit`, request);
  }
}
