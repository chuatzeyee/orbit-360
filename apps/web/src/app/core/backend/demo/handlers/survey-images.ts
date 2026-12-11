import {
  SURVEY_IMAGES_PER_ITEM_MAX,
  SURVEY_IMAGE_CONTENT_TYPES,
  SURVEY_IMAGE_TARGET_KINDS,
  SURVEY_IMAGE_TEXT_MAX,
  type AddSurveyImageRequest,
  type ChangeSurveyImageRequest,
  type IsoDateTime,
  type ReorderSurveyImagesRequest,
  type SurveyImage,
  type SurveyImageId,
  type SurveyImageList,
  type SurveyImageTarget,
} from '@orbit360/contract';
import { surveyImagePictureFile } from '@orbit360/engine';
import { FileAnswer, notFound, refuse } from '../../answers';
import { read, write, type WriteContext } from '../context';
import {
  aListOf,
  aNameUpTo,
  anId,
  anObjectOf,
  nullOr,
  oneOfThese,
  readBody,
  readNoBody,
  textUpTo,
  type Check,
} from '../logic/request-body';
import {
  KEPT_UNDER,
  accepted,
  answerOf,
  isKnownItem,
  keptIn,
  pictureOf,
  picturesOf,
  release,
  sameItem,
  type Picture,
} from '../logic/survey-pictures';
import { surveyOf } from '../logic/survey-reads';
import { readQuery, wholeNumber } from '../../query';
import type { ModuleRoutes } from '../registry';

export { raterPicturesOf } from '../logic/survey-pictures';

/**
 * The pictures of a questionnaire. A picture is judged by its bytes, as the
 * API judges it, and then kept in the page's memory only: its record and its
 * bytes alike, never in the snapshot, which a few pictures would fill. A
 * picture is shown from a `blob:` address of this page, because an `<img>`
 * is not answered by the interceptor. Pictures are gone when the page is
 * loaded again or the demonstration is reset.
 */

const aTarget = anObjectOf({
  kind: oneOfThese(SURVEY_IMAGE_TARGET_KINDS),
  id: anId,
});

const aFile = anObjectOf({
  contentType: oneOfThese(SURVEY_IMAGE_CONTENT_TYPES),
  data: ((value, path, faults) => {
    if (!surveyImagePictureFile.isStrictBase64(value)) {
      faults.push({
        path,
        message: 'Must be the file in standard base64, without a data: prefix.',
      });
    }
  }) satisfies Check,
});

const TEXT_FIELDS = {
  altText: aNameUpTo(SURVEY_IMAGE_TEXT_MAX),
  caption: nullOr(textUpTo(SURVEY_IMAGE_TEXT_MAX)),
} as const;

const captionOf = (caption: string | null): string | null =>
  caption?.trim() || null;

/** The facts every audit entry of a picture records: which, and what it is for. */
const itemFacts = (imageId: string, target: SurveyImageTarget) => ({
  imageId,
  targetKind: target.kind,
  targetId: target.id,
});

function audited(
  context: WriteContext,
  action:
    | 'SURVEY_IMAGE_ADDED'
    | 'SURVEY_IMAGE_CHANGED'
    | 'SURVEY_IMAGES_REORDERED'
    | 'SURVEY_IMAGE_REMOVED',
  surveyId: string,
  facts: Readonly<Record<string, string | number | boolean>>,
): void {
  context.audit({ action, entityType: 'SURVEY', entityId: surveyId, facts });
}

export const surveyImagesRoutes: ModuleRoutes = {
  'GET /surveys/:surveyId/images': read(
    'HR_ADMIN',
    ({ state, params, memory }): SurveyImageList => {
      const { id } = surveyOf(state, params['surveyId']);
      return {
        items: picturesOf(memory, id).map((each) => answerOf(state, each)),
      };
    },
  ),

  'POST /surveys/:surveyId/images': write(
    'HR_ADMIN',
    (context): SurveyImage => {
      const { state, params, memory, me, now } = context;
      const request = readBody<AddSurveyImageRequest>(context.body, {
        target: aTarget,
        ...TEXT_FIELDS,
        file: aFile,
      });
      const survey = surveyOf(state, params['surveyId']);
      if (!isKnownItem(state, survey.id, request.target)) {
        throw refuse(
          'SURVEY_IMAGE_ITEM_UNKNOWN',
          'This survey has no such section or question.',
        );
      }
      const siblings = picturesOf(memory, survey.id).filter((each) =>
        sameItem(each.target, request.target),
      );
      if (siblings.length >= SURVEY_IMAGES_PER_ITEM_MAX) {
        throw refuse(
          'SURVEY_IMAGE_NOT_ACCEPTED',
          'This picture cannot be added.',
          {
            reason: 'TOO_MANY',
          },
        );
      }
      const picture: Picture = {
        id: context.newId<SurveyImageId>(),
        surveyId: survey.id,
        target: request.target,
        position: siblings.length + 1,
        altText: request.altText.trim(),
        caption: captionOf(request.caption),
        ...accepted(request.file),
        revision: 1,
        updatedAt: now.toISOString() as IsoDateTime,
        updatedById: me.id,
      };
      audited(context, 'SURVEY_IMAGE_ADDED', survey.id, {
        ...itemFacts(picture.id, picture.target),
        position: picture.position,
        revision: 1,
      });
      memory.set(KEPT_UNDER, [...keptIn(memory), picture]);
      return answerOf(state, picture);
    },
  ),

  'PUT /surveys/:surveyId/images/order': write(
    'HR_ADMIN',
    (context): SurveyImageList => {
      const { state, params, memory, me, now } = context;
      const request = readBody<ReorderSurveyImagesRequest>(context.body, {
        target: aTarget,
        imageIds: aListOf(anId, { max: SURVEY_IMAGES_PER_ITEM_MAX }),
      });
      const survey = surveyOf(state, params['surveyId']);
      const current = picturesOf(memory, survey.id).filter((each) =>
        sameItem(each.target, request.target),
      );
      const named = new Set<string>(request.imageIds);
      if (
        named.size !== request.imageIds.length ||
        named.size !== current.length ||
        !current.every(({ id }) => named.has(id))
      ) {
        throw refuse(
          'SURVEY_IMAGE_ORDER_OUT_OF_DATE',
          'The pictures have changed since they were loaded.',
        );
      }
      const at = now.toISOString() as IsoDateTime;
      const placed = new Map(
        current.map((picture): [string, Picture] => {
          const position = request.imageIds.indexOf(picture.id) + 1;
          return [
            picture.id,
            position === picture.position
              ? picture
              : { ...picture, position, updatedAt: at, updatedById: me.id },
          ];
        }),
      );
      audited(context, 'SURVEY_IMAGES_REORDERED', survey.id, {
        targetKind: request.target.kind,
        targetId: request.target.id,
        before: current.map(({ id }) => id).join(' '),
        after: request.imageIds.join(' '),
      });
      memory.set(
        KEPT_UNDER,
        keptIn(memory).map((picture) => placed.get(picture.id) ?? picture),
      );
      return {
        items: picturesOf(memory, survey.id)
          .filter((each) => sameItem(each.target, request.target))
          .map((each) => answerOf(state, each)),
      };
    },
  ),

  'PUT /surveys/:surveyId/images/:imageId': write(
    'HR_ADMIN',
    (context): SurveyImage => {
      const { state, params, memory, me, now } = context;
      const request = readBody<ChangeSurveyImageRequest>(context.body, {
        ...TEXT_FIELDS,
        file: nullOr(aFile),
      });
      const survey = surveyOf(state, params['surveyId']);
      const before = pictureOf(memory, survey.id, params['imageId']);
      const file = request.file === null ? null : accepted(request.file);
      const after: Picture = {
        ...before,
        altText: request.altText.trim(),
        caption: captionOf(request.caption),
        ...(file === null ? {} : { ...file, revision: before.revision + 1 }),
        updatedAt: now.toISOString() as IsoDateTime,
        updatedById: me.id,
      };
      audited(context, 'SURVEY_IMAGE_CHANGED', survey.id, {
        ...itemFacts(before.id, before.target),
        revisionBefore: before.revision,
        revisionAfter: after.revision,
        altTextChanged: before.altText !== after.altText,
        captionChanged: before.caption !== after.caption,
      });
      memory.set(
        KEPT_UNDER,
        keptIn(memory).map((each) => (each.id === before.id ? after : each)),
      );
      if (file !== null) {
        release(before);
      }
      return answerOf(state, after);
    },
  ),

  'DELETE /surveys/:surveyId/images/:imageId': write(
    'HR_ADMIN',
    (context): null => {
      const { state, params, memory } = context;
      readNoBody(context.body);
      const survey = surveyOf(state, params['surveyId']);
      const removed = pictureOf(memory, survey.id, params['imageId']);
      audited(context, 'SURVEY_IMAGE_REMOVED', survey.id, {
        ...itemFacts(removed.id, removed.target),
        position: removed.position,
      });
      // The item's other pictures close the gap: positions run from 1.
      memory.set(
        KEPT_UNDER,
        keptIn(memory)
          .filter((each) => each.id !== removed.id)
          .map((each) =>
            each.surveyId === survey.id &&
            sameItem(each.target, removed.target) &&
            each.position > removed.position
              ? { ...each, position: each.position - 1 }
              : each,
          ),
      );
      release(removed);
      return null;
    },
  ),

  // An <img> never reaches this: it is here for a caller that asks through
  // the access layer, and answers the file itself.
  'GET /survey-images/:imageId/content': read(
    'SIGNED_IN',
    ({ params, query, memory }) => {
      readQuery(query, { revision: wholeNumber(1) });
      const picture = keptIn(memory).find(({ id }) => id === params['imageId']);
      if (!picture) {
        throw notFound();
      }
      return new FileAnswer(picture.content, picture.id);
    },
  ),
};
