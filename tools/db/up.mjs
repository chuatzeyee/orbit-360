// Starts the local database and Data API and applies the migrations.
//   node tools/db/up.mjs      (npm run db:up)
// Containers: orbit-db-pg on 127.0.0.1:54329, orbit-db-rest on 127.0.0.1:3311.
// Other ports: ORBIT_DB_PORT, ORBIT_REST_PORT.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { connect, ENV_FILE, HERE, localEnv, sleep, waitForRest } from './local.mjs';

const started = Date.now();
const env = localEnv();
const run = (command, args, options = {}) =>
  execFileSync(command, args, { cwd: HERE, stdio: 'inherit', ...options });
const compose = (...args) =>
  run('docker', ['compose', '--env-file', ENV_FILE, '-f', 'compose.yml', ...args]);

if (!existsSync(join(HERE, 'node_modules', 'pg'))) {
  run('npm', ['ci', '--no-audit', '--no-fund']);
}

compose('up', '-d', '--wait', 'pg');

let db;
for (let attempt = 0; ; attempt += 1) {
  try {
    db = await connect();
    break;
  } catch (error) {
    if (attempt > 60) {
      throw error;
    }
    await sleep(250);
  }
}
try {
  // The role must exist before its password can be set; migrate.mjs applies
  // the whole stub again, which is harmless.
  await db.query(`
    do $$ begin
      if not exists (select 1 from pg_roles where rolname = 'authenticator') then
        create role authenticator login noinherit;
      end if;
    end $$;
  `);
  // A generated hexadecimal value: nothing in it can end the literal.
  await db.query(
    `alter role authenticator password '${env.authenticatorPassword}'`,
  );
} finally {
  await db.end();
}

run('node', ['migrate.mjs']);
compose('up', '-d', 'rest');
await waitForRest();
console.log(
  `Orbit's local database is up in ${((Date.now() - started) / 1000).toFixed(1)} s: ` +
    `Postgres on 127.0.0.1:${env.dbPort}, the Data API on 127.0.0.1:${env.restPort}.`,
);
