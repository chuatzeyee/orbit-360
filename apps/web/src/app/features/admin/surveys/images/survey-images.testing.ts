import type {
  AddSurveyImageRequest,
  ChangeSurveyImageRequest,
  ReorderSurveyImagesRequest,
  SectionId,
  SurveyId,
  SurveyImage,
  SurveyImageId,
  SurveyImageList,
  SurveyImageTarget,
} from '@orbit360/contract';
import { type Observable, Subject, of } from 'rxjs';
import { PRIYA, SURVEY, anId } from '../testing/survey.testing';
import { SurveyImagesApi } from './survey-images.api';

// A stand-in for the picture routes, for the specs of the picture editor and of the
// screens that hold it. Test sources only.

export const A_SECTION: SurveyImageTarget = {
  kind: 'SECTION',
  id: anId<SectionId>(1),
};

export function aPicture(
  n: number,
  extra: Partial<SurveyImage> = {},
): SurveyImage {
  const id = anId<SurveyImageId>(900 + n);
  return {
    id,
    surveyId: SURVEY,
    target: A_SECTION,
    position: n,
    altText: `Map ${n}`,
    caption: null,
    contentType: 'image/png',
    byteSize: 2048,
    width: 640,
    height: 480,
    revision: 1,
    contentUrl: `/api/v1/survey-images/${id}/content?revision=1`,
    updatedAt: '2026-11-29T01:00:00.000Z' as SurveyImage['updatedAt'],
    updatedBy: PRIYA,
    ...extra,
  } as SurveyImage;
}

export interface Call<Request, Answer> {
  readonly surveyId: SurveyId;
  readonly request: Request;
  readonly answer: Subject<Answer>;
}

/**
 * The route answers at once with the pictures given; the routes are held until a spec
 * answers them, so that what shows while one is in flight can be seen.
 */
export function aPicturesApi(stored: readonly SurveyImage[] = []) {
  const lists: SurveyId[] = [];
  const adds: Call<AddSurveyImageRequest, SurveyImage>[] = [];
  const changes: Call<
    ChangeSurveyImageRequest & { readonly imageId: SurveyImageId },
    SurveyImage
  >[] = [];
  const removals: Call<SurveyImageId, void>[] = [];
  const orders: Call<ReorderSurveyImagesRequest, SurveyImageList>[] = [];
  const held = <Request, Answer>(
    calls: Call<Request, Answer>[],
    surveyId: SurveyId,
    request: Request,
  ): Observable<Answer> => {
    const answer = new Subject<Answer>();
    calls.push({ surveyId, request, answer });
    return answer;
  };
  const api = {
    list: (surveyId: SurveyId): Observable<SurveyImageList> => {
      lists.push(surveyId);
      return of({ items: stored });
    },
    add: (surveyId: SurveyId, request: AddSurveyImageRequest) =>
      held(adds, surveyId, request),
    change: (
      surveyId: SurveyId,
      imageId: SurveyImageId,
      request: ChangeSurveyImageRequest,
    ) => held(changes, surveyId, { ...request, imageId }),
    remove: (surveyId: SurveyId, imageId: SurveyImageId) =>
      held(removals, surveyId, imageId),
    reorder: (surveyId: SurveyId, request: ReorderSurveyImagesRequest) =>
      held(orders, surveyId, request),
  };
  return {
    lists,
    adds,
    changes,
    removals,
    orders,
    provider: { provide: SurveyImagesApi, useValue: api },
  };
}

/** Answers a held call and ends it, as one answer from the server does. */
export function answerWith<Answer>(
  call: { readonly answer: Subject<Answer> },
  value: Answer,
): void {
  call.answer.next(value);
  call.answer.complete();
}

/** Refuses a held call. */
export function refuseWith<Answer>(
  call: { readonly answer: Subject<Answer> },
  error: unknown,
): void {
  call.answer.error(error);
}
