import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type {
  AssignmentId,
  QuestionId,
  SaveAnswersRequest,
  SaveAnswersResult,
} from '@orbit360/contract';
import { type Observable, firstValueFrom } from 'rxjs';
import { ApiFailure, NoAnswer } from '../../../core/api/api-failure';
import { AssignmentsApi } from './assignments.api';

const ASSIGNMENT = '11111111-1111-4111-8111-111111111111' as AssignmentId;
const QUESTION = '22222222-2222-4222-8222-222222222222' as QuestionId;
const META = { requestId: 'req-7', timestamp: '2026-11-26T02:42:00.000Z' };

function setUp() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  return {
    api: TestBed.inject(AssignmentsApi),
    sent: TestBed.inject(HttpTestingController),
  };
}

/** What a call ends in: its data, or the failure it was handed. */
function outcomeOf<T>(call: Observable<T>) {
  return firstValueFrom(call).then(
    (data) => ({ data, failure: undefined }),
    (failure: unknown) => ({ data: undefined, failure }),
  );
}

describe('AssignmentsApi: the four calls of the rater', () => {
  it('reads the landing page at GET /assignments/mine', async () => {
    const { api, sent } = setUp();
    const page = { items: [], today: '2026-11-26' };

    const outcome = outcomeOf(api.landing());
    const request = sent.expectOne('/api/v1/assignments/mine');
    request.flush({ data: page, meta: META });

    expect(request.request.method).toBe('GET');
    expect(request.request.body).toBeNull();
    expect((await outcome).data).toEqual(page);
  });

  it('opens one assignment at GET /assignments/:assignmentId', async () => {
    const { api, sent } = setUp();

    const outcome = outcomeOf(api.open(ASSIGNMENT));
    const request = sent.expectOne(`/api/v1/assignments/${ASSIGNMENT}`);
    request.flush({ data: { id: ASSIGNMENT }, meta: META });

    expect(request.request.method).toBe('GET');
    expect((await outcome).data).toEqual({ id: ASSIGNMENT });
  });

  it('saves at PATCH /assignments/:assignmentId/answers with the request as its body', async () => {
    const { api, sent } = setUp();
    const save: SaveAnswersRequest = {
      saveCounter: 4,
      answers: [
        {
          questionId: QUESTION,
          numericValue: 3,
          textValue: null,
          selectedOptionIds: null,
        },
      ],
    };

    const outcome = outcomeOf(api.save(ASSIGNMENT, save));
    const request = sent.expectOne(`/api/v1/assignments/${ASSIGNMENT}/answers`);
    request.flush({
      data: {
        savedAt: '2026-11-26T02:42:00.000Z',
        status: 'IN_PROGRESS',
        saveCounter: 5,
        refused: [],
      },
      meta: META,
    });

    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual(save);
    expect((await outcome).data).toEqual({
      savedAt: '2026-11-26T02:42:00.000Z',
      status: 'IN_PROGRESS',
      saveCounter: 5,
      refused: [],
    });
  });

  it('a save that stored nothing is read with its time kept as null', async () => {
    const { api, sent } = setUp();
    const nothingStored: SaveAnswersResult = {
      savedAt: null,
      status: 'PENDING',
      saveCounter: 0,
      refused: [{ questionId: QUESTION, reason: 'RATING_NOT_ON_SCALE' }],
    };

    const outcome = outcomeOf(
      api.save(ASSIGNMENT, { saveCounter: 0, answers: [] }),
    );
    sent
      .expectOne(`/api/v1/assignments/${ASSIGNMENT}/answers`)
      .flush({ data: nothingStored, meta: META });

    const { data } = await outcome;
    expect(data?.savedAt).toBeNull();
    expect(data).toEqual(nothingStored);
  });

  it('submits at POST /assignments/:assignmentId/submit with the save counter', async () => {
    const { api, sent } = setUp();

    const outcome = outcomeOf(api.submit(ASSIGNMENT, { saveCounter: 9 }));
    const request = sent.expectOne(`/api/v1/assignments/${ASSIGNMENT}/submit`);
    request.flush({
      data: { assignment: { id: ASSIGNMENT }, wasAlreadySubmitted: false },
      meta: META,
    });

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ saveCounter: 9 });
    expect((await outcome).data).toEqual({
      assignment: { id: ASSIGNMENT },
      wasAlreadySubmitted: false,
    });
  });

  it('a refusal arrives as an ApiFailure with its code and details untouched', async () => {
    const { api, sent } = setUp();
    const details = { assignmentIds: [ASSIGNMENT] };

    const outcome = outcomeOf(api.submit(ASSIGNMENT, { saveCounter: 2 }));
    sent.expectOne(`/api/v1/assignments/${ASSIGNMENT}/submit`).flush(
      {
        data: null,
        error: {
          code: 'ASSIGNMENT_OUT_OF_DATE',
          message: 'A sentence from the server.',
          details,
        },
        meta: META,
      },
      { status: 409, statusText: 'Conflict' },
    );

    const { failure } = await outcome;
    expect(failure).toBeInstanceOf(ApiFailure);
    expect((failure as ApiFailure).code).toBe('ASSIGNMENT_OUT_OF_DATE');
    expect((failure as ApiFailure).details).toEqual(details);
    expect((failure as ApiFailure).requestId).toBe('req-7');
  });

  it('no answer at all arrives as NoAnswer, and a save is not sent a second time', async () => {
    const { api, sent } = setUp();

    const outcome = outcomeOf(
      api.save(ASSIGNMENT, { saveCounter: 0, answers: [] }),
    );
    sent
      .expectOne(`/api/v1/assignments/${ASSIGNMENT}/answers`)
      .error(new ProgressEvent('error'));

    expect((await outcome).failure).toBeInstanceOf(NoAnswer);
    sent.verify();
  });
});
