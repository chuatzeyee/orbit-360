import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { siteFolderOf, startStaticServer } from './static-server';

/**
 * The platform journeys run the same built site against the LOCAL harness of
 * `tools/db`: Postgres and the Data API in Docker, and the auth stub that
 * stands in for Google, and the coach's function with a stand-in for its
 * model. Nothing here can reach a hosted project or a model's provider.
 */
const ROOT = resolve(__dirname, '../../../..');
const REST = `http://127.0.0.1:${process.env['ORBIT_REST_PORT'] ?? 3311}`;
const AUTH = `http://127.0.0.1:${process.env['ORBIT_AUTH_STUB_PORT'] ?? 3312}`;
const COACH = `http://127.0.0.1:${process.env['ORBIT_COACH_PORT'] ?? 3313}`;
const COACH_URL = `${COACH}/functions/v1/coach`;

async function answers(address: string, init?: RequestInit): Promise<boolean> {
  try {
    return (await fetch(address, init)).status === 200;
  } catch {
    return false;
  }
}

const restAnswers = (): Promise<boolean> =>
  answers(`${REST}/rpc/platform_status`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  });
const stubAnswers = (): Promise<boolean> => answers(`${AUTH}/auth/v1/health`);
/** The coach's function answers anything at all: a call with no token is refused, and that is an answer. */
async function coachAnswers(): Promise<boolean> {
  try {
    await fetch(COACH_URL, { method: 'POST', body: '{}' });
    return true;
  } catch {
    return false;
  }
}

/**
 * The coach's function on this machine (`tools/coach/serve.mjs`), with the
 * stand-in for the model: the provider's key is taken out of what the server
 * is given, so a journey can never draw on a real allowance or send anything
 * off this machine.
 */
async function startCoach(): Promise<ChildProcess | null> {
  if (await coachAnswers()) {
    return null;
  }
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => name !== 'ORBIT_COACH_KEY'),
  );
  const coach = spawn(process.execPath, ['tools/coach/serve.mjs'], {
    cwd: ROOT,
    env,
    stdio: 'ignore',
  });
  for (let tries = 0; tries < 100 && !(await coachAnswers()); tries += 1) {
    await new Promise((done) => setTimeout(done, 100));
  }
  if (!(await coachAnswers())) {
    coach.kill();
    throw new Error(`The coach did not start at ${COACH}.`);
  }
  return coach;
}

/** Ends the coach's server and waits for it: on its way out it switches the coach off in the local database. */
async function stopCoach(coach: ChildProcess | null): Promise<void> {
  if (!coach || coach.exitCode !== null) {
    return;
  }
  await new Promise<void>((done) => {
    const timer = setTimeout(done, 5_000);
    coach.once('exit', () => {
      clearTimeout(timer);
      done();
    });
    coach.kill('SIGTERM');
  });
}

/**
 * The domain the organisations' hosts hang under when the journeys run in the
 * subdomain form (`ORBIT_E2E_TENANT=subdomain`). A browser resolves every
 * name under `localhost` to this machine, so no hosts file is touched.
 */
export const LOCAL_BASE_DOMAIN = 'orbit.localhost';

/** True when this run walks the subdomain form of an organisation's address. */
export const subdomainForm = (): boolean =>
  process.env['ORBIT_E2E_TENANT'] === 'subdomain';

/**
 * Makes the copy a site at the root of an origin of its own, as a host with a
 * domain serves it. The base address is the one thing `--base-href` writes
 * into a build, and it is written into `index.html` alone.
 */
function rebaseToRoot(copy: string): void {
  const index = join(copy, 'index.html');
  const html = readFileSync(index, 'utf8');
  const rebased = html.replace(/<base href="[^"]*"/, '<base href="/"');
  if (rebased === html) {
    throw new Error(`No base address to replace in ${index}.`);
  }
  writeFileSync(index, rebased);
}

/** Runs one statement on the local database as its owner, and returns its rows. */
export function localSql(text: string): unknown[] {
  const script = `
    import { connect } from './tools/db/local.mjs';
    const db = await connect();
    const { rows } = await db.query(process.argv[1]);
    console.log(JSON.stringify(rows ?? []));
    await db.end();
  `;
  const out = execFileSync(
    process.execPath,
    ['--input-type=module', '-e', script, text],
    { cwd: ROOT, encoding: 'utf8' },
  );
  return JSON.parse(out.trim().split('\n').pop() ?? '[]') as unknown[];
}

/** Lifts the limits a journey is not about (the rates, the preview list), as the database's own tests do. */
function loosen(): void {
  const script = `
    const db = await import('./supabase/tests/helpers/db.ts');
    await db.loosen();
    await db.closeDb();
  `;
  execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: ROOT,
    stdio: 'inherit',
  });
}

/**
 * Makes a copy of the built site pointed at the local harness, starts the
 * auth stub where it is not running, and serves the copy. Returns the
 * function that stops what it started.
 */
export async function startPlatformSite(
  output: string,
): Promise<() => Promise<void>> {
  if (!(await restAnswers())) {
    throw new Error(
      `The local harness does not answer at ${REST}. Start it with "npm run db:up" (Docker is needed).`,
    );
  }
  let stub: ChildProcess | null = null;
  if (!(await stubAnswers())) {
    stub = spawn(process.execPath, ['tools/db/auth-stub.mjs'], {
      cwd: ROOT,
      stdio: 'ignore',
    });
    for (let tries = 0; tries < 50 && !(await stubAnswers()); tries += 1) {
      await new Promise((done) => setTimeout(done, 100));
    }
    if (!(await stubAnswers())) {
      stub.kill();
      throw new Error(`The auth stub did not start at ${AUTH}.`);
    }
  }
  loosen();
  const coach = await startCoach();

  const scratch = mkdtempSync(join(tmpdir(), 'orbit-platform-'));
  const copy = join(scratch, 'site');
  cpSync(output, copy, { recursive: true });
  const subdomains = subdomainForm();
  if (subdomains) {
    rebaseToRoot(copy);
  }
  const config = join(scratch, 'platform.config.json');
  writeFileSync(
    config,
    JSON.stringify({
      supabaseUrl: REST,
      authUrl: AUTH,
      publishableKey: 'local',
      googleEnabled: true,
      coachUrl: COACH_URL,
      ...(subdomains
        ? { tenantForm: 'subdomain', baseDomain: LOCAL_BASE_DOMAIN }
        : {}),
    }),
  );
  // The same finishing step as a real build: it writes the two local hosts into the page's policy.
  execFileSync(process.execPath, ['tools/pages/finish-build.mjs', copy], {
    cwd: ROOT,
    // The local server's origin holds nothing but this copy.
    env: {
      ...process.env,
      ORBIT_PLATFORM_CONFIG: config,
      ORBIT_ORIGIN_IS_OURS: 'yes',
    },
    stdio: 'ignore',
  });
  if (!existsSync(join(copy, 'auth/callback/index.html'))) {
    throw new Error('The finished copy has no callback page.');
  }
  const folder = siteFolderOf(copy);
  const { server, origin } = await startStaticServer(copy, folder);
  // In the subdomain form the root place is the base domain itself, on the server's port.
  const root = subdomains
    ? `http://${LOCAL_BASE_DOMAIN}:${new URL(origin).port}`
    : origin;
  process.env['PLATFORM_BASE_URL'] = root + folder;
  process.env['PLATFORM_BASE_DOMAIN'] = subdomains ? LOCAL_BASE_DOMAIN : '';
  process.env['PLATFORM_REST_URL'] = REST;
  process.env['PLATFORM_AUTH_URL'] = AUTH;
  process.env['PLATFORM_COACH_URL'] = COACH_URL;
  return async () => {
    await new Promise<void>((done) => {
      server.closeAllConnections();
      server.close(() => done());
    });
    stub?.kill();
    await stopCoach(coach);
    rmSync(scratch, { recursive: true, force: true });
  };
}
