import type {
  SaveReviewSessionAnswersRequest,
  SaveReviewSessionAnswersResult,
} from '@orbit360/contract';
import { type Observable, map } from 'rxjs';
import type { AssignmentsApi } from '../data/assignments.api';

/**
 * What the save engine sends through. A save is stated in its general form, the
 * changed answers of several assignments in one request, which is the contract's own
 * shape for the save of a review session. The form for one ratee states one
 * member; a review session states up to five.
 */
export interface SaveTransport {
  save(
    request: SaveReviewSessionAnswersRequest,
  ): Observable<SaveReviewSessionAnswersResult>;
}

/** The save of one assignment, in the engine's general form. */
export class AssignmentSaveTransport implements SaveTransport {
  constructor(private readonly api: AssignmentsApi) {}

  save(
    request: SaveReviewSessionAnswersRequest,
  ): Observable<SaveReviewSessionAnswersResult> {
    // The form for one ratee holds one member, so a save never states another.
    const [{ assignmentId, saveCounter, answers }] = request.members;
    return this.api.save(assignmentId, { saveCounter, answers }).pipe(
      map((result) => ({
        savedAt: result.savedAt,
        members: [
          {
            assignmentId,
            status: result.status,
            saveCounter: result.saveCounter,
          },
        ],
        refused: result.refused.map(({ questionId, reason }) => ({
          assignmentId,
          questionId,
          reason,
        })),
      })),
    );
  }
}
