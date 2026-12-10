import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type {
  CreateSurveyRequest,
  QuestionId,
  SaveSurveyDraftRequest,
  SectionId,
  SurveyDetail,
  SurveyId,
  SurveyTransitionRequest,
  SurveyVersionDetail,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import { ApiFailure } from '../../../core/api/api-failure';
import { SessionService } from '../../../core/auth';
import { SurveyApi } from './survey-api.service';
import { SurveyDraftStore } from './survey-draft.store';
import { PRIYA, aDetail, anId } from './testing/survey.testing';

/**
 * What the specs of the survey draft store share: a stand-in for the API calls, each recorded and answered by the test, and ways to answer or fail a call.
 */

export interface Call<Request, Answer> {
  readonly surveyId?: SurveyId;
  readonly request: Request;
  readonly answer: Subject<Answer>;
}

/** A stand-in for the API calls: every call is recorded and answered by the test. */
export function setUp() {
  const reads: Call<undefined, SurveyDetail>[] = [];
  const creates: Call<CreateSurveyRequest, SurveyDetail>[] = [];
  const saves: Call<SaveSurveyDraftRequest, SurveyDetail>[] = [];
  const publications: Call<SurveyTransitionRequest, SurveyVersionDetail>[] = [];
  const record =
    <Request, Answer>(calls: Call<Request, Answer>[]) =>
    (surveyId: SurveyId | undefined, request: Request) => {
      const answer = new Subject<Answer>();
      calls.push({ surveyId, request, answer });
      return answer;
    };
  const api: Pick<SurveyApi, 'get' | 'create' | 'saveDraft' | 'publish'> = {
    get: (surveyId) => record(reads)(surveyId, undefined),
    create: (request) => record(creates)(undefined, request),
    saveDraft: record(saves),
    publish: record(publications),
  };
  const session = {
    person: signal({ id: PRIYA.id }),
    lastSavedAt: signal<Date | null>(null),
  };
  TestBed.configureTestingModule({
    providers: [
      SurveyDraftStore,
      { provide: SurveyApi, useValue: api },
      { provide: SessionService, useValue: session },
    ],
  });
  const store = TestBed.inject(SurveyDraftStore);
  return {
    store,
    session,
    reads,
    creates,
    saves,
    publications,
    /** Opens a survey and answers the read with it. */
    opened(detail: SurveyDetail = aDetail()) {
      store.open(detail.id);
      reads.at(-1)?.answer.next(detail);
      return store;
    },
  };
}

export const answered = <Answer>(
  call: { readonly answer: Subject<Answer> } | undefined,
  answer: Answer,
) => {
  call?.answer.next(answer);
  call?.answer.complete();
};
export const failed = (
  call: { readonly answer: { error(error: unknown): void } } | undefined,
  error: unknown,
) => call?.answer.error(error);
export const broken = new ApiFailure(
  500,
  'INTERNAL_ERROR',
  'Broken.',
  undefined,
  'req-42',
);
export const [A, Q1] = [anId<SectionId>(1), anId<QuestionId>(101)];
