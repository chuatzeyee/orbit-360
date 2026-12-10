// Invented accounts. A persona is written into the auth tables the way the
// Auth server writes a Google sign-in (a user, one identity, one session),
// and holds a token for it. No name here is a real person's.
import { randomBytes } from 'node:crypto';
import { sql } from './db.ts';
import { mint, newId } from './tokens.ts';

export interface Persona {
  label: string;
  userId: string;
  sub: string;
  email: string;
  name: string;
  sessionId: string;
  token: string;
  /** The person this account holds in the workspace it was made for, if any. */
  personId?: string;
}

export interface AccountOptions {
  label?: string;
  email?: string;
  sub?: string;
  name?: string;
  /** What Google says about the address. */
  verified?: boolean | 'absent';
  provider?: string;
  /** How long ago the session began. */
  sessionAgeHours?: number;
  noSession?: boolean;
  noIdentity?: boolean;
}

const tag = (): string => randomBytes(5).toString('hex');

/** A fresh address nobody else in the database has. */
export function address(label = 'person'): string {
  return `${label}.${tag()}@orbit.test`;
}

/** A Google subject: a long number, as Google's are. */
export function subject(): string {
  return BigInt(`0x${randomBytes(8).toString('hex')}`).toString().padStart(21, '1');
}

export async function account(options: AccountOptions = {}): Promise<Persona> {
  const label = options.label ?? 'person';
  const email = options.email ?? address(label);
  const sub = options.sub ?? subject();
  const name = options.name ?? `${label[0].toUpperCase()}${label.slice(1)} Example`;
  const userId = newId();
  const sessionId = newId();
  const identity: Record<string, unknown> = {
    iss: 'https://accounts.google.com',
    sub,
    email,
    name,
    picture: '',
  };
  if (options.verified !== 'absent') {
    identity.email_verified = options.verified ?? true;
  }
  await sql(
    `insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
     values ($1, $2, now(), $3)`,
    [userId, email, JSON.stringify(identity)],
  );
  if (!options.noIdentity) {
    await sql(
      `insert into auth.identities (provider_id, user_id, identity_data, provider)
       values ($1, $2, $3, $4)`,
      [sub, userId, JSON.stringify(identity), options.provider ?? 'google'],
    );
  }
  if (!options.noSession) {
    await sql(
      `insert into auth.sessions (id, user_id, created_at)
       values ($1, $2, now() - make_interval(mins => $3))`,
      [sessionId, userId, Math.round((options.sessionAgeHours ?? 0) * 60)],
    );
  }
  return {
    label,
    userId,
    sub,
    email,
    name,
    sessionId,
    token: mint({ userId, sessionId, email }),
  };
}

/** A second sign-in of the same account: a new session and a token for it. */
export async function signInAgain(persona: Persona): Promise<Persona> {
  const sessionId = newId();
  await sql('insert into auth.sessions (id, user_id) values ($1, $2)', [
    sessionId,
    persona.userId,
  ]);
  return {
    ...persona,
    sessionId,
    token: mint({ userId: persona.userId, sessionId, email: persona.email }),
  };
}

/** Signs the persona out as the Auth server does: the session row goes, the token still verifies. */
export async function signOut(persona: Persona): Promise<void> {
  await sql('delete from auth.sessions where id = $1', [persona.sessionId]);
}
