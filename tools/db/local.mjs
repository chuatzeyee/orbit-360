// What every script of the harness shares: where things are, the generated
// local credentials, and a connection to the local database.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(HERE, '..', '..');
export const LOCAL_DIR = join(HERE, '.local');
export const ENV_FILE = join(LOCAL_DIR, 'harness.env');
export const MIGRATIONS_DIR = join(ROOT, 'supabase', 'migrations');

const NAMES = [
  'ORBIT_DB_PASSWORD',
  'ORBIT_DB_AUTHENTICATOR_PASSWORD',
  'ORBIT_DB_JWT_SECRET',
];

/**
 * The local credentials, generated on first use into tools/db/.local (which
 * git ignores), so that no key, even a throwaway one, is in the repository.
 */
export function localEnv() {
  if (!existsSync(ENV_FILE)) {
    mkdirSync(LOCAL_DIR, { recursive: true });
    const lines = NAMES.map(
      (name) => `${name}=${randomBytes(32).toString('hex')}`,
    );
    writeFileSync(ENV_FILE, `${lines.join('\n')}\n`, { mode: 0o600 });
  }
  const env = Object.fromEntries(
    readFileSync(ENV_FILE, 'utf8')
      .split('\n')
      .filter((line) => line.includes('='))
      .map((line) => {
        const at = line.indexOf('=');
        return [line.slice(0, at), line.slice(at + 1)];
      }),
  );
  return {
    dbPassword: env.ORBIT_DB_PASSWORD,
    authenticatorPassword: env.ORBIT_DB_AUTHENTICATOR_PASSWORD,
    jwtSecret: env.ORBIT_DB_JWT_SECRET,
    dbPort: Number(process.env.ORBIT_DB_PORT ?? 54329),
    restPort: Number(process.env.ORBIT_REST_PORT ?? 3311),
    stubPort: Number(process.env.ORBIT_AUTH_STUB_PORT ?? 3312),
  };
}

export function restUrl() {
  return `http://127.0.0.1:${localEnv().restPort}`;
}

/** A client of the local database as its owner. The caller ends it. */
export async function connect() {
  const { default: pg } = await import('pg');
  const env = localEnv();
  const client = new pg.Client({
    host: '127.0.0.1',
    port: env.dbPort,
    user: 'postgres',
    password: env.dbPassword,
    database: 'postgres',
  });
  await client.connect();
  return client;
}

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Waits until the Data API answers the one anonymous function, or gives up. */
export async function waitForRest(timeoutMs = 20000) {
  const until = Date.now() + timeoutMs;
  let last = 'no answer';
  while (Date.now() < until) {
    try {
      const answer = await fetch(`${restUrl()}/rpc/platform_status`);
      if (answer.status === 200) {
        return;
      }
      last = `HTTP ${answer.status}`;
    } catch (error) {
      last = String(error.cause?.code ?? error.message);
    }
    await sleep(150);
  }
  throw new Error(`The local Data API did not become ready: ${last}`);
}
