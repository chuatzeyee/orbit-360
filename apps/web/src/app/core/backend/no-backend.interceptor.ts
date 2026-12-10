import {
  HttpErrorResponse,
  type HttpEvent,
  type HttpInterceptorFn,
  HttpResponse,
} from '@angular/common/http';
import {
  API_PREFIX,
  type FailureEnvelope,
  type PublicConfiguration,
  type ResponseMeta,
  type SuccessEnvelope,
} from '@orbit360/contract';
import { type Observable, catchError, of, throwError } from 'rxjs';

/**
 * This edition is served as static files and, at this stage, has no backend. The two
 * reads every page load begins with are still sent. Where no API answers them (no
 * answer at all, or an answer that is not the API's envelope, which is what a static
 * host gives), they are answered here as an API with nobody signed in would answer:
 * the public configuration, and a refusal as unauthenticated. The sign-in page is then
 * shown, instead of a page that says the sign-in could not be checked.
 *
 * Every other call, and any answer an API did give, passes through untouched. The
 * demonstration backend replaces this file.
 */
export const noBackendInterceptor: HttpInterceptorFn = (request, next) => {
  const stand = request.method === 'GET' ? STAND_INS[request.url] : undefined;
  if (!stand) {
    return next(request);
  }
  return next(request).pipe(
    catchError((error: unknown) =>
      answeredByAnApi(error) ? throwError(() => error) : stand(request.url),
    ),
  );
};

type StandIn = (url: string) => Observable<HttpEvent<unknown>>;

const PUBLIC_CONFIGURATION: PublicConfiguration = {
  signInProvider: 'LOCAL',
  environment: 'static',
  supportContact: null,
};

const STAND_INS: Readonly<Record<string, StandIn | undefined>> = {
  [`${API_PREFIX}/public-config`]: (url) => {
    const body: SuccessEnvelope<PublicConfiguration> = {
      data: PUBLIC_CONFIGURATION,
      meta: meta(),
    };
    return of(new HttpResponse({ status: 200, url, body }));
  },
  [`${API_PREFIX}/users/me`]: (url) => {
    const error: FailureEnvelope = {
      data: null,
      error: {
        code: 'UNAUTHENTICATED',
        message: 'Nobody is signed in.',
      },
      meta: meta(),
    };
    return throwError(
      () => new HttpErrorResponse({ status: 401, url, error }),
    );
  },
};

function meta(): ResponseMeta {
  return {
    requestId: 'static' as ResponseMeta['requestId'],
    timestamp: new Date().toISOString() as ResponseMeta['timestamp'],
  };
}

/** True where the failure carries the API's own envelope: an API is there, and it refused. */
function answeredByAnApi(error: unknown): boolean {
  const body: unknown =
    error instanceof HttpErrorResponse ? error.error : null;
  return (
    typeof body === 'object' &&
    body !== null &&
    typeof (body as { error?: unknown }).error === 'object' &&
    (body as { error?: unknown }).error !== null &&
    typeof (body as { meta?: unknown }).meta === 'object' &&
    (body as { meta?: unknown }).meta !== null
  );
}
