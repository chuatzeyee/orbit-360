import {
  HttpErrorResponse,
  HttpHeaders,
  HttpResponse,
  type HttpEvent,
  type HttpInterceptorFn,
  type HttpRequest,
} from '@angular/common/http';
import { InjectionToken, inject } from '@angular/core';
import { API_PREFIX } from '@orbit360/contract';
import { from, map, of } from 'rxjs';
import { FIXTURE } from '../fixture/fixture-door';
import type { FixtureDoor } from '../fixture/fixture-seam';
import type { BackendAnswer, BackendRequest } from './answers';
import { readBackendMode } from './backend-mode';
import { answerNobody } from './none-answers';
import { PLATFORM_AUTH } from './platform-seam';

/** The door of the test-only build, or `null` in the build that ships. Replaced in tests. */
export const FIXTURE_DOOR = new InjectionToken<FixtureDoor | null>(
  'fixture door',
  { providedIn: 'root', factory: () => FIXTURE },
);

/**
 * Settles before the first request of a tab of the platform is answered: at
 * an organisation's address it is how the organisation is entered. Nothing
 * to wait for unless something is provided.
 */
export const BEFORE_PLATFORM = new InjectionToken<() => Promise<void>>(
  'before the platform answers',
  { providedIn: 'root', factory: () => () => Promise.resolve() },
);

/**
 * Orbit is served as static files: there is no server of its own. Every
 * request under the API prefix is answered here and never passed on as it
 * is. Anything else (there is nothing else) passes through.
 *
 * A tab of a signed-in account is answered by the platform: the database of
 * the organisation it is in, loaded at the first request that needs it. A
 * tab in which nobody is signed in asks three small things, answered from
 * the first download with nothing fetched. The test-only build has a third
 * backend behind its door, which the shipped build does not hold.
 */
export const backendInterceptor: HttpInterceptorFn = (request, next) => {
  const path = pathUnderApi(request.url);
  if (path === null) {
    return next(request);
  }
  const asked = requestOf(request, path);
  if (readBackendMode() === 'platform') {
    const auth = inject(PLATFORM_AUTH);
    const before = inject(BEFORE_PLATFORM);
    return from(
      before()
        .then(() => import('./platform/platform-backend'))
        .then(({ answer }) => answer(asked, auth)),
      // Not announced: what an organisation is given is said to nobody but the page that asked.
    ).pipe(map((answered) => eventOf(request, answered)));
  }
  const door = inject(FIXTURE_DOOR);
  return (door ? from(door.answer(asked)) : of(answerNobody(asked))).pipe(
    map((answered) => eventOf(request, answered)),
  );
};

/**
 * The address after the API prefix, without its query; `null` for an address
 * that is not the API's. The prefix is read from the path alone, so the
 * folder the application is served from plays no part.
 */
function pathUnderApi(url: string): string | null {
  const { pathname } = new URL(url, 'http://orbit.invalid');
  return pathname.startsWith(`${API_PREFIX}/`)
    ? pathname.slice(API_PREFIX.length)
    : null;
}

function requestOf(request: HttpRequest<unknown>, path: string): BackendRequest {
  const query = new Map<string, string[]>();
  const add = (name: string, value: string): void => {
    query.set(name, [...(query.get(name) ?? []), value]);
  };
  // A query may be written in the address, given as parameters, or both.
  new URL(request.url, 'http://orbit.invalid').searchParams.forEach(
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
  answer: BackendAnswer,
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
