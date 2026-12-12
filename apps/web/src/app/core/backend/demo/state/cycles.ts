import type {
  CyclePurpose,
  AssignmentId,
  AssignmentStatus,
  CycleId,
  CycleStatus,
  DateOnly,
  IsoDateTime,
  OptionCount,
  RaterGroupType,
  RatingCount,
  ReportTemplateVersionId,
  ResultGroupOutcome,
  ResultsStatus,
  ReviewSessionId,
  SurveyVersionId,
  UserId,
} from '@orbit360/contract';

// Owned by the track for answering and the cycle lifecycle.

/** One rater group a cycle uses, as the engine's settings check reads it. */
export interface RaterGroupRow {
  readonly groupType: RaterGroupType;
  readonly isAnonymous: boolean;
  readonly minResponses: number | null;
}

/** One run of a 360 exercise. Dates are calendar dates; moments are in UTC. */
export interface CycleRow {
  readonly id: CycleId;
  readonly name: string;
  readonly description: string | null;
  readonly status: CycleStatus;
  readonly startDate: DateOnly;
  readonly endDate: DateOnly;
  readonly surveyVersionId: SurveyVersionId;
  readonly reportTemplateVersionId: ReportTemplateVersionId;
  readonly raterGroups: readonly RaterGroupRow[];
  readonly resultsStatus: ResultsStatus | null;
  readonly resultsComputedAt: IsoDateTime | null;
  readonly resultsFailureReason: string | null;
  readonly resultsExcludedAnswerCount: number | null;
  readonly resultsReleased: boolean;
  readonly resultsReleaseChangedAt: IsoDateTime | null;
  readonly resultsReleaseChangedById: UserId | null;
  readonly createdAt: IsoDateTime;
  readonly createdById: UserId;
  readonly activatedAt: IsoDateTime | null;
  readonly activatedById: UserId | null;
  readonly closedAt: IsoDateTime | null;
  readonly closedById: UserId | null;
  readonly archivedAt: IsoDateTime | null;
  readonly archivedById: UserId | null;
  /** When the results were first released; absent or `null` while they never were. */
  readonly reportTemplateFrozenAt?: IsoDateTime | null;
  /** What the feedback is for; absent or `null` where nobody said. */
  readonly purpose?: CyclePurpose | null;
  /** Whether readers of the cycle's reports may use the AI coach; absent reads as not. Fixed once the cycle starts. */
  readonly coach?: boolean;
}

/** One person on a cycle's list of ratees. */
export interface CycleRateeRow {
  readonly cycleId: CycleId;
  readonly userId: UserId;
}

/** One rater's task of giving feedback on one ratee, in one rater group, in one cycle. */
export interface AssignmentRow {
  readonly id: AssignmentId;
  readonly cycleId: CycleId;
  readonly raterId: UserId;
  readonly rateeId: UserId;
  readonly raterGroupType: RaterGroupType;
  readonly status: AssignmentStatus;
  readonly submittedAt: IsoDateTime | null;
  /** Goes up by one with every save of answers: the counter a save must name. */
  readonly saveCounter: number;
  readonly reviewSessionId: ReviewSessionId | null;
  readonly sessionPosition: number | null;
  /** When the assignment was made; absent on a seeded one, which is as old as its cycle. */
  readonly createdAt?: IsoDateTime;
}

/** Two to five assignments of one rater, filled in together. */
export interface ReviewSessionRow {
  readonly id: ReviewSessionId;
  readonly cycleId: CycleId;
  readonly raterId: UserId;
  /** Whether an administrator arranged this rater's grouping, which generation then leaves alone. */
  readonly adjustedByHand: boolean;
}

/** One stored answer: exactly one of the three values is set. */
export interface ResponseRow {
  readonly assignmentId: AssignmentId;
  readonly questionId: string;
  readonly numericValue: number | null;
  readonly textValue: string | null;
  /** A JSON list of option identifiers, as the engine's answer rules read it. */
  readonly selectedOptionIds: string | null;
  readonly savedAt: IsoDateTime;
}

/** What the results hold of one rater group of one ratee, already under the minimum's rule. */
export interface ResultGroupRow {
  readonly cycleId: CycleId;
  readonly rateeId: UserId;
  readonly raterGroupType: RaterGroupType;
  readonly outcome: ResultGroupOutcome;
  readonly responseCount: number | null;
  readonly attributedRaterId: UserId | null;
}

/** What the results hold of one question and one rater group of one ratee. */
export interface ResultCellRow {
  readonly cycleId: CycleId;
  readonly rateeId: UserId;
  readonly questionId: string;
  readonly raterGroupType: RaterGroupType;
  readonly withheld: boolean;
  readonly answerCount: number | null;
  readonly mean: number | null;
  readonly median: number | null;
  readonly mode: number | null;
  readonly ratingCounts: readonly RatingCount[] | null;
  readonly optionCounts: readonly OptionCount[] | null;
  readonly comments: readonly string[] | null;
}
