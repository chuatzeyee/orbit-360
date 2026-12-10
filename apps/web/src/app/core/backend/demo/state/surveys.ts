import type {
  IsoDateTime,
  SurveyDefinition,
  SurveyId,
  SurveyStatus,
  SurveyVersionId,
  UserId,
} from '@orbit360/contract';

// Owned by the track for questionnaires and pictures.

/** A questionnaire across its draft and its versions. */
export interface SurveyRow {
  readonly id: SurveyId;
  readonly status: SurveyStatus;
  /** What the draft holds now; `null` where there is no draft to edit. */
  readonly draft: SurveyDefinition | null;
  /** Goes up by one with every save of the draft: the edit counter a save must name. */
  readonly editCounter: number;
  readonly createdAt: IsoDateTime;
  readonly createdById: UserId;
  readonly updatedAt: IsoDateTime;
  readonly updatedById: UserId;
}

/** One published, frozen version. A cycle is bound to exactly one. */
export interface SurveyVersionRow {
  readonly id: SurveyVersionId;
  readonly surveyId: SurveyId;
  readonly versionNumber: number;
  readonly definition: SurveyDefinition;
  readonly checksum: string;
  readonly publishedAt: IsoDateTime;
  readonly publishedById: UserId;
  /** Set once the version is no longer offered to new cycles. */
  readonly withdrawnAt: IsoDateTime | null;
  /** Who withdrew it; absent where nobody has. */
  readonly withdrawnById?: UserId | null;
}

/**
 * A picture of a questionnaire as the snapshot would hold it. The
 * demonstration keeps pictures, rows and bytes alike, in the page's memory
 * and never in the snapshot, which a few pictures would fill: this list
 * stays empty, and a picture is gone when the page is loaded again.
 */
export interface SurveyImageRow {
  readonly id: string;
  readonly surveyId: SurveyId;
  readonly [field: string]: unknown;
}
