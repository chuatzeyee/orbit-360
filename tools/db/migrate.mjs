// Applies supabase/migrations, in order, to the LOCAL database only.
//   node tools/db/migrate.mjs           apply what has not been applied
//   node tools/db/migrate.mjs --reset   drop Orbit's schemas and every local
//                                       account first, then apply everything
// The hosted project is never touched from here: it is pushed by the owner
// with the Supabase CLI in the hosted step.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { connect, HERE, MIGRATIONS_DIR, restUrl, waitForRest } from './local.mjs';

const reset = process.argv.includes('--reset');

async function restIsUp() {
  try {
    await fetch(`${restUrl()}/`);
    return true;
  } catch {
    return false;
  }
}

const db = await connect();
try {
  if (reset) {
    await db.query(`
      drop schema if exists api, app, gate, harness cascade;
      alter role authenticator reset pgrst.db_pre_request;
      truncate auth.users cascade;
    `);
  }
  await db.query(readFileSync(join(HERE, 'auth-stub.sql'), 'utf8'));
  await db.query(`
    create schema if not exists harness;
    create table if not exists harness.applied (
      name text primary key,
      at timestamptz not null default now()
    );
  `);
  const applied = new Set(
    (await db.query('select name from harness.applied')).rows.map(
      (row) => row.name,
    ),
  );
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((name) => /^\d{4}_.*\.sql$/.test(name))
    .sort();
  let count = 0;
  for (const name of files) {
    if (applied.has(name)) {
      continue;
    }
    const sql = readFileSync(join(MIGRATIONS_DIR, name), 'utf8');
    try {
      await db.query('begin');
      await db.query(sql);
      await db.query('insert into harness.applied (name) values ($1)', [name]);
      await db.query('commit');
      count += 1;
    } catch (error) {
      await db.query('rollback');
      const where = error.position
        ? ` (line ${sql.slice(0, Number(error.position)).split('\n').length})`
        : '';
      console.error(`${name}${where}: ${error.message}`);
      if (error.where) {
        console.error(error.where);
      }
      process.exitCode = 1;
      break;
    }
  }
  await db.query(`notify pgrst, 'reload config'`);
  await db.query(`notify pgrst, 'reload schema'`);
  console.log(
    `${count} migration${count === 1 ? '' : 's'} applied, ${files.length} in all.`,
  );
} finally {
  await db.end();
}

if (process.exitCode !== 1 && (await restIsUp())) {
  // The Data API reloads its picture of the schema a moment after the notice.
  await new Promise((done) => setTimeout(done, 400));
  await waitForRest();
}
