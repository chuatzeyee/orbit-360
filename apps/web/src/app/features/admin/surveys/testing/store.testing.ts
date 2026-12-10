import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type {
  CreateSurveyRequest,
  SaveSurveyDraftRequest,
  SurveyDetail,
  SurveyId,
  SurveyTransitionRequest,
  SurveyVersionDetail,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import { SessionService } from '../../../../core/auth';
import { aPicturesApi } from '../images/survey-images.testing';
import { SurveyApi } from '../survey-api.service';
import { SurveyDraftStore } from '../survey-draft.store';
import { PRIYA, aDetail } from './survey.testing';

// A store over a stand-in for the API calls, for the specs of the steps and pages.
// Test sources only.

export interface Sent<Request, Answer> {
  readonly request: Request;
  readonly answer: Subject<Answer>;
}

export function aStoreSetUp() {
  const reads: Subject<SurveyDetail>[] = [];
  const saves: Sent<SaveSurveyDraftRequest, SurveyDetail>[] = [];
  const creates: Sent<CreateSurveyRequest, SurveyDetail>[] = [];
  const publications: Sent<SurveyTransitionRequest, SurveyVersionDetail>[] = [];
  const sent = <Request, Answer>(
    calls: Sent<Request, Answer>[],
    request: Request,
  ) => {
    const answer = new Subject<Answer>();
    calls.push({ request, answer });
    return answer;
  };
  const api = {
    get: () => {
      reads.push(new Subject<SurveyDetail>());
      return reads[reads.length - 1];
    },
    create: (request: CreateSurveyRequest) => sent(creates, request),
    saveDraft: (_: SurveyId, request: SaveSurveyDraftRequest) =>
      sent(saves, request),
    publish: (_: SurveyId, request: SurveyTransitionRequest) =>
      sent(publications, request),
  };
  const session = {
    person: signal({ id: PRIYA.id }),
    lastSavedAt: signal<Date | null>(null),
  };
  return {
    reads,
    saves,
    creates,
    publications,
    /** What a spec gives the test module so that a component finds this store. */
    providers: [
      SurveyDraftStore,
      { provide: SurveyApi, useValue: api },
      { provide: SessionService, useValue: session },
      // The picture editors of the steps and pages read no pictures over the network.
      aPicturesApi().provider,
    ],
    /** The store of the test module, holding the survey given as the server sent it. */
    opened(detail: SurveyDetail = aDetail()): SurveyDraftStore {
      const store = TestBed.inject(SurveyDraftStore);
      store.open(detail.id);
      reads.at(-1)?.next(detail);
      return store;
    },
    /** The store of the test module, holding a survey not yet created. */
    openedNew(): SurveyDraftStore {
      const store = TestBed.inject(SurveyDraftStore);
      store.open('new');
      return store;
    },
  };
}

/** Answers a call and ends it, as one answer from the server does. */
export function answer<Answer>(
  call: { readonly answer: Subject<Answer> },
  value: Answer,
): void {
  call.answer.next(value);
  call.answer.complete();
}
