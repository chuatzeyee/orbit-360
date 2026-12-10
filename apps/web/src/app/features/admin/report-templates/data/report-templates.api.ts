import { HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  MAX_PAGE_SIZE,
  type CreateReportTemplateRequest,
  type Page,
  type PublishReportTemplateRequest,
  type ReportTemplateDetail,
  type ReportTemplateId,
  type ReportTemplateListRequest,
  type ReportTemplateSummary,
  type ReportTemplateVersionDetail,
  type ReportTemplateVersionId,
  type SaveReportTemplateDraftRequest,
  type SurveyDetail,
  type SurveyId,
  type SurveyListPage,
  type SurveyVersionDetail,
  type SurveyVersionId,
} from '@orbit360/contract';
import type { Observable } from 'rxjs';
import { ApiClientService } from '../../../../core/api/api-client.service';

const TEMPLATES = '/report-templates';

/**
 * The report template routes the list and the editor use, and the two survey routes that tell the editor which
 * surveys a template can be for and what one of their versions asks. One method for
 * each, typed by the contract; nothing is converted and nothing is kept here.
 */
@Injectable({ providedIn: 'root' })
export class ReportTemplatesApi {
  private readonly api = inject(ApiClientService);

  /** A parameter left out of the request is left out of the address. */
  list(
    request: ReportTemplateListRequest,
  ): Observable<Page<ReportTemplateSummary>> {
    return this.api.get(TEMPLATES, paramsOf(request));
  }

  /** Its draft is a copy of the standard's definition, or of the version named. */
  create(
    request: CreateReportTemplateRequest,
  ): Observable<ReportTemplateDetail> {
    return this.api.post(TEMPLATES, request);
  }

  get(id: ReportTemplateId): Observable<ReportTemplateDetail> {
    return this.api.get(`${TEMPLATES}/${id}`);
  }

  /** The whole draft, with the edit token it was loaded with. */
  saveDraft(
    id: ReportTemplateId,
    request: SaveReportTemplateDraftRequest,
  ): Observable<ReportTemplateDetail> {
    return this.api.put(`${TEMPLATES}/${id}/draft`, request);
  }

  /** A new draft, a copy of the latest version. */
  startDraft(id: ReportTemplateId): Observable<ReportTemplateDetail> {
    return this.api.post(`${TEMPLATES}/${id}/draft`, null);
  }

  publish(
    id: ReportTemplateId,
    request: PublishReportTemplateRequest,
  ): Observable<ReportTemplateVersionDetail> {
    return this.api.post(`${TEMPLATES}/${id}/publish`, request);
  }

  version(
    id: ReportTemplateId,
    versionId: ReportTemplateVersionId,
  ): Observable<ReportTemplateVersionDetail> {
    return this.api.get(`${TEMPLATES}/${id}/versions/${versionId}`);
  }

  /** The published surveys, the first hundred, for a new template. */
  publishedSurveys(): Observable<SurveyListPage> {
    return this.api.get(
      '/surveys',
      paramsOf({ page: 1, pageSize: MAX_PAGE_SIZE, status: 'PUBLISHED' }),
    );
  }

  /** The survey a template is for, which names its latest version. */
  survey(id: SurveyId): Observable<SurveyDetail> {
    return this.api.get(`/surveys/${id}`);
  }

  /** What a survey version asks, for the competencies and filters. */
  surveyVersion(id: SurveyVersionId): Observable<SurveyVersionDetail> {
    return this.api.get(`/survey-versions/${id}`);
  }
}

function paramsOf(request: object): HttpParams {
  const given = Object.entries(request).filter(
    ([, value]) => value !== undefined,
  );
  return new HttpParams({ fromObject: Object.fromEntries(given) });
}
