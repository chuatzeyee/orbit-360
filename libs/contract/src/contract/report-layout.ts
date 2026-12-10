/**
 * Orbit wire contract: a ratee's report under a template (specification
 * report templates, `RBL`), split from report.ts so that each file stays focused.
 *
 * What a report built with a template carries beside the fields: the
 * template it was built with, its layout of blocks with every figure as the
 * text to show, and the basis of every combined figure. A withheld figure in
 * the layout is a marker with no place for a figure, a count, a band or a
 * comment. report.ts re-uses `AppliedTemplate`, `FigureBasis`
 * and `ReportLayout`; this file takes only the markers from report.ts, both
 * as type-only imports.
 */

import type {
  QuestionId,
  ReportTemplateId,
  ReportTemplateVersionId,
} from './common';
import type {
  BandDirection,
  BandMeaning,
  BandShowing,
  ByRaterGroupLevel,
  CompetencyOrder,
  FigureDisplay,
  FigureItemKind,
  GapDirection,
  HighlightKind,
  ItemLevel,
  OtherGroupType,
  OthersCombination,
  QuestionRollUp,
  RaterGroupType,
  ReportBlockKind,
  ResultCellOutcome,
} from './enums';
import type { DecimalPlaces, ExactFractionText } from './figures/exact-figure';
import type {
  AnonymousGroupWithheld,
  NoAnswerMarker,
  WithheldMarker,
} from './report';
import type { GroupLabels } from './report-template';
import type { RatingScale } from './survey';

// ─── A ratee's report under a template ────────────────────────────────

/** How the figures of a report are shown: decimal places, and on what basis. */
export interface FigureDisplaySettings {
  readonly decimalPlaces: DecimalPlaces;
  readonly figures: FigureDisplay;
}

/** A value of a rating question's scale that a survey-scoped template sets aside as "not applicable". An end of the question's scale. */
export interface NotApplicableValue {
  readonly questionId: QuestionId;
  readonly value: number;
}

/**
 * The template version a report was built with: its name
 * and number, said on the report, and the settings a reader needs to read a
 * figure or a question rightly.
 */
export interface AppliedTemplate {
  readonly templateId: ReportTemplateId;
  readonly templateVersionId: ReportTemplateVersionId;
  readonly name: string;
  readonly versionNumber: number;
  readonly isStandard: boolean;
  readonly display: FigureDisplaySettings;
  /** The questions whose ratings are reversed; each says so where it is shown. Empty under the standard. */
  readonly reversedQuestionIds: readonly QuestionId[];
  /** The values set aside as "not applicable". Empty under the standard. */
  readonly notApplicable: readonly NotApplicableValue[];
  /**
   * The template's names for self, the groups, others and comments, which every block, column heading and legend uses; `null`
   * for the product's names, as under the standard. Wire values keep the
   * product's group names.
   */
  readonly labels: GroupLabels | null;
  /**
   * The copyright line the report carries wherever it prints one; `null` under the standard and where the template has none.
   */
  readonly copyrightLine: string | null;
  /**
   * Set only where the template version the cycle is bound to did not pass the check when it was read: the report is then
   * built with the standard template, and this names the version it stands in place of, so that the report can say so.
   */
  readonly inPlaceOf?: {
    readonly name: string;
    readonly versionNumber: number;
  };
}

/**
 * One rater group's part in a combined figure: the sum and the
 * number of its ratings in released cells, its weight under the method (1
 * unless `GROUP_WEIGHTED`), and its own figure as shown. Only a group with a
 * released rating has one; a withheld group is never an input.
 */
export interface BasisGroup {
  readonly raterGroupType: OtherGroupType;
  readonly sum: number;
  readonly ratingCount: number;
  readonly weight: number;
  readonly shown: string;
}

/**
 * One question's part in a figure rolled up by `QUESTION_MEAN` (report templates): its weight, the groups' inputs on that question alone, and its
 * others' figure, exact and as shown.
 */
export interface BasisQuestion {
  readonly questionId: QuestionId;
  readonly weight: number;
  readonly groups: readonly BasisGroup[];
  readonly exact: ExactFractionText;
  readonly shown: string;
}

/**
 * How a combined figure was worked out: the
 * method across groups and within the set of questions, every input as its
 * exact sum and count, the exact result as a fraction and the text shown.
 * It holds released figures only.
 */
export interface FigureBasis {
  /** How the groups of others were combined. */
  readonly method: OthersCombination;
  /** How the set's questions were combined; `POOLED` for a figure of one question. */
  readonly withinQuestions: QuestionRollUp;
  /** Each included group's ratings over the whole set, in the fixed order. */
  readonly groups: readonly BasisGroup[];
  /** Under `QUESTION_MEAN`, each question with an others' figure, in the set's order; empty under `POOLED`. */
  readonly questions: readonly BasisQuestion[];
  /** The figure as an exact fraction, before rounding. */
  readonly exact: ExactFractionText;
  /** The figure as shown: rounded once to the template's places, on its basis of display. */
  readonly shown: string;
}

/** A band a shown figure falls in: always told in words, never by colour alone. */
export interface BandView {
  readonly bandSetKey: string;
  /** The band's place in its set, from 1, lowest bound first. */
  readonly position: number;
  readonly label: string;
  readonly meaning: BandMeaning;
}

/** A combined figure that is shown: its text, rounded once on the server, and its band where the template has bands. */
export interface ShownFigure {
  readonly outcome: Extract<ResultCellOutcome, 'RELEASED'>;
  readonly text: string;
  readonly band: BandView | null;
}

/**
 * A combined figure that does not exist where any group it combines is
 * anonymous: the not-shown marker, and nothing else. It never
 * tells "nobody answered" from "too few answered".
 */
export interface FigureNotShown {
  readonly outcome: Extract<ResultCellOutcome, 'WITHHELD'>;
}

/** A combined figure that does not exist where every group it combines is identified and none rated: "No rating". */
export interface FigureNoRating {
  readonly outcome: Extract<ResultCellOutcome, 'NO_ANSWER'>;
}

/** A combined figure in a report's layout. Narrow by `outcome`: only `RELEASED` has a place for a figure. */
export type CombinedFigureView = ShownFigure | FigureNotShown | FigureNoRating;

/** One rater group's figure that is shown, as text. For `SELF` it is the self-rating. */
export interface ShownGroupFigure {
  readonly raterGroupType: RaterGroupType;
  readonly outcome: Extract<ResultCellOutcome, 'RELEASED'>;
  readonly text: string;
  readonly band: BandView | null;
  readonly ratingCount: number;
}

/** One rater group's figure in a report's layout: shown, or one of the two markers, which have no place for a figure. */
export type GroupFigureView =
  | ShownGroupFigure
  | WithheldMarker
  | NoAnswerMarker;

/**
 * One row of figures in a report's layout: the overall figure, a map, a
 * competency or a question, with its others' figure and each group's, and
 * the rows under it (a map's competencies, a competency's questions).
 */
export interface FigureRowView {
  readonly itemKind: FigureItemKind;
  /** The competency or map's key in the template, the category's label under the standard, or the question's identifier. */
  readonly key: string;
  /** The name shown: the template's label where it sets one. */
  readonly name: string;
  readonly questionCount: number;
  readonly others: CombinedFigureView;
  /** One for each rater group the cycle uses that the block shows, in the fixed order. */
  readonly groups: readonly GroupFigureView[];
  readonly children: readonly FigureRowView[];
}

/** The gap between self and others for one item, on the figures as shown, at or above the template's threshold. */
export interface GapView {
  readonly direction: GapDirection;
  /** The size of the gap as shown, without a sign. */
  readonly text: string;
  /** The template's words for self above or self below. */
  readonly words: string;
  /** The gap as a label line with both figures and the direction, no full stop: "Self-rating 4.5 is 1.3 higher than others' average of 3.2". */
  readonly line: string;
}

/** What every block of a layout has: its kind, its title where it has one, and whether it stands beside the block after it on a wide screen. */
interface BlockViewBase<Kind extends ReportBlockKind> {
  readonly kind: Kind;
  readonly title: string | null;
  readonly beside: boolean;
}

/** One chip of the head: a block, or a part, present in the report, in order. */
export interface ReportChip {
  readonly label: string;
  /** The index in `layout.blocks` the chip leads to. */
  readonly blockIndex: number;
}

/** The head, always first. Its chips name the blocks present; none where nothing can be shown. */
export interface HeadBlockView extends BlockViewBase<'HEAD'> {
  readonly chips: readonly ReportChip[];
  /** "Built with Standard report, version 1". */
  readonly templateLine: string;
}

/** The difference between self and others in the summary, in words and never as a signed number alone. */
export interface SummaryDifference {
  /** The size of the difference as shown, without a sign. */
  readonly text: string;
  /** `null` where the two figures as shown are equal. */
  readonly direction: GapDirection | null;
  readonly words: string;
}

/** Today's summary row: the key figures, worked out on the server from the figures as shown. */
export interface SummaryBlockView extends BlockViewBase<'SUMMARY'> {
  readonly scale: RatingScale | null;
  readonly others: CombinedFigureView;
  /** Where the others' figure as shown sits on the scale, from 0 at its lowest value to 1 at its highest, to draw the gauge; `null` where there is none. */
  readonly othersOnScale: number | null;
  /** `null` where the cycle does not use self. */
  readonly self: GroupFigureView | null;
  readonly difference: SummaryDifference | null;
  readonly groupsShown: number;
  readonly groupsUsed: number;
  /** Responses of the shown groups. */
  readonly responses: number;
  /** Released comments. Named so that `comments` is only ever a list of released comments (the walker). */
  readonly commentCount: number;
  /** The sentences beside the overall figure: what it covers, what is not included and why. */
  readonly sentences: readonly string[];
}

/** The one banner naming the anonymous groups not shown at all. Left out when every group is shown. */
export interface WithheldNoticeBlockView
  extends BlockViewBase<'WITHHELD_NOTICE'> {
  readonly groups: readonly AnonymousGroupWithheld[];
  readonly heading: string;
  /** The sentence, with the minimum and no count. */
  readonly explanation: string;
  /** "3 needed" where every group withheld has the same minimum; `null` otherwise. */
  readonly needed: string | null;
}

/** One highlight, with today's sentence. */
export interface HighlightView {
  readonly kind: HighlightKind;
  readonly itemKind: FigureItemKind;
  readonly key: string;
  readonly name: string;
  readonly sentence: string;
}

/** Today's highlights. Left out when there is none. */
export interface HighlightsBlockView extends BlockViewBase<'HIGHLIGHTS'> {
  readonly items: readonly HighlightView[];
  /** The line under the title, naming the template's gap: "Categories where self and others differ by 1.0 or more." */
  readonly note: string;
  /** "No gap of 1.0 or more between self and others." where self was rated and no card is a gap; `null` otherwise. */
  readonly noGap: string | null;
}

/** The number of released comments of one shown group. A group that is not shown has none. */
export interface GroupCommentCount {
  readonly raterGroupType: RaterGroupType;
  readonly count: number;
}

/** Who responded, drawn from the report's `groups`. */
export interface WhoRespondedBlockView extends BlockViewBase<'WHO_RESPONDED'> {
  /** `null` unless the template asks for them. */
  readonly commentCounts: readonly GroupCommentCount[] | null;
  readonly commentLabel: string | null;
}

/** One line of the account of how anonymity works: a sentence about anonymous groups, or about an identified one. */
export interface AnonymityAccountLineView {
  readonly sentence: string;
  /** Whether the line is about a group shown with its rater's name, never as a group. */
  readonly identified: boolean;
}

/**
 * The account of how anonymity works, last, its wording fixed:
 * which groups are anonymous, with the cycle's minimum, and which are
 * identified, in the template's labels, so a label can
 * never make an identified group read as anonymous or the reverse.
 */
export interface AnonymityAccountBlockView
  extends BlockViewBase<'ANONYMITY_ACCOUNT'> {
  readonly lines: readonly AnonymityAccountLineView[];
}

/** The overall figure on its own. */
export interface OverallBlockView extends BlockViewBase<'OVERALL'> {
  readonly selfBeside: boolean;
  readonly row: FigureRowView;
}

/** The figures by competency, or by category under the standard. */
export interface ByCompetencyBlockView extends BlockViewBase<'BY_COMPETENCY'> {
  readonly order: CompetencyOrder;
  readonly rows: readonly FigureRowView[];
}

/** The figures by rater group. */
export interface ByRaterGroupBlockView extends BlockViewBase<'BY_RATER_GROUP'> {
  readonly level: ByRaterGroupLevel;
  readonly showing: BandShowing;
  readonly rows: readonly FigureRowView[];
  /** The last row: all main-scale rating questions together, as today's "All five questions" (`itemKind` `OVERALL`, key `OVERALL`). */
  readonly total: FigureRowView;
}

/** One value of the main scale in the spread, with its share as text. */
export interface SpreadValueView {
  readonly value: number;
  readonly count: number;
  /** The share from 0 to 1, to draw the bar. */
  readonly share: number;
  /** The share as shown, "40%". */
  readonly shareText: string;
}

/** The spread of the ratings in the overall figure. Left out when there is no overall others' figure. */
export interface SpreadBlockView extends BlockViewBase<'SPREAD'> {
  readonly values: readonly SpreadValueView[];
}

/** An item listed as a strength or an area to develop: only an item with a shown others' figure. */
export interface ListedItemView {
  readonly itemKind: FigureItemKind;
  readonly key: string;
  readonly name: string;
  readonly others: ShownFigure;
}

/** Counts of strengths and areas in one map. */
export interface MapCountsView {
  readonly mapKey: string;
  readonly name: string;
  readonly strengths: number;
  readonly areas: number;
}

/** Strengths and areas to develop. */
export interface StrengthsAndAreasBlockView
  extends BlockViewBase<'STRENGTHS_AND_AREAS'> {
  readonly level: ItemLevel;
  readonly strengths: readonly ListedItemView[];
  readonly areas: readonly ListedItemView[];
  readonly countsPerMap: readonly MapCountsView[] | null;
  /** One sentence where the lists cannot be filled, the figures do not differ or none can be listed; `null` otherwise. Never drawn from a withheld cell. */
  readonly note: string | null;
}

/** One item of self and others. */
export interface SelfAndOthersItemView {
  readonly itemKind: FigureItemKind;
  readonly key: string;
  readonly name: string;
  readonly self: GroupFigureView;
  readonly others: CombinedFigureView;
  readonly gap: GapView | null;
}

/** Self beside others, item by item. */
export interface SelfAndOthersBlockView
  extends BlockViewBase<'SELF_AND_OTHERS'> {
  readonly level: ItemLevel;
  /** Only the items with a gap at or above the threshold, in their defined order. */
  readonly items: readonly SelfAndOthersItemView[];
  /** One sentence where no item is listed: no self-rating, or no gap wide enough; `null` otherwise. */
  readonly note: string | null;
}

/** Question by question: which questions, in order, and their figures as text. The cells are in `questions`. */
export interface QuestionByQuestionBlockView
  extends BlockViewBase<'QUESTION_BY_QUESTION'> {
  readonly questionIds: readonly QuestionId[];
  readonly showDistributions: boolean;
  /** Whether each question's others' figure, its band and each group's figure are shown; all three under the standard. */
  readonly showOthersFigure: boolean;
  readonly showBand: boolean;
  readonly showGroupFigures: boolean;
  /** Whether `rows` are the template's competencies (under their maps where it has maps), each with its questions as `children`, in place of the survey's order. */
  readonly grouped: boolean;
  readonly rows: readonly FigureRowView[];
  /** One sentence where the block's filter keeps no question of the survey version; `null` otherwise. */
  readonly note: string | null;
}

/** Comments: which text questions and which groups. The comments are in `questions`. */
export interface CommentsBlockView extends BlockViewBase<'COMMENTS'> {
  readonly questionIds: readonly QuestionId[];
  readonly groups: readonly RaterGroupType[];
  /** The sentence that the template leaves out the comments of the groups the cycle uses and the block does not show: said as the template's choice, never as withheld. `null` where every group is shown. */
  readonly leftOut: string | null;
}

/** A block of the template's own plain text, shown as characters, never as markup. */
export interface TextBlockView extends BlockViewBase<'TEXT'> {
  readonly text: string;
}

/** One band of a legend, its bounds as figures are shown ("7 to 7.9"). */
export interface BandLegendEntryView {
  readonly position: number;
  readonly label: string;
  readonly bounds: string;
  readonly meaning: BandMeaning;
}

/** One band set of a legend. */
export interface BandSetLegendView {
  readonly key: string;
  readonly name: string;
  readonly direction: BandDirection;
  /** For a set read the other way, the sentence that a higher figure is the less favourable; `null` otherwise. */
  readonly directionSentence: string | null;
  readonly bands: readonly BandLegendEntryView[];
}

/** The legend of a band scheme. Left out when the template has no bands. */
export interface BandLegendBlockView extends BlockViewBase<'BAND_LEGEND'> {
  readonly bandSets: readonly BandSetLegendView[];
}

/** One block of a report's layout, with every figure as the text to show. Narrow by `kind`. */
export type ReportBlockView =
  | HeadBlockView
  | SummaryBlockView
  | WithheldNoticeBlockView
  | HighlightsBlockView
  | WhoRespondedBlockView
  | AnonymityAccountBlockView
  | OverallBlockView
  | ByCompetencyBlockView
  | ByRaterGroupBlockView
  | SpreadBlockView
  | StrengthsAndAreasBlockView
  | SelfAndOthersBlockView
  | QuestionByQuestionBlockView
  | CommentsBlockView
  | TextBlockView
  | BandLegendBlockView;

/** A named part of a report, opening with a heading before its first block. */
export interface ReportPartView {
  readonly name: string;
  /** The index in `blocks` of its first block. */
  readonly firstBlockIndex: number;
  /** The index in `blocks` of its last block. */
  readonly lastBlockIndex: number;
}

/**
 * A report's layout under its template: the blocks
 * in order, left out when empty as the template says, with every figure and
 * sentence the client draws.
 */
export interface ReportLayout {
  readonly blocks: readonly ReportBlockView[];
  readonly parts: readonly ReportPartView[];
  /**
   * Where nothing can be shown for the ratee: the reporting feature's
   * statement, drawn as one card after the head and beside who responded,
   * and `blocks` is then the head without chips, who responded and the
   * account of anonymity only. `null` otherwise.
   */
  readonly nothingToShow: string | null;
}

/**
 * Whether a report is laid out with maps: a block of figures by rater group
 * at the level of maps and competencies, or a grouped question-by-question
 * block whose rows are maps. It is here so that every reader of it agrees.
 * The figures (`CombinedFigures.maps`) are not the sign: a template may have
 * maps and lay none of them out.
 */
export function layoutHasMaps(layout: ReportLayout): boolean {
  return layout.blocks.some(
    (block) =>
      (block.kind === 'BY_RATER_GROUP' &&
        block.level === 'MAPS_AND_COMPETENCIES') ||
      (block.kind === 'QUESTION_BY_QUESTION' &&
        block.grouped &&
        block.rows.some((row) => row.itemKind === 'MAP')),
  );
}
