import type {
  OptionCount,
  PersonRef,
  RaterGroupType,
  RatingCount,
  ResultGroupOutcome,
} from '@orbit360/contract';

/** One row of `result_groups`, read and checked. */
export interface StoredGroup {
  readonly raterGroupType: RaterGroupType;
  readonly outcome: ResultGroupOutcome;
  readonly responseCount: number | null;
  /** The rater a shown identified group is attributed to, by their present name. */
  readonly attributedRater: PersonRef | null;
}

/** One row of `aggregated_results`, read and checked. */
export interface StoredCell {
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

export interface StoredResults {
  readonly groups: readonly StoredGroup[];
  readonly cells: readonly StoredCell[];
}
