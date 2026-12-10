import { HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  MAX_PAGE_SIZE,
  type OfferedSurveyVersionSummary,
  type Page,
} from '@orbit360/contract';
import { EMPTY, type Observable, expand, map, reduce } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';

const ON_OFFER = '/survey-versions/on-offer';

/**
 * The survey versions a new cycle may be bound to: the route's survey
 * document. The route has no search, so the selector of the cycle form, which is its
 * one reader, is given every page.
 */
@Injectable({ providedIn: 'root' })
export class SurveyVersionsApi {
  private readonly api = inject(ApiClientService);

  onOffer(): Observable<readonly OfferedSurveyVersionSummary[]> {
    return this.page(1).pipe(
      expand((answer) =>
        answer.page * answer.pageSize < answer.total && answer.items.length > 0
          ? this.page(answer.page + 1)
          : EMPTY,
      ),
      map((answer) => answer.items),
      reduce(
        (versions, items) => [...versions, ...items],
        [] as readonly OfferedSurveyVersionSummary[],
      ),
    );
  }

  private page(page: number): Observable<Page<OfferedSurveyVersionSummary>> {
    return this.api.get(
      ON_OFFER,
      new HttpParams({ fromObject: { page, pageSize: MAX_PAGE_SIZE } }),
    );
  }
}
