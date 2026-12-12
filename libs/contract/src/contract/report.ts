/**
 * Orbit wire contract: reporting and anonymity (the reporting feature, `RPT`).
 *
 * What crosses the wire when an administrator reads the state of a cycle's
 * results or has them computed again, reads the list of a cycle's reports,
 * when anyone permitted reads one ratee's report, and when a person asks
 * which released reports are theirs or their team's to read. The route table,
 * with who may call each operation and what it can be refused with, is in
 * the API conventions, the design.
 *
 * The rule this file exists to keep: results are
 * stored already thresholded, and a withheld result is a marker with its kind
 * of reason and the group's minimum. No type here gives a withheld result a
 * field that could carry a figure, a count or a comment. A report is the same
 * for every reader permitted to read it, so no type of a report
 * has a field that depends on who asks.
 *
 * the report templates feature adds what a report built with a template carries: the
 * template it was built with, its layout of blocks with every figure as the
 * text to show, and the basis of every combined figure (section "A ratee's
 * report under a template", in report-layout.ts). The fields reporting defined are kept, field for
 * field, and the new ones are additions only. Under report templates the same rule holds:
 * a withheld figure in the layout is a marker with no place for a figure, a
 * count, a band or a comment.
 */

import type {
  CycleId,
  DirectoryPersonRef,
  ErrorBodies,
  IsoDateTime,
  OptionId,
  PageRequest,
  PersonRef,
  QuestionId,
  SearchRequest,
  SortRequest,
  UserId,
} from './common';
import type { CycleRef } from './cycle';
import type {
  AnonymousGroupType,
  CycleStatus,
  IdentifiedGroupType,
  OtherGroupType,
  QuestionType,
  RaterGroupType,
  ResultCellOutcome,
  ResultGroupOutcome,
  ResultsStatus,
  WithheldReason,
} from './enums';
import type { ResolvedDesign } from './report-design-view';
import type { QuestionOption, RatingScale } from './survey';
import type {
  AppliedTemplate,
  FigureBasis,
  ReportLayout,
} from './report-layout';

// ─── Error codes ─────────────────────────────────────────────

/**
 * The refusals of this feature that the platform's codes do not tell apart.
 * The set is closed. `UNAUTHENTICATED` and `FORBIDDEN` are the platform's.
 */
export const RPT_ERROR_CODES = [
  /** No such cycle, or the person named is not a ratee of it. Given to administrators only. */
  'REPORT_NOT_FOUND',
  /** The cycle is a draft or active: no report, list or result is given to anyone. Administrators only. */
  'REPORT_CYCLE_NOT_CLOSED',
  /** The cycle is closed and no complete results exist; the details say which state they are in. Administrators only. */
  'REPORT_RESULTS_NOT_READY',
  /** The report is the requester's own or a direct report's, and the results are not released. */
  'REPORT_NOT_RELEASED',
  /** Recomputation is asked for a cycle that is a draft, active or archived; the details say which. */
  'RESULTS_NOT_RECOMPUTABLE',
  /** Recomputation is asked while a computation of the cycle is in progress. */
  'RESULTS_COMPUTATION_IN_PROGRESS',
] as const;
export type RptErrorCode = (typeof RPT_ERROR_CODES)[number];
export function isRptErrorCode(value: unknown): value is RptErrorCode {
  return (
    typeof value === 'string' &&
    (RPT_ERROR_CODES as readonly string[]).includes(value)
  );
}

/** The one HTTP status each code of this feature is answered with. */
export const RPT_ERROR_STATUS: Readonly<Record<RptErrorCode, number>> = {
  REPORT_NOT_FOUND: 404,
  REPORT_CYCLE_NOT_CLOSED: 409,
  REPORT_RESULTS_NOT_READY: 409,
  REPORT_NOT_RELEASED: 403,
  RESULTS_NOT_RECOMPUTABLE: 409,
  RESULTS_COMPUTATION_IN_PROGRESS: 409,
};

/** Details of `REPORT_RESULTS_NOT_READY`: which state the results are in. `FAILED` means they can be computed again. */
export interface ReportResultsNotReadyDetails {
  readonly resultsStatus: Exclude<ResultsStatus, 'COMPUTED'>;
}

/** Details of `RESULTS_NOT_RECOMPUTABLE`: the state of the cycle, which is not closed. */
export interface ResultsNotRecomputableDetails {
  readonly cycleStatus: Exclude<CycleStatus, 'CLOSED'>;
}

/** The details each code of this feature carries; `undefined` where it carries none. */
export interface RptErrorDetails {
  readonly REPORT_NOT_FOUND: undefined;
  readonly REPORT_CYCLE_NOT_CLOSED: undefined;
  readonly REPORT_RESULTS_NOT_READY: ReportResultsNotReadyDetails;
  readonly REPORT_NOT_RELEASED: undefined;
  readonly RESULTS_NOT_RECOMPUTABLE: ResultsNotRecomputableDetails;
  readonly RESULTS_COMPUTATION_IN_PROGRESS: undefined;
}

/** The error of any refusal this feature itself gives. An operation's failures are `FailureEnvelope<PlatformError | RptError>`. */
export type RptError = ErrorBodies<RptErrorCode, RptErrorDetails>;

// ─── The state of a cycle's results ───────────────────────────

/**
 * The state of one cycle's results as an administrator is sent it: the `data` of reading the state and of the action
 * that computes again. Complete results exist when `resultsComputedAt` is
 * set; a computation is in progress when `resultsStatus` is `COMPUTING`; both
 * hold while results are computed again. It holds no result.
 */
export interface CycleResultsDetail {
  readonly cycleId: CycleId;
  readonly cycleName: string;
  readonly cycleStatus: CycleStatus;
  /** When the cycle was closed; `null` while it is a draft or active. */
  readonly closedAt: IsoDateTime | null;
  /** The number of ratees on the cycle's list, which is the number of its reports. */
  readonly rateeCount: number;
  /** `null` while the cycle is a draft or active, which has no results state. */
  readonly resultsStatus: ResultsStatus | null;
  /** When the results now in place were computed; `null` means no complete results exist. It keeps the earlier time while they are computed again. */
  readonly resultsComputedAt: IsoDateTime | null;
  /**
   * The recorded reason of the latest failed attempt, in plain words that
   * name no rater and quote no answer; `null` once a later
   * computation succeeds. With `resultsStatus` `COMPUTED` it means that a
   * recomputation failed and the earlier results stand.
   */
  readonly resultsFailureReason: string | null;
  /**
   * How many stored answers the results in place left out because they are
   * not answers by the rule, for the whole cycle and with no further detail; `null` where no complete results exist. Stored with
   * the results as `cycles.results_excluded_answer_count`.
   */
  readonly excludedAnswerCount: number | null;
  /** Whether the results are released to ratees and their managers. Changed only by cycles, never by a computation. */
  readonly resultsReleased: boolean;
  /** Whether "Compute again" can be used now: the cycle is closed and no computation of it is in progress. */
  readonly canRecompute: boolean;
}

// ─── The list of a cycle's reports (administrators only) ────────────────────

/** The fields the list of a cycle's reports may be sorted by: nothing derived from answers. */
export const RATEE_REPORT_SORT_FIELDS = ['displayName', 'completion'] as const;
export type RateeReportSortField = (typeof RATEE_REPORT_SORT_FIELDS)[number];

/** The number of rows to a page of the list of a cycle's reports when none is asked for. */
export const RATEE_REPORT_PAGE_SIZE = 50;

/**
 * The query parameters of the list of a cycle's reports. `search` matches the
 * ratee's display name across the whole cycle. The default order is by
 * display name; `completion` orders by the share of assignments submitted.
 * The list declares no filter of its own.
 */
export interface RateeReportListRequest
  extends PageRequest,
    SortRequest<RateeReportSortField>,
    SearchRequest {}

/**
 * Completion for one ratee: assignments submitted out of assignments
 * assigned, whether or not a submitted one holds an answer. Administrative
 * data, not a result: it is sent to administrators only and is
 * never part of a report.
 */
export interface RateeCompletion {
  readonly submittedCount: number;
  readonly assignedCount: number;
}

/** One row of the list of a cycle's reports: one ratee, with no figure derived from answers. */
export interface RateeReportSummary {
  /** The ratee, as an administrator is shown them. Their `id`, with the cycle's, is the address of the report. */
  readonly ratee: DirectoryPersonRef;
  readonly completion: RateeCompletion;
  /** The anonymous groups withheld entirely in this ratee's report, once each, in the fixed order, without any number. */
  readonly groupsNotShown: readonly AnonymousGroupType[];
}

// ─── A ratee's report: the head ─────────────────────────────────────────────

/** The ratee at the head of a report. */
export interface ReportRatee extends PersonRef {
  readonly jobTitle: string | null;
  /** The entry the organisation writes beside a name, as the organisation list writes it; `null` where none is recorded. A fact of this one reviewee: no result is ever grouped or filtered by it. */
  readonly unit: string | null;
  /** The organisation's own word for the level of that entry, such as Department; `null` where there is no entry. */
  readonly unitLevel: string | null;
}

/** The cycle at the head of a report. */
export interface ReportCycle extends CycleRef {
  /** When the cycle was closed. The interface shows its date, in product time. */
  readonly closedAt: IsoDateTime;
}

// A rating scale is stated beside every average as the survey authoring feature's
// `RatingScale`: its lowest value, its highest value, its step and its two
// end labels, from the survey version the cycle is bound to.

// ─── A ratee's report: who responded, one entry for each rater group ────────

/** An identified group with a response: always shown, and attributed. */
export interface IdentifiedGroupShown {
  readonly raterGroupType: IdentifiedGroupType;
  readonly outcome: Extract<ResultGroupOutcome, 'SHOWN'>;
  /** Always 1: a ratee has at most one self response and one manager response. */
  readonly responseCount: number;
  /**
   * Whom the feedback is attributed to: the ratee for `SELF`; for `MANAGER`
   * the person who gave it, who may no longer be the ratee's recorded
   * manager.
   */
  readonly rater: PersonRef;
}

/** An identified group whose rater submitted no response: "No self-assessment was submitted." */
export interface IdentifiedGroupNoResponse {
  readonly raterGroupType: IdentifiedGroupType;
  readonly outcome: Extract<ResultGroupOutcome, 'NO_RESPONSE'>;
}

/** An anonymous group at or above its minimum: shown as a group, never with a name. */
export interface AnonymousGroupShown {
  readonly raterGroupType: AnonymousGroupType;
  readonly outcome: Extract<ResultGroupOutcome, 'SHOWN'>;
  /** The number of responses, a response being a submitted assignment with at least one answer. Never below `minimum`. */
  readonly responseCount: number;
  /** The cycle's own minimum for the group, for the account of how anonymity works. */
  readonly minimum: number;
}

/**
 * An anonymous group below its minimum: withheld entirely, for every
 * question. The same whether nobody, one person or any other
 * number below the minimum responded, and whether or not anybody was
 * assigned. The minimum is the only number it carries.
 */
export interface AnonymousGroupWithheld {
  readonly raterGroupType: AnonymousGroupType;
  readonly outcome: Extract<ResultGroupOutcome, 'WITHHELD'>;
  readonly reason: Extract<WithheldReason, 'TOO_FEW_RESPONSES'>;
  readonly minimum: number;
}

/** What a report says of one rater group the cycle uses. Narrow by `outcome`, then by `raterGroupType`. */
export type ReportGroup =
  | IdentifiedGroupShown
  | IdentifiedGroupNoResponse
  | AnonymousGroupShown
  | AnonymousGroupWithheld;

// ─── A ratee's report: the two markers that stand in place of a result ──────

/**
 * A withheld result: a marker with its kind of reason and the
 * group's minimum, and nothing more. It has no field for a figure, a count
 * or a comment, and the minimum is the only number it carries.
 * It stands in the place the result would have had.
 */
export interface WithheldMarker {
  readonly raterGroupType: AnonymousGroupType;
  readonly outcome: Extract<ResultCellOutcome, 'WITHHELD'>;
  /**
   * `TOO_FEW_RESPONSES`: the whole group is withheld. `TOO_FEW_ANSWERS`: the
   * group is shown and fewer than its minimum answered this question; in a
   * figure for a set of questions, no question of the set is released.
   */
  readonly reason: WithheldReason;
  readonly minimum: number;
}

/**
 * The place of an identified group that has nothing to show for a question
 * or a set of questions: its rater submitted no response, or left it
 * unanswered. Which of the two is told by the group's entry in `groups`.
 * Never a zero, and never described as not shown.
 */
export interface NoAnswerMarker {
  readonly raterGroupType: IdentifiedGroupType;
  readonly outcome: Extract<ResultCellOutcome, 'NO_ANSWER'>;
}

// ─── A ratee's report: released results, question by question ──────────────

/**
 * One value of a rating scale and how many ratings of that value were given.
 * Also one entry of a stored rating distribution.
 */
export interface RatingCount {
  readonly value: number;
  readonly count: number;
}

/**
 * One option of a multiple-choice question and how many raters chose it.
 * Also one entry of a stored distribution of choices.
 */
export interface OptionCount {
  readonly optionId: OptionId;
  readonly count: number;
}

/** A released result for a rating question and one rater group. */
export interface ReleasedRating {
  readonly raterGroupType: RaterGroupType;
  readonly outcome: Extract<ResultCellOutcome, 'RELEASED'>;
  /** Raters of the group who gave a rating: 1 for an identified group, never below the minimum for an anonymous one. */
  readonly answerCount: number;
  /** The average of the ratings themselves, unrounded; rounding is for display. */
  readonly average: number;
  /** A count for every value of the question's scale, lowest first, nought included. It never says whose rating is whose. */
  readonly distribution: readonly RatingCount[];
}

/** A released result for a multiple-choice question and one rater group. */
export interface ReleasedChoices {
  readonly raterGroupType: RaterGroupType;
  readonly outcome: Extract<ResultCellOutcome, 'RELEASED'>;
  /** Raters of the group who chose at least one option. */
  readonly answerCount: number;
  /** A count for every option, in the question's order. Where several choices are allowed the counts may add up to more than `answerCount`. */
  readonly optionCounts: readonly OptionCount[];
}

/** The released comments on a text question from one rater group. */
export interface ReleasedComments {
  readonly raterGroupType: RaterGroupType;
  readonly outcome: Extract<ResultCellOutcome, 'RELEASED'>;
  /** Raters of the group who wrote a comment that is not blank; the number of `comments`. */
  readonly answerCount: number;
  /**
   * Each comment exactly as submitted, to be shown as plain text. A comment is its text and nothing else: no name, no
   * identifier, no time. For an anonymous group the order is the
   * one drawn at random when results were computed.
   */
  readonly comments: readonly string[];
}

/** What a report holds for a rating question and one rater group. */
export type RatingCell = ReleasedRating | WithheldMarker | NoAnswerMarker;
/** What a report holds for a multiple-choice question and one rater group. */
export type ChoiceCell = ReleasedChoices | WithheldMarker | NoAnswerMarker;
/** What a report holds for a text question and one rater group. */
export type CommentCell = ReleasedComments | WithheldMarker | NoAnswerMarker;

// ─── A ratee's report: figures that combine ───────────────────

/** How far a combined figure covers one rater group. */
export interface GroupCoverage {
  readonly raterGroupType: OtherGroupType;
  /** For how many of the figure's questions this group's ratings are in it. Fewer than the figure's questions where a result is withheld or was left unanswered. */
  readonly questionsCovered: number;
}

/**
 * The others' average for a set of questions: the average
 * of every rating, in a released cell, given by raters of the shown groups
 * other than self. Each rating counts once. The self-rating is never
 * in it, and it is reproducible from the cells of the same report.
 */
export interface OthersAverage {
  /**
   * Unrounded. Under the standard template, every rating counts once, never
   * an average of averages. Under a template that combines
   * groups by equal weight or rolls questions up by the mean of their
   * figures, it is the figure that method gives,
   * which `basis.method` and `basis.withinQuestions` name, a binary
   * approximation of `basis.exact`. The figure a report shows is
   * `basis.shown`, rounded once on the server from `basis.exact` (report templates); nothing is rounded from this number.
   */
  readonly average: number;
  /** The number of ratings the average covers, under every method. */
  readonly ratingCount: number;
  /** The rater groups whose ratings are in the figure, in the fixed order. */
  readonly coverage: readonly GroupCoverage[];
  /** The rater groups the cycle uses, other than self, from which no rating is in the figure: "Peers are not included." */
  readonly groupsNotIncluded: readonly OtherGroupType[];
  /**
   * The rater groups the cycle uses that the template leaves out of others, in the fixed order; each has its own sentence, apart
   * from `groupsNotIncluded`. Empty under the standard template.
   */
  readonly excludedByTemplate: readonly OtherGroupType[];
  /**
   * How the figure was worked out, with every input as its exact sum and
   * count, so that it can be recomputed exactly from this report alone (report templates). Sent even when the blocks that show the inputs are left out.
   */
  readonly basis: FigureBasis;
}

/** One rater group's released figure for a set of questions: the average of its ratings in released cells. For `SELF` it is the self-rating. */
export interface ReleasedGroupFigure {
  readonly raterGroupType: RaterGroupType;
  readonly outcome: Extract<ResultCellOutcome, 'RELEASED'>;
  /** Unrounded. Under `QUESTION_MEAN`, the mean of the group's figures for the set's questions it rated. */
  readonly average: number;
  readonly ratingCount: number;
  /** For how many of the set's questions the group has a released rating. */
  readonly questionsCovered: number;
}

/** What a report holds for one rater group and a set of questions. A shown anonymous group with no released rating in the set is a `WithheldMarker` with `TOO_FEW_ANSWERS`. */
export type GroupFigure = ReleasedGroupFigure | WithheldMarker | NoAnswerMarker;

/**
 * The figures for one set of rating questions on the main scale: the
 * others' average, and beside it each rater group's own figure, the
 * self-rating among them and never inside the others' average.
 */
export interface FigureSet {
  /** The number of main-scale rating questions in the set. Nought means the set has no combined figure. */
  readonly questionCount: number;
  /** `null` where no shown group other than self has a released rating in the set: absent, never zero. */
  readonly others: OthersAverage | null;
  /** One entry for each rater group the cycle uses, in the fixed order; empty where `questionCount` is nought. */
  readonly groups: readonly GroupFigure[];
}

/** The figures for one category of the survey version, or one of a template's own competencies. */
export interface CategoryFigures extends FigureSet {
  /** The category's label, in the spelling the survey version holds; under a template's own competencies, the competency's key. */
  readonly category: string;
}

/** The figures for one map of a template: the rule over the questions of the map's competencies, never typed in. */
export interface MapFigures extends FigureSet {
  /** The map's key in the template. */
  readonly mapKey: string;
}

/** One value of the main scale in the spread of ratings: how many of the ratings in the overall average had it, and their share. */
export interface RatingShare extends RatingCount {
  /** The share of the overall average's ratings, from 0 to 1, unrounded. */
  readonly share: number;
}

/** The figures for all main-scale rating questions together: the overall average, each group's figure, and the spread. */
export interface OverallFigures extends FigureSet {
  /** A row for every value of the main scale, lowest first, over exactly the ratings `others` covers; empty where `others` is `null`. */
  readonly spread: readonly RatingShare[];
}

/**
 * Every figure of a report that combines questions or rater groups, all on
 * the survey version's main scale. Each is built from
 * released cells only, so nothing withheld can be found by subtraction, and none covers all raters regardless of release.
 */
export interface CombinedFigures {
  /** The main scale. Its two labels are sent only where every main-scale question has the same ones. */
  readonly mainScale: RatingScale;
  readonly overall: OverallFigures;
  /** Every category of the survey version, in the order in which each first appears; under a template's own competencies, each competency in its order. */
  readonly categories: readonly CategoryFigures[];
  /** Each map of the template, in its order; `null` where the template has no maps, as under the standard. */
  readonly maps: readonly MapFigures[] | null;
}

// ─── A ratee's report: the questions of the survey version ──────────────────

/** What a report states of every question, from the survey version the cycle is bound to, under the names the survey contract gives them. */
export interface ReportQuestion {
  readonly id: QuestionId;
  /** The question title. */
  readonly title: string;
  /** The question text, as raters other than the ratee were asked it. */
  readonly text: string;
  readonly category: string;
}

/** A rating question with its results. */
export interface RatingQuestionResults extends ReportQuestion {
  readonly type: Extract<QuestionType, 'RATING'>;
  /** The question's own scale; its average is on this scale and is shown with it. */
  readonly scale: RatingScale;
  /** Whether the question is on the main scale and so in the combined figures. One that is not is reported here only. */
  readonly isOnMainScale: boolean;
  /** The others' average for this one question, on its own scale; `null` where no rating from anyone else is released. */
  readonly others: OthersAverage | null;
  /** One cell for each rater group the cycle uses, in the fixed order. */
  readonly cells: readonly RatingCell[];
}

/** A multiple-choice question with its results. It has no average, and is not withheld on that account. */
export interface ChoiceQuestionResults extends ReportQuestion {
  readonly type: Extract<QuestionType, 'MCQ'>;
  /** Whether a rater may choose several options. Where true, the counts of a cell may add up to more than its `answerCount`. */
  readonly allowsMultiple: boolean;
  /** The question's options, in its order, as the survey version words them. */
  readonly options: readonly QuestionOption[];
  /** One cell for each rater group the cycle uses, in the fixed order. */
  readonly cells: readonly ChoiceCell[];
}

/** A text question with its comments, by rater group and never pooled. */
export interface TextQuestionResults extends ReportQuestion {
  readonly type: Extract<QuestionType, 'TEXT'>;
  /** One cell for each rater group the cycle uses, in the fixed order. */
  readonly cells: readonly CommentCell[];
}

/** One question of a report. Narrow by `type`. */
export type QuestionResults =
  | RatingQuestionResults
  | ChoiceQuestionResults
  | TextQuestionResults;

// ─── A ratee's report ───────────────────────────────────────────────────────

/**
 * One ratee's report in one cycle, as every permitted reader is sent it: an
 * administrator, the ratee, and the ratee's recorded manager alike. It is produced from the stored results alone
 * by the one report builder that exports also use. It holds no individual answer of an anonymous group, no
 * identity of such a rater, no identifier of an assignment, no time of
 * submission, no completion figure and nothing
 * about how many raters were asked.
 */
export interface RateeReportDetail {
  readonly cycle: ReportCycle;
  readonly ratee: ReportRatee;
  /** When the results this report is read from were computed. */
  readonly resultsComputedAt: IsoDateTime;
  /** Whether the ratee and the ratee's manager can read the report yet. */
  readonly resultsReleased: boolean;
  /**
   * The ratee's recorded manager at the time of the request: the person who,
   * besides the ratee and HR administrators, can read the report once it is
   * released. `null` where none is recorded. Not
   * necessarily the person who gave the manager's feedback.
   */
  readonly recordedManager: PersonRef | null;
  /** Who responded: one entry for each rater group the cycle uses, in the order self, manager, peers, direct reports. A group the cycle does not use is absent everywhere. */
  readonly groups: readonly ReportGroup[];
  /** The combined figures; `null` where the survey version has no rating question. */
  readonly combined: CombinedFigures | null;
  /** Every question of the survey version, in the version's order. */
  readonly questions: readonly QuestionResults[];
  /** The template version the report was built with. */
  readonly template: AppliedTemplate;
  /** The report's blocks in order, with every figure as the text to show. */
  readonly layout: ReportLayout;
  /**
   * The template's design resolved against this report: its pages in order,
   * every figure as the text to show, worked out from the released cells
   * above and from nothing else. What the reel, the web view and print draw.
   */
  readonly design: ResolvedDesign;
}

// ─── My report and team reports ──────────────────────────────────────

/**
 * One released report about the signed-in person: a row of "My report". It names the cycle and nothing derived from answers.
 */
export interface MyReportSummary {
  readonly cycle: ReportCycle;
  /** The signed-in person's own identifier, so that the row is the whole address of the report. */
  readonly rateeId: UserId;
}

/**
 * One cycle with released results and the people in it whose recorded
 * manager the signed-in person is: a row of "Team reports". No
 * figure, no completion and no indication of which groups responded.
 */
export interface TeamCycleReportsSummary {
  readonly cycle: ReportCycle;
  /** The direct reports who are ratees of the cycle, by display name. Each, with the cycle's `id`, is the address of a report. */
  readonly ratees: readonly PersonRef[];
}

/**
 * Whether the signed-in person has a released report to read.
 * The navigation offers "My report" and "Team reports" by these two answers
 * and by nothing else; the second follows the reporting line, not a role.
 */
export interface ReportAvailability {
  /** Whether there is a released report about the signed-in person. */
  readonly hasOwnReport: boolean;
  /** Whether there is a released report of a person whose recorded manager the signed-in person is. */
  readonly hasTeamReports: boolean;
}
