import type {
  IsoDateTime,
  SurveyDefinition,
  SurveyId,
  SurveyImage,
  SurveyImageContentType,
  SurveyImageFile,
  SurveyImageForRater,
  SurveyImageId,
  SurveyImageTarget,
  UserId,
} from '@orbit360/contract';
import { surveyImagePictureFile } from '@orbit360/engine';
import { notFound, refuse } from '../../answers';
import type { ReadContext } from '../context';
import { byText } from '../../query';
import type { ReadState } from '../state';
import { personRefOf, userOf } from './people';
import { surveyOf } from './survey-reads';

/**
 * The pictures of a questionnaire as the page's memory holds them: the
 * record and the bytes together, never in the snapshot. A picture is shown
 * from a `blob:` address of this page, because an `<img>` is not answered by
 * the interceptor.
 */

/** A picture as the page's memory holds it. */
export interface Picture {
  readonly id: SurveyImageId;
  readonly surveyId: SurveyId;
  readonly target: SurveyImageTarget;
  readonly position: number;
  readonly altText: string;
  readonly caption: string | null;
  readonly contentType: SurveyImageContentType;
  readonly byteSize: number;
  readonly width: number;
  readonly height: number;
  readonly revision: number;
  readonly content: Blob;
  /** The `blob:` address the picture is shown from. */
  readonly contentUrl: string;
  readonly updatedAt: IsoDateTime;
  readonly updatedById: UserId;
}

export const KEPT_UNDER = 'surveyImages';
export type Memory = ReadContext['memory'];

export const keptIn = (memory: Memory): readonly Picture[] =>
  (memory.get(KEPT_UNDER) as readonly Picture[] | undefined) ?? [];

export const sameItem = (a: SurveyImageTarget, b: SurveyImageTarget): boolean =>
  a.kind === b.kind && a.id === b.id;

/** The pictures of a questionnaire in the list's one order: by item, then by position. */
export function picturesOf(memory: Memory, surveyId: string): Picture[] {
  return keptIn(memory)
    .filter((picture) => picture.surveyId === surveyId)
    .sort(
      (a, b) =>
        byText(a.target.kind, b.target.kind) ||
        byText(a.target.id, b.target.id) ||
        a.position - b.position ||
        byText(a.id, b.id),
    );
}

const forRater = (picture: Picture): SurveyImageForRater => ({
  id: picture.id,
  surveyId: picture.surveyId,
  target: picture.target,
  position: picture.position,
  altText: picture.altText,
  caption: picture.caption,
  contentType: picture.contentType,
  byteSize: picture.byteSize,
  width: picture.width,
  height: picture.height,
  revision: picture.revision,
  contentUrl: picture.contentUrl,
});

/** The pictures of a questionnaire as a rater is shown them, for the operations that send a form. */
export const raterPicturesOf = (
  memory: Memory,
  surveyId: string,
): SurveyImageForRater[] => picturesOf(memory, surveyId).map(forRater);

export function answerOf(state: ReadState, picture: Picture): SurveyImage {
  const updatedBy = userOf(state, picture.updatedById);
  if (!updatedBy) {
    throw new Error('A picture names a person not kept.');
  }
  return {
    ...forRater(picture),
    updatedAt: picture.updatedAt,
    updatedBy: personRefOf(updatedBy),
  };
}

/** One picture of the questionnaire named in the address; any other is `NOT_FOUND`. */
export function pictureOf(
  memory: Memory,
  surveyId: string,
  imageId: string,
): Picture {
  const picture = keptIn(memory).find(
    (each) => each.id === imageId && each.surveyId === surveyId,
  );
  if (!picture) {
    throw notFound();
  }
  return picture;
}

/** Whether a definition holds the section or the question a picture is for. */
function holdsItem(
  definition: SurveyDefinition,
  target: SurveyImageTarget,
): boolean {
  return target.kind === 'SECTION'
    ? definition.sections.some((section) => section.id === target.id)
    : definition.sections.some((section) =>
        section.questions.some((question) => question.id === target.id),
      );
}

/** An item of the draft, or of any version: a picture may be attached to what raters are answering now. */
export function isKnownItem(
  state: ReadState,
  surveyId: SurveyId,
  target: SurveyImageTarget,
): boolean {
  const { draft } = surveyOf(state, surveyId);
  return (
    (draft !== null && holdsItem(draft, target)) ||
    state.surveyVersions.some(
      (version) =>
        version.surveyId === surveyId && holdsItem(version.definition, target),
    )
  );
}

/** The file as its bytes say it is, or the refusal with the reason. */
export function accepted(file: SurveyImageFile): {
  readonly content: Blob;
  readonly contentUrl: string;
  readonly contentType: SurveyImageContentType;
  readonly byteSize: number;
  readonly width: number;
  readonly height: number;
} {
  const judged = surveyImagePictureFile.judgePicture(file);
  if (!judged.ok) {
    throw refuse('SURVEY_IMAGE_NOT_ACCEPTED', 'This picture cannot be added.', {
      reason: judged.reason,
    });
  }
  const content = new Blob([judged.bytes as BlobPart], {
    type: judged.contentType,
  });
  return {
    content,
    contentUrl: URL.createObjectURL(content),
    contentType: judged.contentType,
    byteSize: judged.bytes.length,
    width: judged.width,
    height: judged.height,
  };
}

/** The address is given back to the page once nothing shows the picture any more. */
export function release(picture: Picture): void {
  URL.revokeObjectURL(picture.contentUrl);
}
