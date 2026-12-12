/**
 * Orbit wire contract: giving feedback. The answering feature (survey
 * response) and the rater's own operations of the review sessions feature
 * (multi-reviewee sessions).
 *
 * This file holds every request and response body of the eight operations a
 * rater uses: the landing page; opening one assignment, saving answers to it
 * and submitting it; opening a review session, saving answers for several
 * ratees in one request, and submitting one ratee or all of them. The routes, who may call them, the error codes each can answer with
 * and the requirements each satisfies are in
 * the response route notes.
 *
 * Every type here is sent to, or by, the rater whom the assignment or review
 * session belongs to, and to nobody else. The file
 * has no type for any other reader, so no operation of this area can carry a
 * rater's answers to an administrator, a ratee or another rater. No request type has a field that names a rater, a rater group or
 * how feedback is treated: the server decides all three.
 *
 * Not here: the administrator's operations on review sessions (generating and
 * adjusting them), which are in grouping.ts.
 *
 * The survey version a form is built from is the `SurveyDefinition`,
 * imported from survey.ts as the contract
 * has it: a form receives the version exactly as published, so
 * this file declares no shape of its own for it. That type, and the limit on
 * a survey's questions, are the only things taken from another feature's
 * file.
 */

import type { SurveyImageForRater } from './survey-image';
import type {
  AssignmentId,
  CycleId,
  DateOnly,
  ErrorBodies,
  IsoDateTime,
  OptionId,
  QuestionId,
  ReviewSessionId,
  SectionId,
  UnpagedList,
} from './common';
import type {
  AssignmentStatus,
  CycleStatus,
  LandingEntryKind,
  RaterGroupType,
  ReviewSessionState,
} from './enums';
import { SURVEY_LIMITS } from './survey';
import type { SurveyDefinition } from './survey';

// ─── Limits both applications apply ─────────────────────────────────────────

/**
 * The greatest length of a comment, in characters.
 * The form holds the comment box to it. The server refuses a longer comment
 * as the one answer `COMMENT_TOO_LONG`, not as a request that is not valid,
 * so the other answers of the same save are stored.
 */
export const MAX_COMMENT_LENGTH = 5000;

/**
 * The most answers a save may state for one assignment: the most
 * questions a survey may have, which is the figure and is written once,
 * there. A form with more changes waiting sends them in consecutive saves.
 */
export const MAX_ANSWERS_PER_SAVE = SURVEY_LIMITS.maxQuestions;

// The most assignments one save of a review session may name is the most
// members a review session may hold: `REVIEW_SESSION_MAX_MEMBERS` of grouping.ts. It is not declared a second time here.

// ─── Reasons reported inside a success ───────────────────────────────

/**
 * Why one answer was refused when it was checked against the survey version. Reported inside the success of a save, beside the answers
 * that were stored, and in the details of `ASSIGNMENT_ANSWERS_NOT_VALID` at
 * submission. A reason never comes with the content of the answer.
 */
export const ANSWER_REFUSAL_REASONS = [
  /** The question is not in the cycle's survey version. */
  'QUESTION_NOT_IN_SURVEY',
  /** The value is not of the kind the question's type takes, or values of more than one kind were sent. */
  'ANSWER_OF_WRONG_KIND',
  /** The rating is not one of the values of the question's scale. */
  'RATING_NOT_ON_SCALE',
  /** An option named is not one of that question's own. */
  'OPTION_NOT_IN_QUESTION',
  /** An option is named more than once. */
  'OPTION_REPEATED',
  /** More than one option is named where the question allows one. */
  'TOO_MANY_OPTIONS',
  /** The comment is longer than `MAX_COMMENT_LENGTH`. */
  'COMMENT_TOO_LONG',
] as const;
export type AnswerRefusalReason = (typeof ANSWER_REFUSAL_REASONS)[number];

/**
 * Why every answer for one member was refused in a save of a review session,
 * without holding back the answers for the other members.
 * The two values are spelt as the error codes that state the same facts where
 * they refuse a whole request.
 */
export const MEMBER_REFUSAL_REASONS = [
  /** The member has been submitted; its answers can no longer change. */
  'ASSIGNMENT_ALREADY_SUBMITTED',
  /** The save counter stated for the member is behind the stored one. */
  'ASSIGNMENT_OUT_OF_DATE',
] as const;
export type MemberRefusalReason = (typeof MEMBER_REFUSAL_REASONS)[number];

// ─── Values the types of this area share ────────────────────────────────────

/** The cycle an assignment or a review session belongs to, as its rater is shown it. */
export interface RaterCycle {
  readonly id: CycleId;
  readonly name: string;
  /**
   * The cycle's end date as it stands when the answer is built, shown as the
   * due date and never copied to the assignment. It is
   * information and not a gate: feedback is accepted for as long as the cycle
   * is active.
   */
  readonly dueDate: DateOnly;
  /**
   * `ACTIVE` while feedback is accepted; `CLOSED` or `ARCHIVED` for what was
   * submitted before the cycle was closed. Never `DRAFT`: a draft cycle is
   * invisible to its raters.
   */
  readonly status: CycleStatus;
}

/**
 * The person feedback is about, as the rater is shown them. It carries no
 * identifier: a rater's operations name an assignment, never a person.
 */
export interface Ratee {
  /** The display name in full, as recorded. On a self-assessment it is the rater's own. */
  readonly displayName: string;
  /**
   * Sent only where another ratee of the same review session has the same
   * display name, to tell the two apart; `null` otherwise, and
   * always `null` for an assignment that is in no review session.
   */
  readonly jobTitle: string | null;
  /** The entry the organisation writes beside a name, as written by `orgUnitLabel`, sent on the same condition as `jobTitle`; `null` otherwise. */
  readonly unit: string | null;
}

/**
 * Whether the feedback of one assignment is identified or anonymous, worked
 * out on the server from the rater group recorded for the assignment and the
 * cycle's settings for that group, and from nothing a request supplies.
 */
export interface FeedbackAnonymity {
  /** False for `SELF` and `MANAGER`: shown with the rater's name. True for `PEER` and `DIRECT_REPORT`: shown only combined with the group's other answers. */
  readonly isAnonymous: boolean;
  /**
   * The minimum set for the assignment's rater group in its own cycle: at
   * least 3. `null` for an identified group, which
   * has none.
   */
  readonly minimum: number | null;
}

/** Progress: required questions answered, out of required questions, counted on the server from stored answers. */
export interface RequiredProgress {
  readonly answered: number;
  /** 0 where nothing is required: the interface then shows no fraction. */
  readonly required: number;
}

/**
 * Progress over every question, required or optional: the figure a rater is
 * shown. The required count beside it alone decides submission.
 */
export interface QuestionProgress {
  /** Questions answered by the rule, required or optional. */
  readonly answeredCount: number;
  /** Every question, required or optional. 0 only where there is none. */
  readonly questionCount: number;
}

/** Progress within one section of the survey version, for the section scale and for naming where the rater stopped. */
export interface SectionProgress extends RequiredProgress, QuestionProgress {
  readonly sectionId: SectionId;
  /** The section's name as published. */
  readonly name: string;
}

/** Progress on one assignment: the whole, and each section of the survey version in published order. */
export interface AssignmentProgress
  extends RequiredProgress,
    QuestionProgress {
  /** Every section, those with no required question included (`required` is then 0). */
  readonly sections: readonly SectionProgress[];
}

/**
 * One stored answer, as its rater is sent it: exactly one of the three values
 * is set and the other two are `null`. A question that has no answer has no
 * `Answer` at all, never a placeholder.
 */
export interface Answer {
  /** The question, by its identifier in the cycle's survey version. */
  readonly questionId: QuestionId;
  /** A rating: a value of the question's scale. */
  readonly numericValue: number | null;
  /** A comment, exactly as entered. */
  readonly textValue: string | null;
  /** The chosen options of a multiple-choice question; a single choice is a list of one. */
  readonly selectedOptionIds: readonly OptionId[] | null;
}

// ─── The landing page ───────────────────────────────────────────────────────

/** One assignment as its rater is shown it in a list, and after submitting it. */
export interface AssignmentSummary {
  readonly id: AssignmentId;
  readonly cycle: RaterCycle;
  /** The title in the survey version the cycle is bound to, never that of the editable survey. */
  readonly surveyTitle: string;
  readonly ratee: Ratee;
  /** The rater's relationship to the ratee. `SELF` marks the self-assessment. */
  readonly raterGroupType: RaterGroupType;
  readonly anonymity: FeedbackAnonymity;
  readonly status: AssignmentStatus;
  /** Set once, at submission, and never changed; `null` until then. */
  readonly submittedAt: IsoDateTime | null;
  /** When the rater acknowledged the cycle's notice; `null` until then, and answers cannot be saved before. Absent from a backend without the rule. */
  readonly noticeSeenAt?: IsoDateTime | null;
  /**
   * True from the day after the due date in product time, while the cycle is
   * active and the assignment is not submitted. An overdue
   * assignment can still be saved and submitted.
   */
  readonly isOverdue: boolean;
  readonly progress: AssignmentProgress;
}

/** One member of a review session as the landing page shows it. */
export interface ReviewSessionMemberSummary {
  /** The member is identified by its assignment, never by the ratee alone. */
  readonly assignmentId: AssignmentId;
  /** The member's stored position, 1 to 5. It fixes its column and its reviewee colour. */
  readonly position: number;
  readonly ratee: Ratee;
  /** The rater's relationship to this ratee. Never `SELF`. */
  readonly raterGroupType: RaterGroupType;
  readonly anonymity: FeedbackAnonymity;
  readonly status: AssignmentStatus;
  /** Set once, at this member's submission; `null` until then. */
  readonly submittedAt: IsoDateTime | null;
  readonly progress: AssignmentProgress;
}

/** One review session as its rater is shown it on the landing page. */
export interface ReviewSessionSummary {
  readonly id: ReviewSessionId;
  readonly cycle: RaterCycle;
  /** The title in the survey version the cycle is bound to. */
  readonly surveyTitle: string;
  /** Worked out from the members' statuses when the answer is built; never stored. */
  readonly state: ReviewSessionState;
  /** True from the day after the due date in product time, while the cycle is active and any member is not submitted. */
  readonly isOverdue: boolean;
  /** The sum of the members' progress. */
  readonly progress: RequiredProgress & QuestionProgress;
  /** When the latest member was submitted; `null` while none is. Shown once `state` is `SUBMITTED`. */
  readonly lastSubmittedAt: IsoDateTime | null;
  /** When the latest of the members' stored answers was saved; `null` where none is stored. */
  readonly lastSavedAt: IsoDateTime | null;
  /** The two to five members, in the order of their positions. */
  readonly members: readonly ReviewSessionMemberSummary[];
}

/** A landing-page entry for one assignment that is in no review session. */
export interface AssignmentEntry {
  readonly kind: Extract<LandingEntryKind, 'ASSIGNMENT'>;
  readonly assignment: AssignmentSummary;
}

/** A landing-page entry for one review session; its members are not listed as entries of their own. */
export interface ReviewSessionEntry {
  readonly kind: Extract<LandingEntryKind, 'REVIEW_SESSION'>;
  readonly reviewSession: ReviewSessionSummary;
}

/** One entry of a rater's landing page: told apart by `kind`. */
export type LandingEntry = AssignmentEntry | ReviewSessionEntry;

/**
 * The landing page: everything asked of the signed-in person, whole and not
 * paged. `items` are in the order of the rule: entries still to
 * do in active cycles, the one due soonest first; then submitted entries of
 * active cycles, most recently submitted first; then what was submitted in
 * cycles that are now closed, most recently closed first, told apart by
 * `cycle.status`.
 */
export interface LandingPage extends UnpagedList<LandingEntry> {
  /**
   * The calendar date in product time at the moment the server built the answer:
   * the day `isOverdue` was decided by and the day "days left" is counted
   * from, so that the device's clock decides nothing.
   */
  readonly today: DateOnly;
}

// ─── Opening one assignment, and opening a review session ───────────────────

/**
 * One assignment opened by its rater: the summary, the survey version it is
 * answered on, the rater's own stored answers and the save counter. The form is editable
 * while `cycle.status` is `ACTIVE` and `status` is not `SUBMITTED`; a
 * submitted assignment is the read-only view and the source of the
 * confirmation page. An assignment that was not
 * submitted in a cycle that is no longer active is not sent at all: opening
 * it is refused as `ASSIGNMENT_CYCLE_CLOSED`.
 */
export interface AssignmentDetail extends AssignmentSummary {
  /**
   * The assignment's save counter. The form states it with every save and
   * with the submission, and takes the new value from each confirmed save. It is shown to nobody.
   */
  readonly saveCounter: number;
  /** The survey version the cycle is bound to, as published. `survey.title` equals `surveyTitle`. */
  readonly survey: SurveyDefinition;
  /** The stored answers, one for each question that has one; a question without an answer is absent. */
  readonly answers: readonly Answer[];
  /** The survey's pictures as they stand now, for the sections and questions of `survey` only. */
  readonly images: readonly SurveyImageForRater[];
}

/**
 * One member of an opened review session: its summary, its save counter and
 * the rater's own stored answers for it.
 */
export interface ReviewSessionMemberDetail extends ReviewSessionMemberSummary {
  /** This member's save counter, stated for it with every save and submission that names it. */
  readonly saveCounter: number;
  /**
   * The stored answers for this member. Empty for a member that was not
   * submitted in a cycle that is no longer active: what was saved and never
   * submitted is not shown again.
   */
  readonly answers: readonly Answer[];
}

/**
 * A review session opened by its rater: the survey version once, and every
 * member with its answers. A member can be edited while
 * `cycle.status` is `ACTIVE` and its `status` is not `SUBMITTED`; in a cycle
 * that is no longer active the whole form is read-only.
 */
export interface ReviewSessionDetail extends ReviewSessionSummary {
  /** The survey version the cycle is bound to, as published, sent once for all the members. */
  readonly survey: SurveyDefinition;
  /** The two to five members, in the order of their positions, each with its answers. */
  readonly members: readonly ReviewSessionMemberDetail[];
  /** The survey's pictures as they stand now, for the sections and questions of `survey` only. */
  readonly images: readonly SurveyImageForRater[];
}

// ─── Saving ─────────────────────────────────────────────────────────────────

/**
 * The new answer to one question, as a save states it: the value now on the
 * form, or that there is now none. Exactly one value is sent for an answer;
 * all three `null` state that the question has no answer, and the stored
 * answer, if any, is removed. A comment that is empty or only
 * white space, and an empty list of options, also state no answer. Every field is sent in every item.
 */
export interface AnswerChange {
  readonly questionId: QuestionId;
  readonly numericValue: number | null;
  readonly textValue: string | null;
  readonly selectedOptionIds: readonly OptionId[] | null;
}

/**
 * A save of answers to one assignment: only the answers changed since the
 * form's last confirmed save. The server changes those and
 * leaves every other stored answer as it is.
 */
export interface SaveAnswersRequest {
  /** The save counter the form last received for the assignment. */
  readonly saveCounter: number;
  /** From 1 to `MAX_ANSWERS_PER_SAVE` items, each question at most once. */
  readonly answers: readonly AnswerChange[];
}

/** One answer of a save that was refused and not stored, by its question, with the reason and never its content. */
export interface RefusedAnswer {
  readonly questionId: QuestionId;
  readonly reason: AnswerRefusalReason;
}

/**
 * What a save of one assignment did. The answers that
 * passed their checks were stored together; the refused ones are listed and
 * were not, and nothing need be sent again for the others.
 */
export interface SaveAnswersResult {
  /** The time at which the save was stored; `null` where every answer was refused and nothing was. */
  readonly savedAt: IsoDateTime | null;
  /** The assignment's status after the save: `IN_PROGRESS` once an answer has been stored. */
  readonly status: AssignmentStatus;
  /** The assignment's save counter after the save: the value to state with the next save or with the submission. */
  readonly saveCounter: number;
  /** Empty where every answer was stored. */
  readonly refused: readonly RefusedAnswer[];
}

/** The changed answers for one member, in a save of a review session. */
export interface MemberAnswerChanges {
  /** A member of the review session named in the address. */
  readonly assignmentId: AssignmentId;
  /** The save counter the form last received for this member. */
  readonly saveCounter: number;
  /** From 1 to `MAX_ANSWERS_PER_SAVE` items, each question at most once for this member. */
  readonly answers: readonly AnswerChange[];
}

/**
 * A save of a review session: every answer changed since the last confirmed
 * save, for all the ratees together, in one request.
 */
export interface SaveReviewSessionAnswersRequest {
  /** From 1 to `REVIEW_SESSION_MAX_MEMBERS` members, each named at most once. */
  readonly members: readonly MemberAnswerChanges[];
}

/** One answer of a save of a review session that was refused and not stored, by member and question. */
export interface RefusedMemberAnswer {
  readonly assignmentId: AssignmentId;
  readonly questionId: QuestionId;
  /** Why this answer was refused, or why every answer for its member was. */
  readonly reason: AnswerRefusalReason | MemberRefusalReason;
}

/** One member named in a save of a review session, as it stands after the save. */
export interface SavedMember {
  readonly assignmentId: AssignmentId;
  /** `IN_PROGRESS` once an answer has been stored for it; `SUBMITTED` where it was found submitted. */
  readonly status: AssignmentStatus;
  /** This member's stored save counter after the save. For a member refused as out of date it is ahead of the value stated. */
  readonly saveCounter: number;
}

/**
 * What a save of a review session did. Every
 * answer that passed was stored in one indivisible step; the refused ones are
 * listed with their reasons, and no second request is needed for the rest.
 */
export interface SaveReviewSessionAnswersResult {
  /** The time at which the save was stored; `null` where every answer was refused and nothing was. */
  readonly savedAt: IsoDateTime | null;
  /** One for each member the request named, in the order of the request. */
  readonly members: readonly SavedMember[];
  /** Empty where every answer was stored. */
  readonly refused: readonly RefusedMemberAnswer[];
}

// ─── Submitting ─────────────────────────────────────────────────────────────

/** The submission of one assignment. It has no answers: the form saves first and submits what is stored. */
export interface SubmitAssignmentRequest {
  /** The save counter the form last received for the assignment. */
  readonly saveCounter: number;
}

/**
 * The confirmation of a submission: the assignment as it now
 * stands, with whom the feedback is for, the cycle's name, the survey's
 * title, the rater group and the time of submission.
 */
export interface SubmitAssignmentResult {
  /** The assignment, now `SUBMITTED`, with its `submittedAt`. */
  readonly assignment: AssignmentSummary;
  /**
   * True where the assignment had been submitted before this request: nothing
   * was changed and `submittedAt` is the original time. Not a refusal.
   */
  readonly wasAlreadySubmitted: boolean;
}

/** One member named in a submission, with the save counter the form last received for it. */
export interface MemberSaveCounter {
  readonly assignmentId: AssignmentId;
  readonly saveCounter: number;
}

/**
 * "Submit feedback": the submission of every member of a review session that
 * is not yet submitted, together or not at all.
 */
export interface SubmitReviewSessionRequest {
  /**
   * Every member the form holds as not yet submitted, each at most once. A
   * member that is not yet submitted and is not named here is treated as out
   * of date.
   */
  readonly members: readonly MemberSaveCounter[];
}

/** "Submit for one reviewee": the submission of the one member named in the address. */
export interface SubmitReviewSessionMemberRequest {
  /** The save counter the form last received for that member. */
  readonly saveCounter: number;
}

/** One member a submission named, as submitted. */
export interface MemberSubmission {
  readonly assignmentId: AssignmentId;
  /** The time of this member's submission; the original time where it had been submitted before. */
  readonly submittedAt: IsoDateTime;
  /** True where the member had been submitted before this request: nothing was changed. Not a refusal. */
  readonly wasAlreadySubmitted: boolean;
}

/** What a submission through a review session did, for one member or for all. */
export interface SubmitReviewSessionResult {
  /** The state of the review session after the submission: `PARTLY_SUBMITTED`, or `SUBMITTED` when it is complete. */
  readonly state: ReviewSessionState;
  /** One for each member the request named, in the order of their positions. */
  readonly submissions: readonly MemberSubmission[];
}

// ─── Error codes, given on both paths ──────────────────────

/**
 * The refusals of a rater's operations that the platform's codes do not tell
 * apart: those of the rule, which the operations on a review session
 * give for the same facts. The set is closed. Three refusals of
 * that rule have no code here. An assignment or a review session that does
 * not exist, is not the caller's or belongs to a draft cycle is the
 * platform's `NOT_FOUND`, the same answer for all three. An answer that is not valid in a save is not a refusal of the
 * request: it is an `AnswerRefusalReason` inside the success. A survey
 * version that cannot be read is the `SURVEY_VERSION_UNREADABLE`, declared
 * in survey.ts for every feature that reads a version.
 */
export const RSP_ERROR_CODES = [
  /** The cycle is closed or archived: nothing more can be saved or submitted, and an assignment that was not submitted cannot be opened. */
  'ASSIGNMENT_CYCLE_CLOSED',
  /** A save to one assignment that is already submitted. Nothing was stored. */
  'ASSIGNMENT_ALREADY_SUBMITTED',
  /** A save to one assignment, or a submission, states a save counter that is behind the stored one. Nothing was stored or submitted. */
  'ASSIGNMENT_OUT_OF_DATE',
  /** At submission, a stored answer does not fit the survey version. Nothing was submitted. */
  'ASSIGNMENT_ANSWERS_NOT_VALID',
  /** At the submission of one assignment, or of one member of a review session, a required question has no answer. Nothing was submitted. */
  'ASSIGNMENT_ANSWERS_NEEDED',
] as const;
export type RspErrorCode = (typeof RSP_ERROR_CODES)[number];
export function isRspErrorCode(value: unknown): value is RspErrorCode {
  return (
    typeof value === 'string' &&
    (RSP_ERROR_CODES as readonly string[]).includes(value)
  );
}

/** The one HTTP status each code is answered with: each contradicts the state of a record. */
export const RSP_ERROR_STATUS: Readonly<Record<RspErrorCode, number>> = {
  ASSIGNMENT_CYCLE_CLOSED: 409,
  ASSIGNMENT_ALREADY_SUBMITTED: 409,
  ASSIGNMENT_OUT_OF_DATE: 409,
  ASSIGNMENT_ANSWERS_NOT_VALID: 409,
  ASSIGNMENT_ANSWERS_NEEDED: 409,
};

/** One stored answer found not valid at submission, by assignment and question, with the reason and never its content. */
export interface InvalidStoredAnswer {
  readonly assignmentId: AssignmentId;
  readonly questionId: QuestionId;
  readonly reason: AnswerRefusalReason;
}

/** The required questions of one assignment that have no answer, in the published order of the survey version. */
export interface MissingAnswers {
  readonly assignmentId: AssignmentId;
  readonly questionIds: readonly QuestionId[];
}

/** Details of `ASSIGNMENT_OUT_OF_DATE`: the assignments whose stated save counter is behind. Always present. */
export interface AssignmentOutOfDateDetails {
  readonly assignmentIds: readonly AssignmentId[];
}

/** Details of `ASSIGNMENT_ANSWERS_NOT_VALID`: every stored answer at fault. Always present. */
export interface AssignmentAnswersNotValidDetails {
  readonly answers: readonly InvalidStoredAnswer[];
}

/** Details of `ASSIGNMENT_ANSWERS_NEEDED`: the one assignment, with its unanswered required questions. Always present. */
export interface AssignmentAnswersNeededDetails {
  readonly assignment: MissingAnswers;
}

/** The details each code carries; `undefined` where it carries none. */
export interface RspErrorDetails {
  readonly ASSIGNMENT_CYCLE_CLOSED: undefined;
  readonly ASSIGNMENT_ALREADY_SUBMITTED: undefined;
  readonly ASSIGNMENT_OUT_OF_DATE: AssignmentOutOfDateDetails;
  readonly ASSIGNMENT_ANSWERS_NOT_VALID: AssignmentAnswersNotValidDetails;
  readonly ASSIGNMENT_ANSWERS_NEEDED: AssignmentAnswersNeededDetails;
}

/**
 * The error of any refusal of the rule. The failures of an operation
 * on one assignment are `FailureEnvelope<PlatformError | RspError | SvyError>`,
 * where of the codes only `SURVEY_VERSION_UNREADABLE` is ever given.
 */
export type RspError = ErrorBodies<RspErrorCode, RspErrorDetails>;

// ─── Error codes of the rater's side of review sessions ──────

/**
 * The refusals of the rule that only an operation on a review session
 * gives and that no code or of the platform tells apart. The set is
 * closed. The other reasons of that rule are answered with a code
 * (`RSP_ERROR_CODES`), with the platform's `NOT_FOUND` or `VALIDATION_FAILED`,
 * with the `SURVEY_VERSION_UNREADABLE`, or inside the success of a save
 * (`MemberRefusalReason`, `AnswerRefusalReason`). The administrator's reasons
 * are `MRV_ADMIN_ERROR_CODES` in grouping.ts. The two halves share no
 * code; `ERROR_CODES_BY_FEATURE.MRV` in index.ts joins them.
 */
export const MRV_RATER_ERROR_CODES = [
  /** A save or a submission names an assignment that is not a member of the review session. Nothing was stored or submitted. */
  'ASSIGNMENT_NOT_IN_REVIEW_SESSION',
  /** "Submit feedback" while a member not yet submitted lacks a required answer. Nobody was submitted. */
  'REVIEW_SESSION_NOT_COMPLETE',
] as const;
export type MrvRaterErrorCode = (typeof MRV_RATER_ERROR_CODES)[number];
export function isMrvRaterErrorCode(
  value: unknown,
): value is MrvRaterErrorCode {
  return (
    typeof value === 'string' &&
    (MRV_RATER_ERROR_CODES as readonly string[]).includes(value)
  );
}

/**
 * The one HTTP status each of these codes is answered with. A request that
 * names an assignment outside the review session is itself at fault, which a
 * correct form never is; an incomplete review session is a matter of state.
 */
export const MRV_RATER_ERROR_STATUS: Readonly<
  Record<MrvRaterErrorCode, number>
> = {
  ASSIGNMENT_NOT_IN_REVIEW_SESSION: 400,
  REVIEW_SESSION_NOT_COMPLETE: 409,
};

/** Details of `REVIEW_SESSION_NOT_COMPLETE`: each member not yet submitted that is not complete, with what it lacks. Always present. */
export interface ReviewSessionNotCompleteDetails {
  readonly assignments: readonly MissingAnswers[];
}

/** The details each of these codes carries; `undefined` where it carries none. */
export interface MrvRaterErrorDetails {
  /** None: the answer is the same whether or not the assignment exists, so it discloses nothing. */
  readonly ASSIGNMENT_NOT_IN_REVIEW_SESSION: undefined;
  readonly REVIEW_SESSION_NOT_COMPLETE: ReviewSessionNotCompleteDetails;
}

/**
 * The error of any refusal only a review session's operations give. The
 * failures of such an operation are
 * `FailureEnvelope<PlatformError | RspError | MrvRaterError | SvyError>`.
 */
export type MrvRaterError = ErrorBodies<
  MrvRaterErrorCode,
  MrvRaterErrorDetails
>;
