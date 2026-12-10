import {
  HttpErrorResponse,
  type HttpInterceptorFn,
} from '@angular/common/http';
import { inject } from '@angular/core';
import {
  API_PREFIX,
  CHANGE_REQUEST_HEADER,
  CHANGE_REQUEST_HEADER_VALUE,
  type ErrorCode,
} from '@orbit360/contract';
import {
  type Observable,
  catchError,
  from,
  of,
  switchMap,
  take,
  throwError,
} from 'rxjs';
import { refusalOf } from './refusal';
import { SessionService } from './session.service';

// Every call to the API is to this prefix on the product's own origin.
const API = `${API_PREFIX}/`;

// The session service's own calls. A refusal of one of these is for it to judge:
// nobody signed in on first load, or a sign-out that found the session already gone.
const OWN_CALLS = [`${API_PREFIX}/users/me`, `${API_PREFIX}/auth/sign-out`];

// A call under here carries a password, so it is never sent a second time.
const WITH_A_PASSWORD = `${API_PREFIX}/auth/`;

/**
 * Every call to the API carries the product's own request header, without which the
 * server refuses a change, and the browser's credentials. This sets no
 * credential itself: the session is a cookie that no script can read.
 *
 * When a call is refused because the session has ended, the session service is told,
 * which opens the signed-out dialog once. The call is then held: nothing is
 * sent while the dialog is open, and it is sent once more only when the same person
 * has signed in again. For anyone else the session service loads the address afresh,
 * and the held call goes with the page. Every other refusal is handed to its caller
 * unchanged, and nothing else is ever sent a second time.
 *
 * A download is held and sent again like any other call: its refusal arrives as
 * a file, so the code is read out of the file before anything is decided.
 */
export const sessionInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(API)) {
    return next(request);
  }
  const session = inject(SessionService);
  const call = request.clone({
    withCredentials: true,
    setHeaders: { [CHANGE_REQUEST_HEADER]: CHANGE_REQUEST_HEADER_VALUE },
  });
  return next(call).pipe(
    catchError((error: unknown) =>
      codeOf(error).pipe(
        switchMap((code) => {
          const handOver = throwError(() => error);
          if (code !== 'UNAUTHENTICATED' || OWN_CALLS.includes(request.url)) {
            return handOver;
          }
          session.sessionEnded();
          if (!session.ended() || request.url.startsWith(WITH_A_PASSWORD)) {
            return handOver;
          }
          return session.restored.pipe(
            take(1),
            switchMap(() =>
              next(call).pipe(
                catchError((again: unknown) =>
                  codeOf(again).pipe(
                    switchMap((second) => {
                      if (second === 'UNAUTHENTICATED') {
                        session.sessionEnded();
                      }
                      return throwError(() => again);
                    }),
                  ),
                ),
              ),
            ),
          );
        }),
      ),
    ),
  );
};

/**
 * The code of a refusal: at once where the answer is the envelope, and after the file
 * has been read where a download was refused, which arrives as a file.
 */
function codeOf(error: unknown): Observable<ErrorCode | null> {
  const body = error instanceof HttpErrorResponse ? error.error : null;
  if (!(body instanceof Blob)) {
    return of(refusalOf(error).code);
  }
  return from(
    body
      .text()
      .then((text) => refusalOf({ error: JSON.parse(text) as unknown }).code)
      .catch(() => null),
  );
}
