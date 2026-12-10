import type { PlatformConfig } from '../../platform-config';
import type { PlatformAuth } from '../../platform-seam';

/**
 * The local harness, for the platform backend's tests: where it listens, and
 * a sign-in through its auth stub, which stands in for Google. Nothing here
 * can reach a hosted project.
 */
const env =
  (globalThis as { process?: { env: Record<string, string | undefined> } })
    .process?.env ?? {};

const REST =
  env['ORBIT_REST_URL'] ?? `http://127.0.0.1:${env['ORBIT_REST_PORT'] ?? 3311}`;
const AUTH =
  env['ORBIT_AUTH_URL'] ??
  `http://127.0.0.1:${env['ORBIT_AUTH_STUB_PORT'] ?? 3312}`;

/** The configuration a build pointed at the harness is given. */
export const HARNESS_CONFIG: PlatformConfig = {
  supabaseUrl: REST,
  authUrl: AUTH,
  publishableKey: 'local',
  googleEnabled: true,
};

/** What makes the names of one run of the tests its own: the database is shared and is not emptied between runs. */
export const RUN = Math.random().toString(36).slice(2, 8);

const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

interface Tokens {
  readonly access_token: string;
  readonly refresh_token: string;
}

async function tokens(grant: string, body: object): Promise<Tokens> {
  const answer = await fetch(`${AUTH}/auth/v1/token?grant_type=${grant}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (answer.status !== 200) {
    throw new Error(`The auth stub refused ${grant}: ${await answer.text()}`);
  }
  return (await answer.json()) as Tokens;
}

/** An invented account, signed in, and the session keeper the backend asks for its token. */
export interface Signed {
  readonly persona: string;
  /** The address the stub gives the persona: what an administrator enters to invite it. */
  readonly email: string;
  /** The seam, with the workspace this session has chosen. */
  readonly auth: PlatformAuth;
  /** Chooses a workspace, as the chooser page does. */
  choose(workspaceId: string | null): void;
  /** How many times a refresh was asked for, and whether the session was ended. */
  readonly seen: { refreshes: number; ended: boolean };
  /** For a test of an expired token: replaces the access token held. */
  setAccessToken(token: string | null): void;
}

/**
 * Signs an invented persona in as the web client does: the authorise
 * navigation with a PKCE challenge, then the exchange of the code. The name
 * is made this run's own.
 */
export async function signIn(name: string): Promise<Signed> {
  const persona = `${name}-${RUN}`;
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = base64url(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)),
    ),
  );
  const authorise = new URL(`${AUTH}/auth/v1/authorize`);
  authorise.searchParams.set('provider', 'google');
  authorise.searchParams.set('redirect_to', 'http://localhost:4200/auth/callback/');
  authorise.searchParams.set('code_challenge', challenge);
  authorise.searchParams.set('code_challenge_method', 's256');
  authorise.searchParams.set('test_persona', persona);
  const redirect = await fetch(authorise, { redirect: 'manual' });
  const code = new URL(redirect.headers.get('location') ?? '').searchParams.get(
    'code',
  );
  let held: Tokens | null = await tokens('pkce', {
    auth_code: code,
    code_verifier: verifier,
  });
  let access: string | null = held.access_token;
  let workspace: string | null = null;
  const seen = { refreshes: 0, ended: false };

  const auth: PlatformAuth = {
    accessToken: () => Promise.resolve(access),
    refreshed: async () => {
      seen.refreshes += 1;
      if (held === null) {
        return null;
      }
      try {
        held = await tokens('refresh_token', {
          refresh_token: held.refresh_token,
        });
        access = held.access_token;
      } catch {
        held = null;
        access = null;
      }
      return access;
    },
    ended: () => {
      seen.ended = true;
      held = null;
      access = null;
    },
    signOut: async () => {
      if (access !== null) {
        await fetch(`${AUTH}/auth/v1/logout?scope=local`, {
          method: 'POST',
          headers: { authorization: `Bearer ${access}` },
        });
      }
      held = null;
      access = null;
      workspace = null;
    },
    workspaceId: () => workspace,
  };

  return {
    persona,
    email: `${persona}@personas.orbit.test`,
    auth,
    choose: (workspaceId) => {
      workspace = workspaceId;
    },
    seen,
    setAccessToken: (token) => {
      access = token;
    },
  };
}
