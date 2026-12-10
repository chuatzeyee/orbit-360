// Minting access tokens for invented accounts, signed with the local key the
// Data API of the harness verifies. The hosted project signs with a key of
// its own that nobody here holds.
import { createHmac, randomUUID } from 'node:crypto';
import { localEnv } from '../../../tools/db/local.mjs';

const b64 = (value: string | Buffer): string =>
  Buffer.from(value).toString('base64url');

export interface Claims {
  sub?: string;
  session_id?: string;
  role?: string;
  email?: string;
  exp?: number;
  iat?: number;
  [name: string]: unknown;
}

/** A signed token with exactly the claims given. */
export function sign(claims: Claims, secret = localEnv().jwtSecret): string {
  const head = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64(JSON.stringify(claims));
  const signature = createHmac('sha256', secret)
    .update(`${head}.${body}`)
    .digest('base64url');
  return `${head}.${body}.${signature}`;
}

/**
 * A token as the Auth server issues one for a Google sign-in: the claims
 * observed on the hosted project. Anything can be overridden, which is how a
 * test forges what a user could forge (user_metadata) and what they could not.
 */
export function mint(
  account: { userId: string; sessionId: string; email: string },
  overrides: Claims = {},
): string {
  const now = Math.floor(Date.now() / 1000);
  return sign({
    iss: 'http://127.0.0.1/auth/v1',
    sub: account.userId,
    aud: 'authenticated',
    exp: now + 3600,
    iat: now,
    email: account.email,
    phone: '',
    app_metadata: { provider: 'google', providers: ['google'] },
    user_metadata: { email: account.email, email_verified: true },
    role: 'authenticated',
    aal: 'aal1',
    amr: [{ method: 'oauth', timestamp: now }],
    session_id: account.sessionId,
    is_anonymous: false,
    ...overrides,
  });
}

export const newId = (): string => randomUUID();
