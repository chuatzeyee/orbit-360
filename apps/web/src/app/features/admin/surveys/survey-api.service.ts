import { HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
  CreateSurveyRequest,
  SaveSurveyDraftRequest,
  SurveyDetail,
  SurveyId,
  SurveyListPage,
  SurveyListRequest,
  SurveyTransitionRequest,
  SurveyVersionDetail,
} from '@orbit360/contract';
import type { Observable } from 'rxjs';
import { ApiClientService } from '../../../core/api/api-client.service';

/**
 * The survey routes in use, by their numbers in the contract's survey
 * document: one method for each, through the one access layer. Every request and every
 * answer is the contract's own type, sent and handed on as it is: nothing is converted
 * and no shape is declared here.
 */
@Injectable({ providedIn: 'root' })
export class SurveyApi {
  private readonly api = inject(ApiClientService);

  /** A parameter left out of the request is left out of the address. */
  list(request: SurveyListRequest): Observable<SurveyListPage> {
    const given = Object.entries(request).filter(
      ([, value]) => value !== undefined,
    );
    return this.api.get(
      '/surveys',
      new HttpParams({ fromObject: Object.fromEntries(given) }),
    );
  }

  /** A first draft with no section. */
  create(request: CreateSurveyRequest): Observable<SurveyDetail> {
    return this.api.post('/surveys', request);
  }

  get(surveyId: SurveyId): Observable<SurveyDetail> {
    return this.api.get(`/surveys/${surveyId}`);
  }

  /** The whole draft, which replaces the stored one or changes nothing. */
  saveDraft(
    surveyId: SurveyId,
    request: SaveSurveyDraftRequest,
  ): Observable<SurveyDetail> {
    return this.api.put(`/surveys/${surveyId}/draft`, request);
  }

  /** Publishes the stored draft. The request holds the edit counter and nothing else. */
  publish(
    surveyId: SurveyId,
    request: SurveyTransitionRequest,
  ): Observable<SurveyVersionDetail> {
    return this.api.post(`/surveys/${surveyId}/publish`, request);
  }
}
