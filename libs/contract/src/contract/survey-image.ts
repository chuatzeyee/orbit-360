// Survey pictures. A picture is attached to a
// section or a question by the item's permanent identifier and lives beside
// the survey's versions, never inside them: it is not part of a version's
// frozen document or of its checksum, and it can be changed at any time.

import type {
  Id,
  IsoDateTime,
  PersonRef,
  QuestionId,
  SectionId,
  SurveyId,
  UnpagedList,
} from './common';
import type { SurveyImageContentType, SurveyImageTargetKind } from './enums';

/** A picture's identifier. */
export type SurveyImageId = Id<'SurveyImage'>;

/** The largest file accepted, in bytes. */
export const SURVEY_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
/** The longest alternative text and the longest caption, in characters. */
export const SURVEY_IMAGE_TEXT_MAX = 300;
/** The most pictures one section or question may hold. */
export const SURVEY_IMAGES_PER_ITEM_MAX = 30;

/**
 * The file of a picture as sent: its declared type and its bytes in base64,
 * without a `data:` prefix. The declared type must match what the bytes are; the server decides by the bytes.
 */
export interface SurveyImageFile {
  readonly contentType: SurveyImageContentType;
  readonly data: string;
}

/** The item a picture is attached to. */
export type SurveyImageTarget =
  | { readonly kind: Extract<SurveyImageTargetKind, 'SECTION'>; readonly id: SectionId }
  | { readonly kind: Extract<SurveyImageTargetKind, 'QUESTION'>; readonly id: QuestionId };

/**
 * A picture as every reader is given it. `contentUrl` is the relative address
 * of its file, which changes whenever the file does.
 */
export interface SurveyImage {
  readonly id: SurveyImageId;
  readonly surveyId: SurveyId;
  readonly target: SurveyImageTarget;
  /** From 1, with no gap, among the pictures of the same item. */
  readonly position: number;
  readonly altText: string;
  readonly caption: string | null;
  readonly contentType: SurveyImageContentType;
  readonly byteSize: number;
  /** In pixels, read from the file, so that a reader can keep the shape while it loads. */
  readonly width: number;
  readonly height: number;
  /** From 1; rises by one with every replaced file. */
  readonly revision: number;
  /** `/api/v1/survey-images/{id}/content?revision={revision}` */
  readonly contentUrl: string;
  readonly updatedAt: IsoDateTime;
  readonly updatedBy: PersonRef;
}

/**
 * A picture as a rater is given it, on an opened assignment or review
 * session: without who changed it last or when, because the
 * survey contract names administrators only to administrators.
 */
export type SurveyImageForRater = Omit<SurveyImage, 'updatedAt' | 'updatedBy'>;

/** Every picture of a survey, ordered by item and then by position. */
export type SurveyImageList = UnpagedList<SurveyImage>;

/** Attach a picture; it goes last among the item's pictures. */
export interface AddSurveyImageRequest {
  readonly target: SurveyImageTarget;
  readonly altText: string;
  readonly caption: string | null;
  readonly file: SurveyImageFile;
}

/** Change the text of a picture and, where `file` is given, replace its file; `file: null` keeps the stored file. */
export interface ChangeSurveyImageRequest {
  readonly altText: string;
  readonly caption: string | null;
  readonly file: SurveyImageFile | null;
}

/** The item's pictures in their new order: exactly the item's pictures, each once. */
export interface ReorderSurveyImagesRequest {
  readonly target: SurveyImageTarget;
  readonly imageIds: readonly SurveyImageId[];
}

/** Why a file was refused (details of `SURVEY_IMAGE_NOT_ACCEPTED`). */
export const SURVEY_IMAGE_REFUSAL_REASONS = [
  /** Not PNG, JPEG, GIF or WebP by its content, or not the type declared. */
  'TYPE_NOT_ACCEPTED',
  /** Larger than `SURVEY_IMAGE_MAX_BYTES`. */
  'TOO_LARGE',
  /** The bytes could not be read as a picture of that type (no size found). */
  'NOT_READABLE',
  /** The item already holds `SURVEY_IMAGES_PER_ITEM_MAX` pictures. */
  'TOO_MANY',
] as const;
export type SurveyImageRefusalReason = (typeof SURVEY_IMAGE_REFUSAL_REASONS)[number];

export interface SurveyImageNotAcceptedDetails {
  readonly reason: SurveyImageRefusalReason;
}

/**
 * The routes (the survey route notes, "Survey pictures"):
 *
 * | No. | Method and address | Who | Body | Answer |
 * | 1 | GET /surveys/{surveyId}/images | administrator | none | `SurveyImageList` |
 * | 2 | POST /surveys/{surveyId}/images | administrator | `AddSurveyImageRequest` | 201 `SurveyImage` |
 * | 3 | PUT /surveys/{surveyId}/images/{imageId} | administrator | `ChangeSurveyImageRequest` | `SurveyImage` |
 * | 4 | DELETE /surveys/{surveyId}/images/{imageId} | administrator | none | `null` (never an empty body) |
 * | 5 | PUT /surveys/{surveyId}/images/order | administrator | `ReorderSurveyImagesRequest` | `SurveyImageList` (that item's) |
 * | 6 | GET /survey-images/{imageId}/content | administrator, or a rater in a cycle of the survey | none | the file |
 *
 * The routes have a JSON body limit of their own, large enough for a
 * 5 MB file in base64 ( holds). An opened assignment and an opened review
 * session carry `images`.
 */
export const SURVEY_IMAGE_ROUTES = {
  list: (surveyId: SurveyId) => `/surveys/${surveyId}/images`,
  one: (surveyId: SurveyId, imageId: SurveyImageId) => `/surveys/${surveyId}/images/${imageId}`,
  order: (surveyId: SurveyId) => `/surveys/${surveyId}/images/order`,
  content: (imageId: SurveyImageId, revision: number) =>
    `/survey-images/${imageId}/content?revision=${revision}`,
} as const;
