import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type {
  ReportTemplateVersionId,
  SurveyVersionId,
} from '@orbit360/contract';
import {
  STANDARD_DEFINITION,
  SURVEY_ID,
  TEMPLATE_ID,
  aDetail,
  aSummary,
} from '../testing/templates.testing';
import { ReportTemplatesApi } from './report-templates.api';

const META = { requestId: 'req-1', timestamp: '2026-12-01T00:00:00.000Z' };

function setUp() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  return {
    api: TestBed.inject(ReportTemplatesApi),
    sent: TestBed.inject(HttpTestingController),
  };
}

describe('ReportTemplatesApi', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('reads a page of templates with the search asked for and hands it on as sent', () => {
    const { api, sent } = setUp();
    const page = { items: [aSummary()], total: 1, page: 1, pageSize: 20 };
    let got: unknown;

    api
      .list({ page: 1, pageSize: 20, search: 'lead' })
      .subscribe((a) => (got = a));

    const request = sent.expectOne((r) => r.url === '/api/v1/report-templates');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.toString()).toBe(
      'page=1&pageSize=20&search=lead',
    );
    request.flush({ data: page, meta: META });
    expect(got).toEqual(page);
  });

  it('creates a template for one survey, a copy of the standard', () => {
    const { api, sent } = setUp();
    const body = {
      name: 'Team 360 report',
      description: null,
      surveyId: SURVEY_ID,
      copyFromVersionId: null,
    };

    api.create(body).subscribe();

    const request = sent.expectOne('/api/v1/report-templates');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(body);
    request.flush({ data: aDetail(), meta: META });
  });

  it('the routes use their own addresses and methods', () => {
    const { api, sent } = setUp();
    const save = {
      editCounter: 3,
      name: 'Team 360 report',
      description: null,
      definition: STANDARD_DEFINITION,
    };

    api.get(TEMPLATE_ID).subscribe();
    api.saveDraft(TEMPLATE_ID, save).subscribe();
    api.startDraft(TEMPLATE_ID).subscribe();
    api.publish(TEMPLATE_ID, { editCounter: 3 }).subscribe();
    api.version(TEMPLATE_ID, 'v-2' as ReportTemplateVersionId).subscribe();

    const base = `/api/v1/report-templates/${TEMPLATE_ID}`;
    expect(sent.expectOne({ url: base, method: 'GET' })).toBeTruthy();
    const put = sent.expectOne({ url: `${base}/draft`, method: 'PUT' });
    expect(put.request.body).toEqual(save);
    expect(
      sent.expectOne({ url: `${base}/draft`, method: 'POST' }),
    ).toBeTruthy();
    const publish = sent.expectOne({ url: `${base}/publish`, method: 'POST' });
    expect(publish.request.body).toEqual({ editCounter: 3 });
    expect(
      sent.expectOne({ url: `${base}/versions/v-2`, method: 'GET' }),
    ).toBeTruthy();
  });

  it('reads the published surveys a template can be for, and one survey version', () => {
    const { api, sent } = setUp();

    api.publishedSurveys().subscribe();
    api.survey(SURVEY_ID).subscribe();
    api.surveyVersion('sv-1' as SurveyVersionId).subscribe();

    const list = sent.expectOne((r) => r.url === '/api/v1/surveys');
    expect(list.request.params.toString()).toBe(
      'page=1&pageSize=100&status=PUBLISHED',
    );
    expect(sent.expectOne(`/api/v1/surveys/${SURVEY_ID}`).request.method).toBe(
      'GET',
    );
    expect(sent.expectOne('/api/v1/survey-versions/sv-1').request.method).toBe(
      'GET',
    );
  });
});
