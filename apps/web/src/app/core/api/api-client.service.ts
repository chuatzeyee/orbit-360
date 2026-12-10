import { DOCUMENT } from '@angular/common';
import {
  HttpClient,
  HttpErrorResponse,
  type HttpParams,
  type HttpResponse,
} from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_PREFIX } from '@orbit360/contract';
import {
  type Observable,
  catchError,
  from,
  map,
  of,
  retry,
  switchMap,
  throwError,
} from 'rxjs';
import { failureOf, fieldsOf, hadNoAnswer, handOver } from './api-failure';

/**
 * The one way the web client calls the API. Every call is to the
 * page's own origin by a relative address.
 *
 * What a caller gets: the `data` of the envelope, typed by the contract's type
 * for the operation; or, when the call is refused or fails, an `ApiFailure`
 * with the code, the message, the details and the request identifier; or a
 * `NoAnswer` when no answer arrived at all.
 *
 * What the layer never does: send again a request that was answered, or one
 * that changes data; leave the page, whatever the refusal;
 * read, hold or set a credential or the product's request header. The session
 * cookie is the browser's to send, and the header is added by the interceptor
 * of core/auth, which every call here passes through.
 *
 * The one repeat: a read that had no answer at all is sent once more.
 */
@Injectable({ providedIn: 'root' })
export class ApiClientService {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);

  get<T>(path: string, params?: HttpParams): Observable<T> {
    return this.call<T>('GET', path, { params }, ONCE_MORE_WITHOUT_AN_ANSWER);
  }

  post<T>(path: string, body: unknown): Observable<T> {
    return this.call<T>('POST', path, { body });
  }

  put<T>(path: string, body: unknown): Observable<T> {
    return this.call<T>('PUT', path, { body });
  }

  patch<T>(path: string, body: unknown): Observable<T> {
    return this.call<T>('PATCH', path, { body });
  }

  delete(path: string): Observable<void> {
    return this.call<unknown>('DELETE', path).pipe(map(() => undefined));
  }

  /**
   * Fetches a file like any other call and saves it from the answer, under
   * the name the answer gives. The browser is never sent
   * to an address of the file, so a download works under any sign-in
   * provider, and a refused one is handed over like any other refusal.
   *
   * The method is the contract's for the route. The download of an export is
   * a `POST` with no body, because it writes an audit entry; like every request that changes data it is sent once.
   */
  download(
    path: string,
    params?: HttpParams,
    method: 'GET' | 'POST' = 'GET',
  ): Observable<void> {
    return this.http
      .request(method, `${API_PREFIX}${path}`, {
        params,
        observe: 'response',
        responseType: 'blob',
      })
      .pipe(
        map((response) => this.save(response)),
        catchError((thrown: unknown) =>
          from(withBodyRead(thrown)).pipe(
            switchMap((readable) => throwError(() => handOver(readable))),
          ),
        ),
      );
  }

  private call<T>(
    method: string,
    path: string,
    options: { readonly body?: unknown; readonly params?: HttpParams } = {},
    repeats = 0,
  ): Observable<T> {
    return this.http
      .request(method, `${API_PREFIX}${path}`, {
        ...options,
        observe: 'response',
      })
      .pipe(
        retry({
          count: repeats,
          // Only where no answer arrived; an answer, whatever it says, stands.
          delay: (thrown: unknown) =>
            hadNoAnswer(thrown) ? of(thrown) : throwError(() => thrown),
        }),
        map((response) => dataOf<T>(response)),
        catchError((thrown: unknown) => throwError(() => handOver(thrown))),
      );
  }

  private save(response: HttpResponse<Blob>): void {
    if (response.body === null) {
      throw failureOf(response.status, null, response.headers);
    }
    const address = URL.createObjectURL(response.body);
    const link = this.document.createElement('a');
    link.href = address;
    link.download = fileNameOf(response.headers.get('Content-Disposition'));
    link.click();
    // Let go of the copy once the browser has taken it.
    setTimeout(() => URL.revokeObjectURL(address));
  }
}

/** How many times more a read is sent when it had no answer. */
const ONCE_MORE_WITHOUT_AN_ANSWER = 1;

/** The data of a success envelope; anything else in place of one is a failure. */
function dataOf<T>(response: HttpResponse<unknown>): T {
  const envelope = fieldsOf(response.body);
  const kept =
    envelope !== null &&
    'data' in envelope &&
    envelope['error'] === undefined &&
    fieldsOf(envelope['meta']) !== null;
  if (!kept) {
    throw failureOf(
      response.status,
      { meta: envelope?.['meta'] },
      response.headers,
    );
  }
  return envelope['data'] as T;
}

/** A refused download arrives as a file; its envelope is read out of it first. */
async function withBodyRead(thrown: unknown): Promise<unknown> {
  if (
    !(thrown instanceof HttpErrorResponse) ||
    !(thrown.error instanceof Blob)
  ) {
    return thrown;
  }
  const body: unknown = await thrown.error
    .text()
    .then((text) => JSON.parse(text) as unknown)
    .catch(() => null);
  return new HttpErrorResponse({
    error: body,
    headers: thrown.headers,
    status: thrown.status,
    statusText: thrown.statusText,
  });
}

const ENCODED_NAME = /filename\*\s*=\s*UTF-8''([^;]+)/i;
const PLAIN_NAME = /filename\s*=\s*(?:"([^"]*)"|([^;]+))/i;

/** The name a `Content-Disposition` header gives a file, without any path. */
function fileNameOf(disposition: string | null): string {
  const plain = PLAIN_NAME.exec(disposition ?? '');
  const given =
    decoded(ENCODED_NAME.exec(disposition ?? '')?.[1]) ??
    plain?.[1] ??
    plain?.[2];
  const name = given?.split(/[\\/]/).pop()?.trim();
  return name ? name : 'download';
}

function decoded(encoded: string | undefined): string | undefined {
  try {
    return encoded === undefined
      ? undefined
      : decodeURIComponent(encoded.trim());
  } catch {
    return undefined;
  }
}
