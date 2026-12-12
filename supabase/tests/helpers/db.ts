// Direct SQL against the local database, as its owner. Tests use it to set
// the scene and to look at what a call left behind; everything a browser
// could do goes through rest.ts instead.
import { createRequire } from 'node:module';
import { localEnv } from '../../../tools/db/local.mjs';

// `pg` belongs to the harness (tools/db), so the repository's root manifest
// carries no dependency for the database tests.
const require = createRequire(
  new URL('../../../tools/db/package.json', import.meta.url),
);
const pg = require('pg');
// Dates as text, counts as numbers: what the assertions want to compare.
pg.types.setTypeParser(20, (value: string) => Number(value));

const env = localEnv();

export const pool = new pg.Pool({
  host: '127.0.0.1',
  port: env.dbPort,
  user: 'postgres',
  password: env.dbPassword,
  database: 'postgres',
  max: 4,
  allowExitOnIdle: true,
});

export type Row = Record<string, any>;

export async function sql(text: string, params: unknown[] = []): Promise<Row[]> {
  return (await pool.query(text, params)).rows;
}

export async function one(text: string, params: unknown[] = []): Promise<Row> {
  const rows = await sql(text, params);
  return rows[0];
}

/** The SQLSTATE and message of a statement that must fail, or null if it did not. */
export async function failure(
  text: string,
  params: unknown[] = [],
): Promise<{ code: string; message: string } | null> {
  try {
    await pool.query(text, params);
    return null;
  } catch (error: any) {
    return { code: error.code, message: error.message };
  }
}

export async function closeDb(): Promise<void> {
  await pool.end();
}

// ─── The limits, loosened for tests that are not about them ────────────────

export const LOOSE_PLAN = `
  calls_per_minute = 1000000, writes_per_minute = 1000000,
  answers_per_minute = 1000000, logos_per_hour = 1000000,
  exports_per_day = 1000000, creations_per_day = 1000000,
  people_added_per_day = 1000000, bytes_out_per_day = 1000000000000,
  max_workspaces_owned = 1000000, max_workspaces_created_30d = 1000000`;
export const LOOSE_SETTINGS = `
  max_workspaces = 1000000, max_workspaces_per_day = 1000000,
  preview = false, listed_only = false, read_only = false, workspace_creation_open = true,
  notice = null, db_bytes = 0, db_bytes_at = now() + interval '1 day',
  operator_name = 'Orbit operator', operator_email = 'operator@orbit.test',
  geo_mode = 'observe', abroad_use = 'any',
  retention_swept_at = now() + interval '1 day'`;

/**
 * Keeps a copy of the plan and the settings exactly as the migrations left
 * them (once), then lifts the limits that would get in the way of a test that
 * is not about them: the rates, the count of workspaces, preview. The
 * measured size is pinned to 0 so that no test depends on the real disk. An
 * operator contact is named, because nobody registers without one; the
 * country rule observes; and the sweep that ordinary traffic sets off is put
 * a day away, so that only the tests about retention delete anything.
 */
export async function loosen(): Promise<void> {
  await sql(`
    create schema if not exists harness;
    create table if not exists harness.pristine_plan as
      select * from app.plans where code = 'free';
    create table if not exists harness.pristine_settings as
      select * from app.platform_settings;
  `);
  await sql(`update app.plans set ${LOOSE_PLAN} where code = 'free'`);
  await sql(`update app.platform_settings set ${LOOSE_SETTINGS}`);
}

/** The plan and the settings as the migrations wrote them. */
export async function pristine(): Promise<{ plan: Row; settings: Row }> {
  await loosen();
  return {
    plan: await one('select * from harness.pristine_plan'),
    settings: await one('select * from harness.pristine_settings'),
  };
}

async function withColumns<T>(
  table: string,
  where: string,
  patch: Row,
  body: () => Promise<T>,
): Promise<T> {
  const names = Object.keys(patch);
  const before = await one(`select ${names.join(', ')} from ${table} where ${where}`);
  const assign = (values: Row) =>
    sql(
      `update ${table} set ${names.map((name, at) => `${name} = $${at + 1}`).join(', ')} where ${where}`,
      names.map((name) => values[name]),
    );
  await assign(patch);
  try {
    return await body();
  } finally {
    await assign(before);
  }
}

/** Runs the body with some columns of the free plan changed, then puts them back. */
export function withPlan<T>(patch: Row, body: () => Promise<T>): Promise<T> {
  return withColumns('app.plans', `code = 'free'`, patch, body);
}

/** Runs the body with some platform settings changed, then puts them back. */
export function withSettings<T>(patch: Row, body: () => Promise<T>): Promise<T> {
  return withColumns('app.platform_settings', 'id', patch, body);
}

/** Runs the body with the plan's limits as the migrations wrote them. */
export async function withRealRates<T>(body: () => Promise<T>): Promise<T> {
  const { plan } = await pristine();
  const names = [
    'calls_per_minute', 'writes_per_minute', 'answers_per_minute',
    'logos_per_hour', 'exports_per_day', 'creations_per_day',
    'people_added_per_day', 'bytes_out_per_day',
  ];
  return withPlan(
    Object.fromEntries(names.map((name) => [name, plan[name]])),
    body,
  );
}

/** Forgets every count of the gate. */
export async function resetRates(): Promise<void> {
  await sql('truncate app.rate_minutes, app.rate_days');
}

/**
 * Waits, if need be, until the minute has enough seconds left for a test
 * that counts calls within one minute.
 */
export async function freshMinute(secondsNeeded = 20): Promise<void> {
  const second = new Date().getSeconds();
  if (second > 60 - secondsNeeded) {
    await new Promise((done) => setTimeout(done, (61 - second) * 1000));
  }
}

// ─── Probe functions ───────────────────────────────────────────────────────

/**
 * Installs a throwaway function in api, registered with the gate, for a test
 * that needs a function with a behaviour no real one has (it records that it
 * was entered, or it sleeps). Remove it with removeProbes() when done: the
 * schema tests count the functions of api.
 */
export async function installProbe(
  name: string,
  args: string,
  body: string,
  kind = 'write',
  maxBodyBytes = 8000,
): Promise<void> {
  await sql(`
    create schema if not exists harness;
    create table if not exists harness.entered (name text, at timestamptz default now());
    create or replace function api.${name}(${args}) returns jsonb
    language plpgsql security definer set search_path = ''
    as $probe$ begin ${body} end $probe$;
    revoke all on function api.${name} from public, anon;
    grant execute on function api.${name} to authenticated;
    insert into app.function_kinds (name, kind, max_body_bytes)
    values ('${name}', '${kind}', ${maxBodyBytes})
    on conflict (name) do update set kind = excluded.kind, max_body_bytes = excluded.max_body_bytes;
    notify pgrst, 'reload schema';
  `);
  await schemaReloaded(name, true);
}

export async function removeProbes(): Promise<void> {
  const names = (
    await sql(
      `select p.oid::regprocedure::text as name, p.proname from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'api' and p.proname like 'zz\\_%'`,
    )
  );
  for (const row of names) {
    await sql(`drop function ${row.name}`);
    await sql(`delete from app.function_kinds where name = $1`, [row.proname]);
  }
  await sql(`notify pgrst, 'reload schema'`);
  for (const row of names) {
    await schemaReloaded(row.proname, false);
  }
}

/** Waits until the Data API knows (or has forgotten) a function. */
async function schemaReloaded(name: string, known: boolean): Promise<void> {
  const url = `http://127.0.0.1:${env.restPort}/rpc/${name}`;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const answer = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    const body = await answer.text();
    const missing = body.includes('PGRST202') || answer.status === 404;
    if (missing !== known) {
      return;
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error(`the Data API did not reload its schema for ${name}`);
}

/**
 * A connection as the role the Data API connects with, for the attacks that
 * must start where a request starts and not as the owner. The caller ends it.
 */
export async function asAuthenticator(): Promise<any> {
  const client = new pg.Client({
    host: '127.0.0.1',
    port: env.dbPort,
    user: 'authenticator',
    password: env.authenticatorPassword,
    database: 'postgres',
  });
  await client.connect();
  return client;
}
