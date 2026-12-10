import { authAddress, type PlatformConfig } from '../backend/platform-config';

/** What the sign-in server hands over for a session. */
export interface Tokens {
  readonly accessToken: string;
  readonly refreshToken: string;
  /** Seconds until the access token is refused. */
  readonly expiresIn: number;
}

/**
 * A call that did not give tokens. `refused`: the server answered and said
 * no, so trying again with the same thing is pointless. `unreachable`: no
 * answer, or the server's own failure; what is held is still good.
 */
export type AuthFailure =
  | { readonly ok: false; readonly kind: 'refused'; readonly code: string | null }
  | { readonly ok: false; readonly kind: 'unreachable' };

export type TokenResult =
  | { readonly ok: true; readonly tokens: Tokens }
  | AuthFailure;

type Fetch = typeof fetch;

const defaultFetch = (): Fetch => globalThis.fetch.bind(globalThis);

/** Where this tab comes back to after Google: the same address under any base path, with its closing slash. */
export function callbackAddress(baseUri: string): string {
  return new URL('auth/callback/', baseUri).toString();
}

/**
 * The address to navigate to for a Google sign-in. No state value is added:
 * the server keeps its own with Google, and the secret binds the code to this
 * tab. Nothing is added to the return address, which must equal an allowed
 * one exactly.
 */
export function authoriseAddress(
  config: PlatformConfig,
  challenge: string,
  redirectTo: string,
): string {
  const address = new URL(authAddress(config, 'authorize'));
  address.searchParams.set('provider', 'google');
  address.searchParams.set('redirect_to', redirectTo);
  address.searchParams.set('code_challenge', challenge);
  address.searchParams.set('code_challenge_method', 's256');
  return address.toString();
}

function tokensFrom(body: unknown): Tokens | null {
  const { access_token, refresh_token, expires_in } = (body ?? {}) as Record<
    string,
    unknown
  >;
  return typeof access_token === 'string' &&
    access_token !== '' &&
    typeof refresh_token === 'string' &&
    refresh_token !== ''
    ? {
        accessToken: access_token,
        refreshToken: refresh_token,
        expiresIn:
          typeof expires_in === 'number' && expires_in > 0 ? expires_in : 3600,
      }
    : null;
}

async function token(
  config: PlatformConfig,
  grant: 'pkce' | 'refresh_token',
  body: Readonly<Record<string, string>>,
  send: Fetch,
): Promise<TokenResult> {
  let answer: Response;
  try {
    answer = await send(`${authAddress(config, 'token')}?grant_type=${grant}`, {
      method: 'POST',
      headers: {
        apikey: config.publishableKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      cache: 'no-store',
      credentials: 'omit',
    });
  } catch {
    return { ok: false, kind: 'unreachable' };
  }
  const read: unknown = await answer.json().catch(() => null);
  if (answer.ok) {
    const tokens = tokensFrom(read);
    return tokens ? { ok: true, tokens } : { ok: false, kind: 'unreachable' };
  }
  // The server's own failure, or too many calls: what is held may still be good.
  if (answer.status >= 500 || answer.status === 429) {
    return { ok: false, kind: 'unreachable' };
  }
  const code = (read as { error_code?: unknown } | null)?.error_code;
  return {
    ok: false,
    kind: 'refused',
    code: typeof code === 'string' ? code : null,
  };
}

/** Exchanges the code that came back for a session, proving this tab asked for it. */
export function exchange(
  config: PlatformConfig,
  code: string,
  verifier: string,
  send: Fetch = defaultFetch(),
): Promise<TokenResult> {
  return token(config, 'pkce', { auth_code: code, code_verifier: verifier }, send);
}

/** A new access token for the session. The refresh token is replaced each time. */
export function refresh(
  config: PlatformConfig,
  refreshToken: string,
  send: Fetch = defaultFetch(),
): Promise<TokenResult> {
  return token(config, 'refresh_token', { refresh_token: refreshToken }, send);
}

/** Ends this session on the server. Whether it answered is of no consequence: the tab forgets either way. */
export async function logout(
  config: PlatformConfig,
  accessToken: string,
  send: Fetch = defaultFetch(),
): Promise<void> {
  try {
    await send(`${authAddress(config, 'logout')}?scope=local`, {
      method: 'POST',
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${accessToken}`,
      },
      cache: 'no-store',
      credentials: 'omit',
    });
  } catch {
    // The tab forgets the session whatever the server did.
  }
}
