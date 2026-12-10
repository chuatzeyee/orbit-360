import { can } from '../../../../core/backend/capabilities';
import { Injectable, inject } from '@angular/core';
import {
  type AddSurveyImageRequest,
  type ChangeSurveyImageRequest,
  type ReorderSurveyImagesRequest,
  SURVEY_IMAGE_ROUTES,
  type SurveyId,
  type SurveyImage,
  type SurveyImageId,
  type SurveyImageList,
} from '@orbit360/contract';
import { type Observable, of } from 'rxjs';
import { ApiClientService } from '../../../../core/api/api-client.service';

/**
 * The picture routes of a survey, by their numbers in the
 * contract's table: the routes, one method each, through the one access layer.
 * Requests and answers are the contract's own types, handed on as they are. A file
 * travels as base64 inside JSON. The route, a picture's file, is never called from
 * here: an `img` asks for it by the picture's `contentUrl`.
 */
@Injectable({ providedIn: 'root' })
export class SurveyImagesApi {
  private readonly api = inject(ApiClientService);

  /** Every picture of the survey, by item and then by position. */
  list(surveyId: SurveyId): Observable<SurveyImageList> {
    // A backend with no pictures is not asked for any: there are none.
    if (!can('surveyPictures')) {
      return of({ items: [] });
    }
    return this.api.get(SURVEY_IMAGE_ROUTES.list(surveyId));
  }

  /** Attaches a picture, last among its item's. */
  add(
    surveyId: SurveyId,
    request: AddSurveyImageRequest,
  ): Observable<SurveyImage> {
    return this.api.post(SURVEY_IMAGE_ROUTES.list(surveyId), request);
  }

  /** New text and, where a file is given, a new file. */
  change(
    surveyId: SurveyId,
    imageId: SurveyImageId,
    request: ChangeSurveyImageRequest,
  ): Observable<SurveyImage> {
    return this.api.put(SURVEY_IMAGE_ROUTES.one(surveyId, imageId), request);
  }

  /** Removes a picture and its file. */
  remove(surveyId: SurveyId, imageId: SurveyImageId): Observable<void> {
    return this.api.delete(SURVEY_IMAGE_ROUTES.one(surveyId, imageId));
  }

  /** An item's pictures in a new order; the answer is that item's pictures. */
  reorder(
    surveyId: SurveyId,
    request: ReorderSurveyImagesRequest,
  ): Observable<SurveyImageList> {
    return this.api.put(SURVEY_IMAGE_ROUTES.order(surveyId), request);
  }
}
