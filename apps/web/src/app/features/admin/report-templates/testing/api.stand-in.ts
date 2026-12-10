import type {
  CreateReportTemplateRequest,
  Page,
  PublishReportTemplateRequest,
  ReportTemplateDetail,
  ReportTemplateSummary,
  ReportTemplateVersionDetail,
  SaveReportTemplateDraftRequest,
  SurveyDetail,
  SurveyListPage,
  SurveyVersionDetail,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import { ReportTemplatesApi } from '../data/report-templates.api';

/** One call made of the stand-in: what was sent, and the answer the spec gives. */
export interface Call<Request, Answer> {
  readonly request: Request;
  readonly answer: Subject<Answer>;
}

/**
 * A stand-in for the report templates routes: each call is kept with a subject the
 * spec answers, or fails, when it chooses. Test sources only.
 */
export function standInApi() {
  const calls = {
    list: [] as Call<unknown, Page<ReportTemplateSummary>>[],
    create: [] as Call<CreateReportTemplateRequest, ReportTemplateDetail>[],
    get: [] as Call<string, ReportTemplateDetail>[],
    save: [] as Call<SaveReportTemplateDraftRequest, ReportTemplateDetail>[],
    startDraft: [] as Call<string, ReportTemplateDetail>[],
    publish: [] as Call<
      PublishReportTemplateRequest,
      ReportTemplateVersionDetail
    >[],
    version: [] as Call<string, ReportTemplateVersionDetail>[],
    surveys: [] as Call<null, SurveyListPage>[],
    survey: [] as Call<string, SurveyDetail>[],
    surveyVersion: [] as Call<string, SurveyVersionDetail>[],
  };
  const keep = <R, A>(list: Call<R, A>[], request: R) => {
    const answer = new Subject<A>();
    list.push({ request, answer });
    return answer;
  };
  const api: Partial<Record<keyof ReportTemplatesApi, unknown>> = {
    list: (request: unknown) => keep(calls.list, request),
    create: (request: CreateReportTemplateRequest) =>
      keep(calls.create, request),
    get: (id: string) => keep(calls.get, id),
    saveDraft: (_id: string, request: SaveReportTemplateDraftRequest) =>
      keep(calls.save, request),
    startDraft: (id: string) => keep(calls.startDraft, id),
    publish: (_id: string, request: PublishReportTemplateRequest) =>
      keep(calls.publish, request),
    version: (_id: string, versionId: string) => keep(calls.version, versionId),
    publishedSurveys: () => keep(calls.surveys, null),
    survey: (id: string) => keep(calls.survey, id),
    surveyVersion: (id: string) => keep(calls.surveyVersion, id),
  };
  return { calls, provider: { provide: ReportTemplatesApi, useValue: api } };
}

/** Answers a call once and completes it, as the access layer does. */
export function answer<R, A>(call: Call<R, A> | undefined, value: A): void {
  if (!call) throw new Error('no such call was made');
  call.answer.next(value);
  call.answer.complete();
}

export function fail<R, A>(call: Call<R, A> | undefined, error: unknown): void {
  if (!call) throw new Error('no such call was made');
  call.answer.error(error);
}
