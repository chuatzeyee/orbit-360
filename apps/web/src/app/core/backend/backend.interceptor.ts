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
import { readBackendMode } from './backend-mode';
import { DemoKeeping } from './demo-keeping';
import { PLATFORM_AUTH } from './platform-seam';

/**
 * This edition is served as static files: there is no server of its own.
 * Every request under the API prefix is answered here and never passed on as
 * it is. Anything else (there is nothing else) passes through.
 *
 * A tab is answered by one of two backends, chosen by its mode. The
 * demonstration runs inside the browser on invented data, and nothing a
 * visitor does leaves the page. The platform asks the database of a signed-in
 * person's workspace. Each is loaded at the first request that needs it, so
 * neither is in the first download and a visitor of one never fetches the
 * other.
 */
export const backendInterceptor: HttpInterceptorFn = (request, next) => {
  const path = pathUnderApi(request.url);
  if (path === null) {
    return next(request);
  }
  const asked = requestOf(request, path);
  if (readBackendMode() === 'platform') {
    const auth = inject(PLATFORM_AUTH);
    return from(
      import('./platform/platform-backend').then(({ answer }) =>
        answer(asked, auth),
      ),
      // Not announced: what a workspace is given is said to nobody but the page that asked.
    ).pipe(map((answered) => eventOf(request, answered)));
  }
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
 * No answer of the demonstration comes back as the request went, so a
 * browser's network panel shows none under the API's address. Each is
 * announced on the document instead: the end-to-end journeys read every
 * answer this way. Nothing in the application listens. The platform's
 * answers are real data and are never announced.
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
