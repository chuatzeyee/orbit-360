import { can } from '../../../../core/backend/capabilities';
import { Injectable, type Signal, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  SURVEY_IMAGE_ROUTES,
  type SurveyId,
  type SurveyImage,
  type SurveyImageList,
} from '@orbit360/contract';
import { type Observable, catchError, map, of, switchMap } from 'rxjs';
import { ApiClientService } from '../../../../core/api/api-client.service';
import {
  NO_PICTURES,
  type PicturesByItem,
  picturesByItem,
} from '../../../../shared/ui/survey-images/pictures-by-item';

/**
 * Reads a survey's pictures for the views that only show them: the preview
 * and the builder's questions canvas. The route of the survey
 * pictures, through the one access layer. Changing pictures is the editor's.
 */
@Injectable({ providedIn: 'root' })
export class SurveyPicturesReader {
  private readonly api = inject(ApiClientService);

  /** Every picture of the survey, ordered by item and then by position. */
  read(surveyId: SurveyId): Observable<readonly SurveyImage[]> {
    // A backend with no pictures is not asked for any: there are none.
    if (!can('surveyPictures')) {
      return of([]);
    }
    return this.api
      .get<SurveyImageList>(SURVEY_IMAGE_ROUTES.list(surveyId))
      .pipe(map((list) => list.items));
  }
}

/** A survey's pictures as a view holds them: found by item, or not read. */
export interface ShownPictures {
  readonly pictures: PicturesByItem;
  /** The pictures could not be read: the view says so and shows the survey without them. */
  readonly failed: boolean;
}

const NOTHING_YET: ShownPictures = { pictures: NO_PICTURES, failed: false };

/**
 * The pictures of the survey a view shows, read again whenever the survey
 * changes; none for a survey not yet created, which can hold none.
 * A failed read leaves the survey readable without its pictures. Call it where
 * a component is being built.
 */
export function picturesOfSurvey(
  surveyId: Signal<SurveyId | null>,
): Signal<ShownPictures> {
  const reader = inject(SurveyPicturesReader);
  return toSignal(
    toObservable(surveyId).pipe(
      switchMap((id) =>
        id === null
          ? of(NOTHING_YET)
          : reader.read(id).pipe(
              map(
                (images): ShownPictures => ({
                  pictures: picturesByItem(images),
                  failed: false,
                }),
              ),
              catchError(() =>
                of<ShownPictures>({ pictures: NO_PICTURES, failed: true }),
              ),
            ),
      ),
    ),
    { initialValue: NOTHING_YET },
  );
}

/** What a view says when the pictures could not be read. */
export const PICTURES_NOT_READ =
  'Pictures could not be shown. Reload to try again.';
