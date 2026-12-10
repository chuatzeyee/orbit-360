/**
 * Orbit 360 wire contract: survey authoring (the survey authoring feature, feature code
 * `SVY`).
 *
 * Fifteen operations, all administrative and all limited to HR administrators
 * and super administrators: the survey list and one survey,
 * creating a survey, the save of a whole draft, deleting a first draft,
 * publishing, starting and discarding a new draft, archiving and restoring,
 * and the survey versions: the history of one survey, the versions on offer
 * for new cycles, one version in full, and withdrawing a version from the
 * offer or returning it. The route table, with who may call each operation and
 * what it can be refused with, is in
 * the survey route notes.
 *
 * `SurveyDefinition` is declared here once and is read by answering, review sessions and reporting.
 * It is the frozen document a survey version holds,
 * and it is also the form in which a draft is read, so that the wizard, the
 * preview and the response form draw one shape.
 *
 * Not here, by design:
 *   - any position or number of a section, a question or an option. The order
 *     of a list is the order raters see, in a request and in an answer alike;
 *     a number shown on screen is the position in the list;
 *   - any field for conditional logic, content blocks, rich text, a question
 *     bank, a file-upload question or per-question configuration. They are
 *     deferred and leave nothing behind;
 *   - separate operations for one section, one question or one option. The
 *     draft is saved as a whole or not at all;
 *   - an operation for the preview. A preview is drawn from a survey or a
 *     version that has been read, and stores nothing;
 *   - any operation that alters or deletes a survey version;
 *   - any answer or result. A survey is what is asked, never what was said.
 *     The only people these types name are administrators, to administrators.
 */

import type { SurveyImageNotAcceptedDetails } from './survey-image';
import type {
  ErrorBodies,
  FieldError,
  IsoDateTime,
  OptionId,
  Page,
  PageRequest,
  PersonRef,
  QuestionId,
  SearchRequest,
  SectionId,
  SortRequest,
  SurveyId,
  SurveyVersionId,
} from './common';
import type {
  QuestionType,
  RatingDisplay,
  SurveyDisplayMode,
  SurveyStatus,
} from './enums';

// ─── A reason set carried in an error's details ──

/**
 * Why a draft cannot be published: the checks of the rule that are not
 * met, carried in the details of `SURVEY_NOT_COMPLETE`.
 * `ITEM_NOT_VALID`: an item of the stored draft breaks the rules.
 * `NO_SECTION`: the draft has no section. `SECTION_WITHOUT_QUESTION`: at least
 * one section has no question. A reason set, not a stored enumeration: it
 * stays in this file with the error codes it explains.
 */
export const SURVEY_NOT_COMPLETE_REASONS = [
  'ITEM_NOT_VALID',
  'NO_SECTION',
  'SECTION_WITHOUT_QUESTION',
] as const;
export type SurveyNotCompleteReason =
  (typeof SURVEY_NOT_COMPLETE_REASONS)[number];
export function isSurveyNotCompleteReason(
  value: unknown,
): value is SurveyNotCompleteReason {
  return (
    typeof value === 'string' &&
    (SURVEY_NOT_COMPLETE_REASONS as readonly string[]).includes(value)
  );
}

// ─── Limits both applications apply ───────────────────

/**
 * The limits on a survey's content. Lengths are counted in characters after
 * surrounding spaces are removed; text made only of spaces counts as empty.
 * The API enforces every one on each create and save and the
 * wizard applies the same numbers before anything is sent. They
 * are working figures (assumption 1): a change is made here and nowhere
 * else.
 */
export const SURVEY_LIMITS = {
  /** Survey title: required, 1 to this many characters. */
  titleMaxLength: 500,
  /** Survey description: optional, up to this many characters. */
  descriptionMaxLength: 2000,
  /** Sections in one survey, at most. */
  maxSections: 20,
  /** Questions in one survey, at most, across all its sections. */
  maxQuestions: 150,
  /** Section name: required, 1 to this many characters. */
  sectionNameMaxLength: 500,
  /** Section description: optional, up to this many characters. */
  sectionDescriptionMaxLength: 2000,
  /** Question title: required, 1 to this many characters. */
  questionTitleMaxLength: 500,
  /** Question text: required, 1 to this many characters. */
  questionTextMaxLength: 2000,
  /** Self-assessment wording: optional, up to this many characters. */
  selfTextMaxLength: 2000,
  /** Question category: required, 1 to this many characters. */
  categoryMaxLength: 100,
  /** Label for one end of a rating scale: optional, up to this many characters. */
  scaleLabelMaxLength: 100,
  /** The lowest value of a rating scale is a whole number from this ... */
  scaleMinLowest: 0,
  /** ... to this. */
  scaleMinHighest: 9,
  /** The highest value of a rating scale is a whole number above the lowest and no greater than this. */
  scaleMaxHighest: 10,
  /** The step of a rating scale is a whole number of at least this, dividing the range exactly. */
  scaleStepLowest: 1,
  /** With the rating display `STARS`, the lowest value must be this ... */
  starsScaleMin: 1,
  /** ... and the step must be this, because no stars cannot be told from no answer. */
  starsScaleStep: 1,
  /** Options in one multiple-choice question, at least. */
  minOptions: 2,
  /** Options in one multiple-choice question, at most. */
  maxOptions: 10,
  /** Option text: required, 1 to this many characters, and unlike every other option of its question. */
  optionTextMaxLength: 200,
} as const;

/** The display mode a survey is created with where the request names none. A save never applies it. */
export const DEFAULT_SURVEY_DISPLAY_MODE: SurveyDisplayMode = 'SEQUENTIAL';

// ─── What a survey asks: one shape for a draft and for a frozen copy ────────

/**
 * Rating scale: the range of a rating question. All three
 * numbers are whole. The values a rater can give are `min`, then each `step`
 * above it, up to `max`: between 2 and 11 values. Two scales are the same
 * scale when `min`, `max` and `step` are equal (reporting finds a version's main
 * scale so).
 */
export interface RatingScale {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** The label of the lowest value, or `null` where the author gave none. */
  readonly minLabel: string | null;
  /** The label of the highest value, or `null` where the author gave none. */
  readonly maxLabel: string | null;
}

/**
 * Option: one of the choices of a multiple-choice question. An answer names
 * it by `id`, which the server gave it when it was first saved and
 * which no other item of the survey ever has.
 */
export interface QuestionOption {
  readonly id: OptionId;
  readonly text: string;
}

/** What every question has, whatever its type. A part of the three question types; never sent by itself. */
export interface SurveyQuestionBase {
  /** Stays with the question through every edit, reordering, version and new draft. Answers and results refer to it. */
  readonly id: QuestionId;
  /** Question title: the short name used in lists and reports. */
  readonly title: string;
  /** Question text: the wording shown to a rater answering about someone else. */
  readonly text: string;
  /** Self-assessment wording, or `null`: `text` is then shown for a self-assessment as well. */
  readonly selfText: string | null;
  /** Question category: a label and nothing more, in the spelling the survey keeps. Never empty. */
  readonly category: string;
  /** Whether the question must be answered before an assignment can be submitted. */
  readonly isRequired: boolean;
}

/** Rating question: answered with a number on its rating scale. */
export interface RatingQuestion extends SurveyQuestionBase {
  readonly type: Extract<QuestionType, 'RATING'>;
  readonly scale: RatingScale;
  /** How the scale is presented. The author chooses it for each question. */
  readonly ratingDisplay: RatingDisplay;
}

/** Text question: answered in the rater's own words. It has no setting of its own. */
export interface TextQuestion extends SurveyQuestionBase {
  readonly type: Extract<QuestionType, 'TEXT'>;
}

/** Multiple-choice question: answered by choosing one option or, if the author allows, several. */
export interface MultipleChoiceQuestion extends SurveyQuestionBase {
  readonly type: Extract<QuestionType, 'MCQ'>;
  /** Whether a rater may choose several options. Where false, at most one. */
  readonly allowsMultiple: boolean;
  /** The options, in the order raters see them. A saved question has 2 to 10. */
  readonly options: readonly QuestionOption[];
}

/**
 * Question: one thing asked of the rater. `type` tells the three apart, and
 * each holds the settings of its own type and none of another's, so a change
 * of type leaves nothing of the old type behind.
 */
export type SurveyQuestion =
  | RatingQuestion
  | TextQuestion
  | MultipleChoiceQuestion;

/** Section: a named group of questions, with an optional description. Its place in `sections` is its position. */
export interface SurveySection {
  /** Stays with the section through every edit, reordering, version and new draft. */
  readonly id: SectionId;
  readonly name: string;
  readonly description: string | null;
  /** The questions, in the order raters see them. A draft's section may have none; a version's never has. */
  readonly questions: readonly SurveyQuestion[];
}

/**
 * What a survey asks: its title, description and display mode and every
 * section, question and option, in order, each with its identifier. This is
 * the whole of the frozen document a survey version holds and the whole of
 * what its checksum covers, and it
 * is the form in which a draft is read. A draft may be unfinished, with no
 * section or with a section that has no question; a version is always
 * complete. It names no person and holds no answer, so answering,
 * review sessions and reporting may send it to a rater or a reader of a report as it is.
 */
export interface SurveyDefinition {
  readonly title: string;
  readonly description: string | null;
  readonly displayMode: SurveyDisplayMode;
  /** The sections, in the order raters see them. */
  readonly sections: readonly SurveySection[];
}

// ─── The survey, as an administrator is sent it ─────────────────────────────

// An administrator named by a survey or a survey version (who last changed
// it, published it or withdrew it) is the shared `PersonRef` of common.ts:
// their identifier and display name, and nothing else of their account. Such a field is sent to administrators only (section 7).

/**
 * The few fields by which a response names a survey version: its identifier,
 * the survey's title as frozen in it, and its number. It names no person, so
 * another feature may send it to any reader.
 */
export interface SurveyVersionRef {
  readonly id: SurveyVersionId;
  /** The title as frozen in the version, which a later draft may have changed. */
  readonly title: string;
  /** From 1, rising by 1 with each publication of the survey, never reused. */
  readonly versionNumber: number;
}

/**
 * One row of the survey list: what the list shows, and what an
 * action chosen from a row must state. Also the answer to archiving and
 * restoring, which change nothing else about a survey.
 */
export interface SurveySummary {
  readonly id: SurveyId;
  /** The title of the draft where the survey has one; otherwise that of its latest version. */
  readonly title: string;
  readonly status: SurveyStatus;
  /**
   * Whether the survey has a draft that can be edited. Always true for
   * `DRAFT`, which is its own first draft, and always false for `ARCHIVED`.
   * For `PUBLISHED` it is the second fact of an earlier decision: true is shown as
   * "Draft in progress" beneath the state.
   */
  readonly hasDraft: boolean;
  /** The number of the survey's latest version; `null` for a survey never published. */
  readonly latestVersionNumber: number | null;
  /** Sections of the draft where the survey has one; otherwise of its latest version. */
  readonly sectionCount: number;
  /** Questions, across all sections, counted on the same content as `sectionCount`. */
  readonly questionCount: number;
  /**
   * The edit counter: a whole number that advances by one
   * with every accepted change. Every request that changes the survey states
   * the value last loaded. It is not a version number and is never shown.
   */
  readonly editCounter: number;
  /** Who made the latest accepted change. */
  readonly updatedBy: PersonRef;
  /** When. The list is ordered by it, newest first, unless asked otherwise. */
  readonly updatedAt: IsoDateTime;
}

/**
 * One page of the survey list: the shared page, and the one further figure
 * the line under the list's title needs ("7 surveys. 2 are drafts.";). `total` is the first figure.
 */
export interface SurveyListPage extends Page<SurveySummary> {
  /** How many of the `total` surveys that match the filters are in the state `DRAFT`, across all pages. */
  readonly draftTotal: number;
}

/**
 * One survey in full: the answer to reading a
 * survey, to creating one, to a save, and to starting or discarding a new
 * draft. The same for every administrator: a survey is not private to its
 * author.
 */
export interface SurveyDetail {
  readonly id: SurveyId;
  readonly status: SurveyStatus;
  /** As in `SurveySummary`. Where false, `definition` cannot be edited and the survey opens read-only. */
  readonly hasDraft: boolean;
  /** As in `SurveySummary`. The value to state with the next change. */
  readonly editCounter: number;
  /** The survey's latest version; `null` for a survey never published. A new draft began identical to it. */
  readonly latestVersion: SurveyVersionRef | null;
  /**
   * True when the survey has a new draft whose content is identical to its
   * latest version, so that publishing it would be refused as
   * `SURVEY_DRAFT_UNCHANGED`: the fourth publishing check of
   * False in every other case, a first draft and a survey with no
   * draft included.
   */
  readonly isDraftUnchanged: boolean;
  /**
   * The content. Where `hasDraft` is true it is the stored draft, complete
   * or not. Otherwise it is the frozen copy of the latest version, exactly
   * as published.
   */
  readonly definition: SurveyDefinition;
  /** Who made the latest accepted change. Quoted when a later change is refused as `SURVEY_CHANGED`. */
  readonly updatedBy: PersonRef;
  /** When. After a save it is the time the wizard shows as "Saved at". */
  readonly updatedAt: IsoDateTime;
}

// ─── Survey versions ────────────────────────────────────────────────────────

/**
 * Whether a survey version is on offer for new cycles and, if it is not, why. The two reasons can both hold. It is a fact
 * kept beside the frozen copy, never part of it or of the checksum. Cycles reads
 * it to refuse or warn about a version that is not on offer.
 */
export interface SurveyVersionOffer {
  /** True exactly when the survey is not archived and the version is not withdrawn. */
  readonly isOnOffer: boolean;
  /** The survey is `ARCHIVED`: none of its versions is on offer. */
  readonly isSurveyArchived: boolean;
  /** This version has been withdrawn from the offer. It can still be read, and cycles bound to it keep it. */
  readonly isWithdrawn: boolean;
}

/** One row of the version history of a survey. */
export interface SurveyVersionSummary {
  readonly id: SurveyVersionId;
  readonly versionNumber: number;
  readonly publishedBy: PersonRef;
  readonly publishedAt: IsoDateTime;
  /** Sections in the frozen copy. */
  readonly sectionCount: number;
  /** Questions in the frozen copy, across all sections. */
  readonly questionCount: number;
  /** Whether the version has been withdrawn from the offer for new cycles. */
  readonly isWithdrawn: boolean;
  /** Who withdrew it. A value exactly when `isWithdrawn` is true; otherwise `null`. */
  readonly withdrawnBy: PersonRef | null;
  /** When it was withdrawn. A value exactly when `isWithdrawn` is true; otherwise `null`. */
  readonly withdrawnAt: IsoDateTime | null;
}

/**
 * One row of the list of versions on offer for new cycles: what
 * the cycle form shows for each choice, and no more. A version is in
 * the list exactly when its survey is `PUBLISHED`, with or without a draft in
 * progress, and the version is not withdrawn.
 */
export interface OfferedSurveyVersionSummary extends SurveyVersionRef {
  readonly publishedAt: IsoDateTime;
}

/**
 * One survey version in full: the answer to reading
 * a version, and to the publication that created it. For
 * administrators: it names who published and who withdrew. A feature that
 * sends a version to a rater sends `definition` and a `SurveyVersionRef`,
 * never this type.
 */
export interface SurveyVersionDetail {
  readonly id: SurveyVersionId;
  readonly surveyId: SurveyId;
  readonly versionNumber: number;
  /**
   * SHA-256 of the canonical serialisation of the whole `definition`, as 64
   * hexadecimal characters in lower case. A difference in any section,
   * question or option gives a different value. The server has
   * compared it with the frozen copy before sending this answer.
   */
  readonly checksum: string;
  readonly publishedBy: PersonRef;
  readonly publishedAt: IsoDateTime;
  readonly offer: SurveyVersionOffer;
  /** Who withdrew the version. A value exactly when `offer.isWithdrawn` is true; otherwise `null`. */
  readonly withdrawnBy: PersonRef | null;
  /** When it was withdrawn. A value exactly when `offer.isWithdrawn` is true; otherwise `null`. */
  readonly withdrawnAt: IsoDateTime | null;
  /**
   * The edit counter of the version's survey at the moment of this answer:
   * the value to state when withdrawing or returning the version, which are
   * changes to the survey.
   */
  readonly surveyEditCounter: number;
  /** The frozen copy, complete and exactly as published. */
  readonly definition: SurveyDefinition;
}

/**
 * What withdrawing a version from the offer, or returning it, answers with:
 * the version's row as it now stands and the survey's, whose edit counter has
 * advanced. The frozen copy is not sent again: nothing in it has changed.
 */
export interface SurveyVersionOfferResult {
  readonly survey: SurveySummary;
  readonly version: SurveyVersionSummary;
}

// ─── The survey list: its parameters ────────────────────────────────────────

/**
 * The fields the survey list may be sorted by.
 * `title` is compared without regard to letter case. Without `sort` the list
 * is ordered by `updatedAt`, newest first.
 */
export const SURVEY_SORT_FIELDS = ['title', 'updatedAt'] as const;
export type SurveySortField = (typeof SURVEY_SORT_FIELDS)[number];

/**
 * The query parameters of the survey list: `GET /api/v1/surveys`.
 * `search` matches part of a title, without regard to letter case.
 */
export interface SurveyListRequest
  extends PageRequest,
    SortRequest<SurveySortField>,
    SearchRequest {
  /** Only surveys in this state. `ARCHIVED` lists the archived surveys whatever `includeArchived` says. */
  readonly status?: SurveyStatus;
  /** Whether archived surveys are listed among the others. They are left out unless this is `true`. */
  readonly includeArchived?: boolean;
}

// ─── Creating a survey and saving a draft ───────────────────────────────────

/**
 * The body of `POST /api/v1/surveys`: the details of a new survey.
 * The survey is created as a first draft with no section.
 * No identifier, state or author is sent: the server decides them.
 */
export interface CreateSurveyRequest {
  /** 1 to 500 characters once surrounding spaces are removed; unlike the title of any other survey, whatever the letter case. */
  readonly title: string;
  /** Up to 2,000 characters. Left out or `null`: the survey has no description. */
  readonly description?: string | null;
  /** Left out: `DEFAULT_SURVEY_DISPLAY_MODE`. */
  readonly displayMode?: SurveyDisplayMode;
}

/**
 * An option as a save sends it. `id` is the identifier the server gave the
 * option, sent back unchanged; it is left out for an option not yet saved,
 * which the server then gives one. Any other value is refused.
 */
export interface OptionToSave {
  readonly id?: OptionId;
  readonly text: string;
}

/** What a save sends for every question, whatever its type. A part of the three types below. */
export interface QuestionToSaveBase {
  /** The question's identifier, sent back unchanged; left out for a question not yet saved, a duplicate included. */
  readonly id?: QuestionId;
  readonly title: string;
  readonly text: string;
  /** `null`: no self-assessment wording. */
  readonly selfText: string | null;
  readonly category: string;
  readonly isRequired: boolean;
}

/** A rating question as a save sends it. */
export interface RatingQuestionToSave extends QuestionToSaveBase {
  readonly type: Extract<QuestionType, 'RATING'>;
  readonly scale: RatingScale;
  readonly ratingDisplay: RatingDisplay;
}

/** A text question as a save sends it. */
export interface TextQuestionToSave extends QuestionToSaveBase {
  readonly type: Extract<QuestionType, 'TEXT'>;
}

/** A multiple-choice question as a save sends it. */
export interface MultipleChoiceQuestionToSave extends QuestionToSaveBase {
  readonly type: Extract<QuestionType, 'MCQ'>;
  readonly allowsMultiple: boolean;
  /** 2 to 10 options, in the order raters are to see them. */
  readonly options: readonly OptionToSave[];
}

/**
 * A question as a save sends it. A question whose `type` differs from the
 * stored one keeps its identifier and takes the settings sent with the new
 * type; the settings of the old type, its options included, are gone.
 */
export type QuestionToSave =
  | RatingQuestionToSave
  | TextQuestionToSave
  | MultipleChoiceQuestionToSave;

/** A section as a save sends it, with its questions in the order raters are to see them. */
export interface SectionToSave {
  /** The section's identifier, sent back unchanged; left out for a section not yet saved. */
  readonly id?: SectionId;
  readonly name: string;
  /** `null`: no description. */
  readonly description: string | null;
  readonly questions: readonly QuestionToSave[];
}

/**
 * The body of `PUT /api/v1/surveys/:surveyId/draft`: the whole draft.
 * It replaces the stored draft: an item that is
 * not sent is removed, the order sent is the order stored, and every field is
 * sent, so that nothing falls back to a default. It is stored
 * completely or not at all. The one request body that may be up to 2 MB.
 */
export interface SaveSurveyDraftRequest {
  /** The edit counter last loaded. */
  readonly editCounter: number;
  readonly title: string;
  /** `null`: no description. */
  readonly description: string | null;
  readonly displayMode: SurveyDisplayMode;
  /** At most 20 sections holding at most 150 questions between them. May be empty: a draft need not be complete to be saved. */
  readonly sections: readonly SectionToSave[];
}

// ─── Transitions: every other change to a survey ────────────────────────────

/**
 * The body of every transition of the rule that sends nothing but the
 * edit counter: publishing, starting a new draft, discarding a draft,
 * archiving, restoring, and withdrawing a version from the offer or returning
 * it. The survey or the version is named in the address. For a version the
 * counter is its survey's.
 */
export interface SurveyTransitionRequest {
  /** The edit counter last loaded. */
  readonly editCounter: number;
}

/**
 * The one query parameter of `DELETE /api/v1/surveys/:surveyId`.
 * A deletion is sent without a body, so the edit counter
 * travels in the query string, as a whole number written in digits.
 */
export interface DeleteSurveyRequest {
  /** The edit counter last loaded. */
  readonly editCounter: number;
}

// ─── Error codes ───────────────────────────────────────────

/**
 * The refusals of this feature that the platform's codes do not tell apart:
 * the seven of the rule. The set is closed. An operation of another
 * feature that reads a survey version may also answer with
 * `SURVEY_VERSION_UNREADABLE`.
 */
export const SVY_ERROR_CODES = [
  /** Another survey already has this title, whatever the letter case or surrounding spaces. */
  'SURVEY_TITLE_TAKEN',
  /** The content of a survey that has no draft to edit is being changed: it is `PUBLISHED` with no draft in progress, or `ARCHIVED`. */
  'SURVEY_NO_DRAFT',
  /** A transition of the rule whose guard on the state, the draft in progress or the versions is not met. */
  'SURVEY_TRANSITION_NOT_ALLOWED',
  /** Publishing a draft that fails a check of the rule. */
  'SURVEY_NOT_COMPLETE',
  /** Publishing a new draft that is identical to the survey's latest version. */
  'SURVEY_DRAFT_UNCHANGED',
  /** The survey has been changed by someone since the edit counter stated was loaded. */
  'SURVEY_CHANGED',
  /** A stored survey version is not well-formed, or no longer gives its recorded checksum. */
  'SURVEY_VERSION_UNREADABLE',
  /** A picture's file is refused: its type by content, its size, or the item is full. Details: `SurveyImageNotAcceptedDetails`. */
  'SURVEY_IMAGE_NOT_ACCEPTED',
  /** A picture names a section or question that is in neither the survey's draft nor any of its versions. */
  'SURVEY_IMAGE_ITEM_UNKNOWN',
  /** A reorder that does not name exactly the item's pictures as they stand. */
  'SURVEY_IMAGE_ORDER_OUT_OF_DATE',
] as const;
export type SvyErrorCode = (typeof SVY_ERROR_CODES)[number];
export function isSvyErrorCode(value: unknown): value is SvyErrorCode {
  return (
    typeof value === 'string' &&
    (SVY_ERROR_CODES as readonly string[]).includes(value)
  );
}

/**
 * The one HTTP status each code is answered with. `SURVEY_VERSION_UNREADABLE`
 * is a failure of the service, not a refusal of the request (
 * "Failure, own code"), and so is 500.
 */
export const SVY_ERROR_STATUS: Readonly<Record<SvyErrorCode, number>> = {
  SURVEY_TITLE_TAKEN: 409,
  SURVEY_NO_DRAFT: 409,
  SURVEY_TRANSITION_NOT_ALLOWED: 409,
  SURVEY_NOT_COMPLETE: 409,
  SURVEY_DRAFT_UNCHANGED: 409,
  SURVEY_CHANGED: 409,
  SURVEY_VERSION_UNREADABLE: 500,
  SURVEY_IMAGE_NOT_ACCEPTED: 422,
  SURVEY_IMAGE_ITEM_UNKNOWN: 422,
  SURVEY_IMAGE_ORDER_OUT_OF_DATE: 409,
};

/** Details of `SURVEY_NO_DRAFT`: the state the survey is in, so that the interface can say what is needed instead. */
export interface SurveyNoDraftDetails {
  /** `PUBLISHED`: a new draft is needed. `ARCHIVED`: the survey must first be restored. */
  readonly status: SurveyStatus;
}

/**
 * Details of `SURVEY_TRANSITION_NOT_ALLOWED`: where the survey stands, from
 * which the interface says why the action is refused and what can be done
 * instead. Always present.
 */
export interface SurveyTransitionNotAllowedDetails {
  readonly status: SurveyStatus;
  readonly hasDraft: boolean;
  /** `null` for a survey never published. */
  readonly latestVersionNumber: number | null;
  /** For a refused withdrawal or return, whether that version is withdrawn now; `null` for every other action. */
  readonly isVersionWithdrawn: boolean | null;
}

/** Details of `SURVEY_NOT_COMPLETE`: each check that is not met. Always present. */
export interface SurveyNotCompleteDetails {
  /** At least one reason, in the order of `SURVEY_NOT_COMPLETE_REASONS`. */
  readonly reasons: readonly SurveyNotCompleteReason[];
  /** The sections that have no question; empty unless `SECTION_WITHOUT_QUESTION` is a reason. */
  readonly emptySectionIds: readonly SectionId[];
  /** The items that break the rules, by their path in the stored draft (`sections.2.questions.0.title`); empty unless `ITEM_NOT_VALID` is a reason. */
  readonly fields: readonly FieldError[];
}

/** Details of `SURVEY_DRAFT_UNCHANGED`: the version the draft is identical to. Always present. */
export interface SurveyDraftUnchangedDetails {
  readonly versionNumber: number;
}

/**
 * Details of `SURVEY_CHANGED`: who made the latest change and when, and where the survey now stands, so that the interface can
 * say that it has since been published or that a draft is already in progress. Always present. Sent to administrators only.
 */
export interface SurveyChangedDetails {
  readonly changedBy: PersonRef;
  readonly changedAt: IsoDateTime;
  readonly status: SurveyStatus;
  readonly hasDraft: boolean;
  /** `null` for a survey never published. */
  readonly latestVersionNumber: number | null;
}

/** The details each code carries; `undefined` where it carries none. */
export interface SvyErrorDetails {
  readonly SURVEY_TITLE_TAKEN: undefined;
  readonly SURVEY_NO_DRAFT: SurveyNoDraftDetails;
  readonly SURVEY_TRANSITION_NOT_ALLOWED: SurveyTransitionNotAllowedDetails;
  readonly SURVEY_NOT_COMPLETE: SurveyNotCompleteDetails;
  readonly SURVEY_DRAFT_UNCHANGED: SurveyDraftUnchangedDetails;
  readonly SURVEY_CHANGED: SurveyChangedDetails;
  readonly SURVEY_VERSION_UNREADABLE: undefined;
  readonly SURVEY_IMAGE_NOT_ACCEPTED: SurveyImageNotAcceptedDetails;
  readonly SURVEY_IMAGE_ITEM_UNKNOWN: undefined;
  readonly SURVEY_IMAGE_ORDER_OUT_OF_DATE: undefined;
}

/** The error of any refusal or failure this feature itself gives. An operation's failures are `FailureEnvelope<PlatformError | SvyError>`. */
export type SvyError = ErrorBodies<SvyErrorCode, SvyErrorDetails>;
