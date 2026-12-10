/**
 * Orbit 360 wire contract: enumerations of surveys and their pictures.
 * Re-exported by enums.ts, whose comment gives the rules every enumeration
 * follows.
 */

/**
 * Survey state. `DRAFT`: never published; it can still be edited and
 * nothing answers it. `PUBLISHED`: has at least one frozen survey version and
 * can be used in a cycle, including while a new draft of it is being prepared
 * ("Draft in progress" is a second fact, not a state). `ARCHIVED`: retired and
 * not offered for new cycles; its versions and the cycles that used them are
 * untouched. Stored.
 */
export const SURVEY_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
export type SurveyStatus = (typeof SURVEY_STATUSES)[number];
export function isSurveyStatus(value: unknown): value is SurveyStatus {
  return (
    typeof value === 'string' &&
    (SURVEY_STATUSES as readonly string[]).includes(value)
  );
}

/**
 * Display mode: whether a survey is shown one section at a time
 * (`SEQUENTIAL`) or all on one page (`ALL_AT_ONCE`). Stored, and frozen inside
 * every survey version.
 */
export const SURVEY_DISPLAY_MODES = ['SEQUENTIAL', 'ALL_AT_ONCE'] as const;
export type SurveyDisplayMode = (typeof SURVEY_DISPLAY_MODES)[number];
export function isSurveyDisplayMode(
  value: unknown,
): value is SurveyDisplayMode {
  return (
    typeof value === 'string' &&
    (SURVEY_DISPLAY_MODES as readonly string[]).includes(value)
  );
}

/**
 * Question type. `RATING`: answered with a number on a rating scale. `TEXT`:
 * answered in the rater's own words; its answer is a comment. `MCQ`: a
 * multiple-choice question, answered by choosing one option or, if the author
 * allows, several. Stored, and frozen inside every survey version.
 */
export const QUESTION_TYPES = ['RATING', 'TEXT', 'MCQ'] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];
export function isQuestionType(value: unknown): value is QuestionType {
  return (
    typeof value === 'string' &&
    (QUESTION_TYPES as readonly string[]).includes(value)
  );
}

/**
 * Rating display: how a rating scale is presented. `STARS`: as stars.
 * `NUMERIC`: as numbered buttons. `SLIDER`: as a slider. Upper case like every
 * other enumerated value; the first build stored it in lower case.
 * Stored, and frozen inside every survey version.
 */
export const RATING_DISPLAYS = ['STARS', 'NUMERIC', 'SLIDER'] as const;
export type RatingDisplay = (typeof RATING_DISPLAYS)[number];
export function isRatingDisplay(value: unknown): value is RatingDisplay {
  return (
    typeof value === 'string' &&
    (RATING_DISPLAYS as readonly string[]).includes(value)
  );
}

/**
 * The kind of item a survey picture is attached to. Stored.
 */
export const SURVEY_IMAGE_TARGET_KINDS = ['SECTION', 'QUESTION'] as const;
export type SurveyImageTargetKind = (typeof SURVEY_IMAGE_TARGET_KINDS)[number];
export function isSurveyImageTargetKind(
  value: unknown,
): value is SurveyImageTargetKind {
  return (
    typeof value === 'string' &&
    (SURVEY_IMAGE_TARGET_KINDS as readonly string[]).includes(value)
  );
}

/**
 * The file types a survey picture may have, recognised by content. SVG is not one: it can carry script. Stored.
 */
export const SURVEY_IMAGE_CONTENT_TYPES = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
] as const;
export type SurveyImageContentType = (typeof SURVEY_IMAGE_CONTENT_TYPES)[number];
export function isSurveyImageContentType(
  value: unknown,
): value is SurveyImageContentType {
  return (
    typeof value === 'string' &&
    (SURVEY_IMAGE_CONTENT_TYPES as readonly string[]).includes(value)
  );
}
