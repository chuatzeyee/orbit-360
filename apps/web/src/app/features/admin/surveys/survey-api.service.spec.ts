import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { SaveSurveyDraftRequest } from '@orbit360/contract';
import { SurveyApi } from './survey-api.service';
import { SURVEY, aDetail, aSummary, aVersion } from './testing/survey.testing';

const META = { requestId: 'req-1', timestamp: '2026-11-26T00:00:00.000Z' };

function setUp() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  return {
    api: TestBed.inject(SurveyApi),
    sent: TestBed.inject(HttpTestingController),
  };
}

describe('SurveyApi', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('reads the list at GET /api/v1/surveys with the page asked for, and hands on the page as sent', () => {
    const { api, sent } = setUp();
    const page = {
      items: [aSummary(1)],
      total: 25,
      page: 2,
      pageSize: 20,
      draftTotal: 4,
    };
    let got: unknown;

    api.list({ page: 2, pageSize: 20 }).subscribe((answer) => (got = answer));

    const request = sent.expectOne((r) => r.url === '/api/v1/surveys');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.toString()).toBe('page=2&pageSize=20');
    request.flush({ data: page, meta: META });
    expect(got).toEqual(page);
  });

  it('sends every filter the contract declares under its own name, and nothing for one left out', () => {
    const { api, sent } = setUp();

    api
      .list({
        page: 1,
        sort: 'title',
        direction: 'desc',
        search: 'year',
        status: 'PUBLISHED',
        includeArchived: true,
      })
      .subscribe();

    const request = sent.expectOne((r) => r.url === '/api/v1/surveys');
    expect(request.request.params.toString()).toBe(
      'page=1&sort=title&direction=desc&search=year&status=PUBLISHED&includeArchived=true',
    );
    request.flush({
      data: { items: [], total: 0, page: 1, pageSize: 20, draftTotal: 0 },
      meta: META,
    });
  });

  it('creates at POST /api/v1/surveys with the body as given, upper-case values untouched', () => {
    const { api, sent } = setUp();
    const body = {
      title: 'Team 360',
      description: null,
      displayMode: 'ALL_AT_ONCE',
    } as const;
    let got: unknown;

    api.create(body).subscribe((answer) => (got = answer));

    const request = sent.expectOne('/api/v1/surveys');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(body);
    request.flush(
      { data: aDetail(), meta: META },
      { status: 201, statusText: 'Created' },
    );
    expect(got).toEqual(aDetail());
  });

  it('reads one survey at GET /api/v1/surveys/:surveyId', () => {
    const { api, sent } = setUp();
    let got: unknown;

    api.get(SURVEY).subscribe((answer) => (got = answer));

    const request = sent.expectOne(`/api/v1/surveys/${SURVEY}`);
    expect(request.request.method).toBe('GET');
    request.flush({ data: aDetail(), meta: META });
    expect(got).toEqual(aDetail());
  });

  it('saves the whole draft at PUT /api/v1/surveys/:surveyId/draft, the body exactly as given', () => {
    const { api, sent } = setUp();
    const body: SaveSurveyDraftRequest = {
      editCounter: 7,
      title: 'Team 360',
      description: null,
      displayMode: 'SEQUENTIAL',
      sections: [
        {
          name: 'New section',
          description: null,
          questions: [
            {
              type: 'RATING',
              title: 'Listens',
              text: 'Listens to others.',
              selfText: null,
              category: 'Communication',
              isRequired: true,
              scale: {
                min: 1,
                max: 5,
                step: 1,
                minLabel: null,
                maxLabel: null,
              },
              ratingDisplay: 'STARS',
            },
          ],
        },
      ],
    };

    api.saveDraft(SURVEY, body).subscribe();

    const request = sent.expectOne(`/api/v1/surveys/${SURVEY}/draft`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(body);
    request.flush({ data: aDetail(), meta: META });
  });

  it('publishes at POST /api/v1/surveys/:surveyId/publish with the edit counter alone, and hands on the version', () => {
    const { api, sent } = setUp();
    let got: unknown;

    api
      .publish(SURVEY, { editCounter: 8 })
      .subscribe((answer) => (got = answer));

    const request = sent.expectOne(`/api/v1/surveys/${SURVEY}/publish`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ editCounter: 8 });
    request.flush(
      { data: aVersion(), meta: META },
      { status: 201, statusText: 'Created' },
    );
    expect(got).toEqual(aVersion());
  });
});
