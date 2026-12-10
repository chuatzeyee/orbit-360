import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type {
  SaveReviewSessionAnswersRequest,
  SubmitReviewSessionRequest,
} from '@orbit360/contract';
import { type Observable, firstValueFrom } from 'rxjs';
import { ApiFailure, NoAnswer } from '../../../core/api/api-failure';
import { ReviewSessionApi } from './review-session.api';
import {
  RAJESH,
  SESSION,
  STATEMENTS,
  TAN,
} from './testing/review-session.fixture';

const META = { requestId: 'req-7', timestamp: '2026-11-26T02:42:00.000Z' };
const BASE = `/api/v1/review-sessions/${SESSION}`;

function setUp() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  return {
    api: TestBed.inject(ReviewSessionApi),
    sent: TestBed.inject(HttpTestingController),
  };
}

function outcomeOf<T>(call: Observable<T>) {
  return firstValueFrom(call).then(
    (data) => ({ data, failure: undefined }),
    (failure: unknown) => ({ data: undefined, failure }),
  );
}

describe('ReviewSessionApi: the routes, through the access layer', () => {
  it('opens a review session at GET /review-sessions/:reviewSessionId', async () => {
    const { api, sent } = setUp();

    const outcome = outcomeOf(api.open(SESSION));
    const request = sent.expectOne(BASE);
    request.flush({ data: { id: SESSION }, meta: META });

    expect(request.request.method).toBe('GET');
    expect(request.request.body).toBeNull();
    expect((await outcome).data).toEqual({ id: SESSION });
  });

  it('one PATCH carries the changes of several reviewees', async () => {
    const { api, sent } = setUp();
    const save: SaveReviewSessionAnswersRequest = {
      members: [TAN, RAJESH].map((assignmentId) => ({
        assignmentId,
        saveCounter: 2,
        answers: [
          {
            questionId: STATEMENTS[0].id,
            numericValue: 4,
            textValue: null,
            selectedOptionIds: null,
          },
        ],
      })),
    };
    const result = { savedAt: META.timestamp, members: [], refused: [] };

    const outcome = outcomeOf(api.save(SESSION, save));
    const request = sent.expectOne(`${BASE}/answers`);
    request.flush({ data: result, meta: META });

    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual(save);
    expect((await outcome).data).toEqual(result);
  });

  it('submits every reviewee at POST /review-sessions/:reviewSessionId/submit', async () => {
    const { api, sent } = setUp();
    const body: SubmitReviewSessionRequest = {
      members: [
        { assignmentId: TAN, saveCounter: 3 },
        { assignmentId: RAJESH, saveCounter: 1 },
      ],
    };

    const outcome = outcomeOf(api.submitAll(SESSION, body));
    const request = sent.expectOne(`${BASE}/submit`);
    request.flush({
      data: { state: 'SUBMITTED', submissions: [] },
      meta: META,
    });

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(body);
    expect((await outcome).data).toEqual({
      state: 'SUBMITTED',
      submissions: [],
    });
  });

  it('submits one reviewee at POST /review-sessions/:reviewSessionId/members/:assignmentId/submit', async () => {
    const { api, sent } = setUp();

    const outcome = outcomeOf(
      api.submitMember(SESSION, TAN, { saveCounter: 5 }),
    );
    const request = sent.expectOne(`${BASE}/members/${TAN}/submit`);
    request.flush({
      data: { state: 'PARTLY_SUBMITTED', submissions: [] },
      meta: META,
    });

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ saveCounter: 5 });
    expect((await outcome).data).toEqual({
      state: 'PARTLY_SUBMITTED',
      submissions: [],
    });
  });

  it('a refusal is handed over as an ApiFailure with its code and request identifier', async () => {
    const { api, sent } = setUp();

    const outcome = outcomeOf(api.open(SESSION));
    sent.expectOne(BASE).flush(
      {
        error: { code: 'NOT_FOUND', message: 'Not found.' },
        meta: { requestId: 'req-404', timestamp: META.timestamp },
      },
      { status: 404, statusText: 'Not Found' },
    );

    const { failure } = await outcome;
    expect(failure).toBeInstanceOf(ApiFailure);
    expect((failure as ApiFailure).code).toBe('NOT_FOUND');
    expect((failure as ApiFailure).requestId).toBe('req-404');
  });

  it('no answer at all is handed over as NoAnswer', async () => {
    const { api, sent } = setUp();

    const outcome = outcomeOf(api.save(SESSION, { members: [] }));
    sent.expectOne(`${BASE}/answers`).error(new ProgressEvent('error'));

    expect((await outcome).failure).toBeInstanceOf(NoAnswer);
  });
});
