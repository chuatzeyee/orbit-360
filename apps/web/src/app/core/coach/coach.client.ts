import type { CoachRequest, CoachTurn } from '@orbit360/contract';
import type { PlatformConfig } from '../backend/platform-config';
import type { PlatformAuth } from '../backend/platform-seam';
import { coachAnswerFrom, coachRefusalFrom } from './coach-answer';

/**
 * The one call of the AI coach: a POST to the function that holds the
 * provider's key. The browser holds no key and calls no model. The request
 * carries the caller's own token, the organisation, the cycle and the
 * conversation, and never a reviewee: the function reads the caller's own
 * released report itself.
 *
 * Every way this can go wrong ends as a refusal the page has words for. It
 * never throws, never retries a turn by itself and never calls anything else
 * in the function's place.
 */

/** How long a reply is waited for. The function gives the provider 20 seconds. */
export const COACH_TIMEOUT_MS = 30_000;

export interface CoachClientOptions {
  readonly config: PlatformConfig;
  readonly auth: PlatformAuth;
  readonly fetch?: typeof fetch;
  readonly timeoutMs?: number;
}

/** Where the function is: beside the Data API, unless the configuration names another address (the local harness). */
export function coachAddress(config: PlatformConfig): string {
  return config.coachUrl ?? `${config.supabaseUrl}/functions/v1/coach`;
}

export async function askCoach(
  options: CoachClientOptions,
  request: CoachRequest,
): Promise<CoachTurn> {
  const { config, auth } = options;
  const send = options.fetch ?? globalThis.fetch.bind(globalThis);

  async function once(token: string): Promise<Response | null> {
    const stop = new AbortController();
    const timer = setTimeout(
      () => stop.abort(),
      options.timeoutMs ?? COACH_TIMEOUT_MS,
    );
    try {
      return await send(coachAddress(config), {
        method: 'POST',
        headers: {
          apikey: config.publishableKey,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(request),
        cache: 'no-store',
        credentials: 'omit',
        signal: stop.signal,
      });
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  const token = await auth.accessToken();
  if (token === null) {
    return { kind: 'REFUSED', code: 'COACH_OFF' };
  }
  let answer = await once(token);
  if (answer?.status === 401) {
    // The platform checks the token before the function runs: one refresh, as for any call.
    const fresh = await auth.refreshed();
    if (fresh === null) {
      auth.ended();
      return { kind: 'REFUSED', code: 'COACH_OFF' };
    }
    answer = await once(fresh);
  }
  if (answer === null) {
    return { kind: 'REFUSED', code: 'COACH_UNAVAILABLE' };
  }
  let body: unknown = null;
  try {
    body = JSON.parse(await answer.text());
  } catch {
    body = null;
  }
  if (answer.status === 200) {
    return (
      coachAnswerFrom(body) ?? { kind: 'REFUSED', code: 'COACH_UNAVAILABLE' }
    );
  }
  return coachRefusalFrom(answer.status, body);
}
