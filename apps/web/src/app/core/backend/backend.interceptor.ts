import {
  HttpErrorResponse,
  HttpHeaders,
  HttpResponse,
  type HttpEvent,
  type HttpInterceptorFn,
  type HttpRequest,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { API_PREFIX } from '@orbit360/contract';
import { from, map } from 'rxjs';
import type { DemoAnswer, DemoRequest } from './demo/answers';
import { DemoKeeping } from './demo-keeping';

/**
 * This edition is served as static files: there is no server. Every request
 * under the API prefix is answered here, inside the browser, by the
 * demonstration's backend, and is never passed on, so nothing a visitor does
 * leaves the page. Anything else (there is nothing else) passes through.
 *
 * The backend, with the rules it runs and the invented data, is loaded when
 * the first request is made, which keeps it out of the first download.
 */
export const backendInterceptor: HttpInterceptorFn = (request, next) => {
  const path = pathUnderApi(request.url);
  if (path === null) {
    return next(request);
  }
  const asked = requestOf(request, path);
  const keeping = inject(DemoKeeping);
  return from(import('./demo/demo-backend')).pipe(
    map(({ answer, lasting }) => {
      const answered = answer(asked);
      // Said before the answer is handed on: a visitor whose browser keeps
      // nothing is told so on the page that the answer draws.
      keeping.lasting.set(lasting());
      return eventOf(request, announced(asked, answered));
    }),
  );
};

/** The name of the event that says what was answered. */
export const ANSWERED_EVENT = 'orbit360:answered';

/**
 * No answer crosses the network, so a browser's network panel shows none.
 * Each is announced on the document instead, for whoever wants to see what a
 * signed-in person was given: the end-to-end journeys read every answer this
 * way. Nothing in the application listens.
 */
function announced(asked: DemoRequest, answer: DemoAnswer): DemoAnswer {
  if (typeof document !== 'undefined') {
    document.dispatchEvent(
      new CustomEvent(ANSWERED_EVENT, {
        detail: {
          method: asked.method,
          path: asked.path,
          status: answer.status,
          body: answer.body,
        },
      }),
    );
  }
  return answer;
}

/**
 * The address after the API prefix, without its query; `null` for an address
 * that is not the API's. The prefix is read from the path alone, so the
 * folder the application is served from plays no part.
 */
function pathUnderApi(url: string): string | null {
  const { pathname } = new URL(url, 'http://demonstration.invalid');
  return pathname.startsWith(`${API_PREFIX}/`)
    ? pathname.slice(API_PREFIX.length)
    : null;
}

function requestOf(request: HttpRequest<unknown>, path: string): DemoRequest {
  const query = new Map<string, string[]>();
  const add = (name: string, value: string): void => {
    query.set(name, [...(query.get(name) ?? []), value]);
  };
  // A query may be written in the address, given as parameters, or both.
  new URL(request.url, 'http://demonstration.invalid').searchParams.forEach(
    (value, name) => add(name, value),
  );
  for (const name of request.params.keys()) {
    (request.params.getAll(name) ?? []).forEach((value) => add(name, value));
  }
  return {
    method: request.method,
    path,
    query,
    // As the wire would carry it: the backend shares nothing with the page.
    body:
      request.body == null
        ? null
        : (JSON.parse(JSON.stringify(request.body)) as unknown),
  };
}

/** The answer as the HTTP client would have had it from a server; a refusal is thrown, as there. */
function eventOf(
  request: HttpRequest<unknown>,
  answer: DemoAnswer,
): HttpEvent<unknown> {
  const headers = new HttpHeaders(answer.headers);
  const url = request.urlWithParams;
  if (answer.status < 400) {
    return new HttpResponse({
      status: answer.status,
      url,
      headers,
      body: answer.body,
    });
  }
  throw new HttpErrorResponse({
    status: answer.status,
    url,
    headers,
    // A caller that asked for a file is handed a refusal as a file too.
    error:
      request.responseType === 'blob'
        ? new Blob([JSON.stringify(answer.body)], { type: 'application/json' })
        : answer.body,
  });
}
