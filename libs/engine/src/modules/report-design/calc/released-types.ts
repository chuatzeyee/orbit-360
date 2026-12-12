import type {
  AnonymityAccountLineView,
  DecimalPlaces,
  DesignData,
  ExactFraction,
  GapSettings,
  GroupCommentCount,
  RateeReportDetail,
  RaterGroupType,
  RatingScale,
} from '@orbit360/contract';
import type { ReportWords } from '../../reporting/report/template/layout-labels';

/**
 * What the one reader (released.ts) gives: for every place a result could
 * stand, a released value or a marker. These are the only shapes a
 * calculation, a merge field or a block is worked out from. A marker has no
 * place for a figure, a count or a comment.
 */

/** A report as the design module reads it: everything of a delivered report but its own resolved design and its classic layout. */
export type ReportForDesign = Omit<RateeReportDetail, 'design' | 'layout'>;

/** What stands in the place of a result that is not shown. The minimum is the only number it carries. */
export type Marker =
  | { readonly outcome: 'WITHHELD'; readonly minimum: number | null }
  | { readonly outcome: 'NO_ANSWER' };

/** A released figure as an exact fraction, with the number of ratings in it. */
export interface FigureIn {
  readonly outcome: 'RELEASED';
  readonly exact: ExactFraction;
  readonly count: number;
}
export type ReleasedFigure = FigureIn | Marker;

/** A released count, out of the total it is a share of. */
export interface CountIn {
  readonly outcome: 'RELEASED';
  readonly count: number;
  readonly total: number;
}
export type ReleasedCount = CountIn | Marker;

export interface ReleasedMember {
  readonly raterGroupType: RaterGroupType;
  readonly figure: ReleasedFigure;
}

/** The figures of one set of rating questions: the overall, a section or a question. */
export interface ReleasedSet {
  readonly kind: 'OVERALL' | 'SECTION' | 'QUESTION';
  readonly key: string;
  readonly name: string;
  /** A question's text; `null` for the overall and a section. */
  readonly detail: string | null;
  /** The section a question is in; `null` for the overall, a section, and a question in none. */
  readonly section: string | null;
  /** The scale its figures are on; `null` for a section with no question on the main scale. */
  readonly scale: RatingScale | null;
  readonly questionCount: number;
  readonly others: ReleasedFigure;
  /** One for each rater group the cycle uses, in the fixed order. */
  readonly members: readonly ReleasedMember[];
}

export interface ReleasedOption {
  readonly label: string;
  readonly tallies: readonly {
    readonly raterGroupType: RaterGroupType;
    readonly count: ReleasedCount;
  }[];
}

/** A choice question: it has no figure, only counts of its options by group. */
export interface ReleasedChoice {
  readonly kind: 'CHOICE';
  readonly key: string;
  readonly name: string;
  readonly detail: string;
  readonly section: string | null;
  readonly options: readonly ReleasedOption[];
}

export type ReleasedGroupState =
  | {
      readonly outcome: 'SHOWN';
      readonly responseCount: number;
      /** The rater an identified group is attributed to; `null` for an anonymous group, always. */
      readonly by: string | null;
    }
  | { readonly outcome: 'WITHHELD'; readonly minimum: number }
  | { readonly outcome: 'NO_RESPONSE' };

export interface ReleasedGroup {
  readonly raterGroupType: RaterGroupType;
  readonly anonymous: boolean;
  readonly state: ReleasedGroupState;
}

export type ReleasedCommentCell =
  | { readonly outcome: 'RELEASED'; readonly comments: readonly string[] }
  | Marker;

/** A text question with its comments by group, never pooled. */
export interface ReleasedComments {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly section: string;
  readonly cells: readonly {
    readonly raterGroupType: RaterGroupType;
    readonly cell: ReleasedCommentCell;
  }[];
}

/** One value of the main scale in the spread of ratings. */
export interface ReleasedScaleValue {
  readonly value: number;
  readonly others: ReleasedCount;
  readonly members: readonly {
    readonly raterGroupType: RaterGroupType;
    readonly count: ReleasedCount;
  }[];
}

/** The report's own fixed sentences about its groups, and each shown group's released comments. */
export interface ReleasedPeople {
  /** The account of how anonymity works. */
  readonly account: readonly AnonymityAccountLineView[];
  /** The notice naming the anonymous groups not shown; `null` where every group is shown. It holds minimums and no count. */
  readonly notice: {
    readonly heading: string;
    readonly explanation: string;
    readonly needed: string | null;
  } | null;
  /** The released comments of each shown group whose every comment cell is released. */
  readonly commentCounts: readonly GroupCommentCount[];
  /** The sentence that a choice of groups leaves some groups' comments out; `null` where it leaves none out. */
  readonly leftOut: (chosen: readonly RaterGroupType[] | null) => string | null;
}

/** The facts of a report that are not results. */
export interface ReportFacts {
  readonly rateeName: string;
  readonly jobTitle: string | null;
  readonly unit: string | null;
  /** The organisation's own word for the level of that entry. */
  readonly unitLevel: string | null;
  readonly runName: string;
  readonly closedAt: string;
  readonly reportLine: string;
  readonly copyrightLine: string | null;
  readonly nothingToShow: string;
}

export interface ReleasedReport {
  readonly facts: ReportFacts;
  readonly places: DecimalPlaces;
  readonly words: ReportWords;
  readonly gap: GapSettings;
  readonly bands: Pick<DesignData, 'bandSets' | 'bandSchemes'>;
  readonly groups: readonly ReleasedGroup[];
  readonly people: ReleasedPeople;
  /** No rater group, self included, is shown: there is nothing the report may show. */
  readonly nothingShown: boolean;
  readonly mainScale: RatingScale | null;
  /** `null` where the questionnaire has no rating question. */
  readonly overall: ReleasedSet | null;
  /** The report's own sentences on the overall figure, given the self-rating as shown. */
  readonly overallSentences: (selfText: string | null) => readonly string[];
  readonly sections: readonly ReleasedSet[];
  /** Every question that is not for comments, in the questionnaire's order. */
  readonly questions: readonly (ReleasedSet | ReleasedChoice)[];
  readonly comments: readonly ReleasedComments[];
  readonly spread: readonly ReleasedScaleValue[];
  /** The spread of each section's ratings, on the section's own scale, by its key. */
  readonly sectionSpreads: ReadonlyMap<string, readonly ReleasedScaleValue[]>;
}
