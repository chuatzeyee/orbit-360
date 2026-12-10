import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { siteFolderOf, startStaticServer } from './static-server';

/**
 * The platform journeys run the same built site against the LOCAL harness of
 * `tools/db`: Postgres and the Data API in Docker, and the auth stub that
 * stands in for Google. Nothing here can reach a hosted project.
 */
const ROOT = resolve(__dirname, '../../../..');
const REST = `http://127.0.0.1:${process.env['ORBIT_REST_PORT'] ?? 3311}`;
const AUTH = `http://127.0.0.1:${process.env['ORBIT_AUTH_STUB_PORT'] ?? 3312}`;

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

  const scratch = mkdtempSync(join(tmpdir(), 'orbit-platform-'));
  const copy = join(scratch, 'site');
  cpSync(output, copy, { recursive: true });
  const config = join(scratch, 'platform.config.json');
  writeFileSync(
    config,
    JSON.stringify({
      supabaseUrl: REST,
      authUrl: AUTH,
      publishableKey: 'local',
      googleEnabled: true,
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
  process.env['PLATFORM_BASE_URL'] = origin + folder;
  process.env['PLATFORM_REST_URL'] = REST;
  process.env['PLATFORM_AUTH_URL'] = AUTH;
  return async () => {
    await new Promise<void>((done) => {
      server.closeAllConnections();
      server.close(() => done());
    });
    stub?.kill();
    rmSync(scratch, { recursive: true, force: true });
  };
}
