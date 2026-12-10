import { Injectable, inject } from '@angular/core';
import type {
  AssignmentId,
  ReviewSessionDetail,
  ReviewSessionId,
  SaveReviewSessionAnswersRequest,
  SaveReviewSessionAnswersResult,
  SubmitReviewSessionMemberRequest,
  SubmitReviewSessionRequest,
  SubmitReviewSessionResult,
} from '@orbit360/contract';
import type { Observable } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';

/** The page of a review session, as router commands. `survey.routes.ts` declares the same address. */
export function reviewSessionAddress(
  reviewSessionId: ReviewSessionId,
): string[] {
  return ['/survey', 'review-sessions', reviewSessionId];
}

/**
 * The rater's four calls on a review session: its routes.
 * response document. The only file of the form that names an API address. A refusal
 * is handed over as an `ApiFailure` and no answer at all as a `NoAnswer`.
 */
@Injectable({ providedIn: 'root' })
export class ReviewSessionApi {
  private readonly api = inject(ApiClientService);

  /** The survey version once, and every member with its answers and save counter. */
  open(reviewSessionId: ReviewSessionId): Observable<ReviewSessionDetail> {
    return this.api.get(`/review-sessions/${reviewSessionId}`);
  }

  /** The answers changed since the last confirmed save, for all the reviewees together. */
  save(
    reviewSessionId: ReviewSessionId,
    request: SaveReviewSessionAnswersRequest,
  ): Observable<SaveReviewSessionAnswersResult> {
    return this.api.patch(
      `/review-sessions/${reviewSessionId}/answers`,
      request,
    );
  }

  /** The route: "Submit feedback", for every member not yet submitted, together or not at all. */
  submitAll(
    reviewSessionId: ReviewSessionId,
    request: SubmitReviewSessionRequest,
  ): Observable<SubmitReviewSessionResult> {
    return this.api.post(`/review-sessions/${reviewSessionId}/submit`, request);
  }

  /** The route: "Submit for one reviewee". */
  submitMember(
    reviewSessionId: ReviewSessionId,
    assignmentId: AssignmentId,
    request: SubmitReviewSessionMemberRequest,
  ): Observable<SubmitReviewSessionResult> {
    return this.api.post(
      `/review-sessions/${reviewSessionId}/members/${assignmentId}/submit`,
      request,
    );
  }
}
