import type { Type } from '@angular/core';
import { NO_NOTICE } from '../../../data-protection/testing/no-notice';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type {
  AssignmentId,
  LandingPage,
  ReviewSessionDetail,
  SaveReviewSessionAnswersRequest,
  SaveReviewSessionAnswersResult,
  SubmitReviewSessionMemberRequest,
  SubmitReviewSessionRequest,
  SubmitReviewSessionResult,
} from '@orbit360/contract';
import { Subject } from 'rxjs';
import { AssignmentsApi } from '../../data/assignments.api';
import { ReviewSessionApi } from '../review-session.api';
import { ReviewSessionStore } from '../review-session.store';
import { AT_10_42, SESSION, aSession } from './review-session.fixture';

// A stand-in for the access layer, for this folder's specs: it records every call and
// answers when the test says so. Test sources only.

export interface Save {
  readonly at: number;
  readonly request: SaveReviewSessionAnswersRequest;
  readonly answer: Subject<SaveReviewSessionAnswersResult>;
}

export interface Submission {
  /** The member named in the address of the route; null for the route. */
  readonly one: AssignmentId | null;
  readonly request:
    | SubmitReviewSessionRequest
    | SubmitReviewSessionMemberRequest;
  readonly answer: Subject<SubmitReviewSessionResult>;
}

export interface StubbedApi {
  readonly opened: Subject<ReviewSessionDetail>[];
  readonly saves: Save[];
  readonly submissions: Submission[];
  readonly landings: Subject<LandingPage>[];
  readonly providers: readonly unknown[];
}

export function stubApi(): StubbedApi {
  const opened: Subject<ReviewSessionDetail>[] = [];
  const saves: Save[] = [];
  const submissions: Submission[] = [];
  const landings: Subject<LandingPage>[] = [];
  const recorded = <T>(list: Subject<T>[]): Subject<T> => {
    const answer = new Subject<T>();
    list.push(answer);
    return answer;
  };
  const submit =
    (one: AssignmentId | null) =>
    (request: Submission['request']): Subject<SubmitReviewSessionResult> => {
      const answer = new Subject<SubmitReviewSessionResult>();
      submissions.push({ one, request, answer });
      return answer;
    };
  const api: Pick<
    ReviewSessionApi,
    'open' | 'save' | 'submitAll' | 'submitMember'
  > = {
    open: () => recorded(opened),
    save: (_id, request) => {
      const answer = new Subject<SaveReviewSessionAnswersResult>();
      saves.push({ at: Date.now(), request, answer });
      return answer;
    },
    submitAll: (_id, request) => submit(null)(request),
    submitMember: (_id, assignmentId, request) => submit(assignmentId)(request),
  };
  return {
    opened,
    saves,
    submissions,
    landings,
    providers: [
      NO_NOTICE,
      { provide: ReviewSessionApi, useValue: api },
      {
        provide: AssignmentsApi,
        useValue: { landing: () => recorded(landings) },
      },
    ],
  };
}

/** The server confirms a save: every answer stored, each member's counter advanced by one. */
export function confirm(save: Save, at = AT_10_42): void {
  save.answer.next({
    savedAt: at,
    members: save.request.members.map(({ assignmentId, saveCounter }) => ({
      assignmentId,
      status: 'IN_PROGRESS',
      saveCounter: saveCounter + 1,
    })),
    refused: [],
  });
  save.answer.complete();
}

/** A store with the review session of `detail` open, and the calls it has made. */
export function openStore(detail: ReviewSessionDetail = aSession()) {
  const api = stubApi();
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      ReviewSessionStore,
      ...(api.providers as []),
    ],
  });
  const store = TestBed.inject(ReviewSessionStore);
  store.load(SESSION);
  api.opened[0].next(detail);
  return { store, api };
}

/** A component of the form, drawn with its inputs after `openStore`, which it then injects. */
export function draw<T>(
  component: Type<T>,
  inputs: Readonly<Record<string, unknown>> = {},
): ComponentFixture<T> {
  // The unit runner's document has the dialog element without its modal behaviour.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
  const fixture = TestBed.createComponent(component);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  // On the page before it is first drawn, so that what takes focus when it appears can.
  document.body.appendChild(fixture.nativeElement as HTMLElement);
  fixture.detectChanges();
  return fixture;
}
