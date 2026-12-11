// Attack: reach a table. Every table, every verb, every schema, from the
// catalogue, through the Data API and inside the database as a browser role.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { asAuthenticator, one, sql } from '../helpers/db.ts';
import { call } from '../helpers/rest.ts';
import { mint } from '../helpers/tokens.ts';
import { suite, world, type World } from '../helpers/world.ts';

suite();

let w: World;
let tables: { schema: string; name: string }[];
before(async () => {
  w = await world();
  tables = (await sql(
    `select n.nspname as schema, c.relname as name
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relkind in ('r', 'p', 'v', 'm') and n.nspname in ('app', 'api', 'gate', 'public', 'auth')
     order by 1, 2`,
  )) as any;
});

const rowCounts = async () =>
  (await one(
    `select (select count(*) from app.people) as people, (select count(*) from app.workspaces) as workspaces,
            (select count(*) from app.audit_logs) as audit, (select count(*) from auth.users) as users,
            (select count(*) from app.org_units) as units, (select count(*) from app.plans) as plans`,
  ));

describe('through the Data API', () => {
  test('the catalogue has the tables this test is about', () => {
    const names = tables.filter((table) => table.schema === 'app').map((table) => table.name);
    for (const expected of [
      'people', 'workspaces', 'workspace_usage', 'workspace_settings', 'workspace_logos', 'org_units',
      'audit_logs', 'plans', 'platform_settings', 'blocked_subjects', 'preview_addresses',
      'declined_invitations', 'function_kinds', 'rate_minutes', 'rate_days', 'error_status', 'faults',
      'responses', 'result_groups', 'result_cells', 'reserved_slugs', 'retired_slugs',
    ]) {
      assert.ok(names.includes(expected), expected);
    }
    assert.deepEqual(tables.filter((table) => ['api', 'gate', 'public'].includes(table.schema)), []);
  });

  test('no persona can select, insert, update or delete any table through any schema', async () => {
    const before_ = await rowCounts();
    const personas = [w.superA, w.staffA, w.stranger, w.nobody, { token: mint(w.superA, { role: 'anon' }) }];
    const verbs: [string, unknown][] = [
      ['GET', undefined], ['HEAD', undefined], ['POST', { id: w.superA.personId, role: 'SUPER_ADMIN' }],
      ['PATCH', { role: 'SUPER_ADMIN', is_active: true }], ['PUT', { role: 'SUPER_ADMIN' }], ['DELETE', undefined],
    ];
    let attempts = 0;
    for (const table of tables) {
      for (const profile of ['api', 'app', 'gate', 'public', 'auth', null]) {
        for (const [method, body] of verbs) {
          for (const who of personas) {
            const headers: Record<string, string> = {};
            if (profile) {
              headers['accept-profile'] = profile;
              headers['content-profile'] = profile;
            }
            const answer = await call(who, '', {}, {
              method, path: `/${table.name}`, headers,
              rawBody: body === undefined ? '' : JSON.stringify(body),
            });
            attempts += 1;
            assert.ok(
              answer.status >= 400 && answer.status < 500,
              `${method} /${table.name} as ${profile}: HTTP ${answer.status}`,
            );
          }
        }
      }
    }
    assert.ok(attempts > 2000, `${attempts} attempts`);
    assert.deepEqual(await rowCounts(), before_);
  });

  test('the root says nothing of the schema, and there is no GraphQL here', async () => {
    for (const who of [w.superA, w.nobody]) {
      const root = await call(who, '', {}, { method: 'GET', path: '/' });
      assert.ok(root.status >= 400, `the OpenAPI description: HTTP ${root.status}`);
      assert.ok(!JSON.stringify(root.body).includes('create_person'));
      for (const path of ['/graphql/v1', '/graphql', '/rest/v1/people', '/pg/tables', '/storage/v1/bucket']) {
        for (const method of ['GET', 'POST']) {
          const answer = await call(who, '', {}, { method, path, rawBody: '{"query": "{ __schema { types { name } } }"}' });
          assert.ok(answer.status >= 400 && answer.status < 500, `${method} ${path}: HTTP ${answer.status}`);
        }
      }
    }
  });

  test('a filter, a select or an embed on a function reaches no table', async () => {
    for (const path of [
      '/rpc/session?select=*,people(*)', '/rpc/me?select=workspaces(*)', '/rpc/people?workspace_id=neq.x',
      '/rpc/session?or=(id.eq.1)', '/rpc/org_units?select=audit_logs(*)',
    ]) {
      const answer = await call(w.superA, '', {}, { method: 'POST', path, rawBody: JSON.stringify({ ws: w.B.id }) });
      const text = JSON.stringify(answer.body);
      assert.ok(!text.includes(w.B.name) && !text.includes(w.superB.email), path);
    }
  });
});

describe('inside the database, as a browser role', () => {
  const attempt = async (role: string, statement: string): Promise<string | null> => {
    // Connected as the Data API connects, so that the session itself has no
    // more privilege than a request has.
    const client = await asAuthenticator();
    try {
      await client.query('begin');
      await client.query(`select set_config('request.jwt.claims', $1, true)`, [
        JSON.stringify({ sub: w.superA.userId, role, session_id: w.superA.sessionId }),
      ]);
      await client.query(`set local role ${role}`);
      await client.query(statement);
      return null;
    } catch (error: any) {
      return error.code;
    } finally {
      await client.query('rollback').catch(() => undefined);
      await client.end();
    }
  };

  test('every statement on every table of app and auth is refused for want of privilege', async () => {
    for (const role of ['anon', 'authenticated']) {
      for (const table of tables.filter((each) => ['app', 'auth'].includes(each.schema))) {
        const name = `${table.schema}.${table.name}`;
        for (const statement of [
          `select * from ${name} limit 1`, `insert into ${name} default values`,
          `update ${name} set ctid = ctid`, `delete from ${name}`, `truncate ${name}`,
          `select count(*) from ${name}`, `copy ${name} to stdout`,
        ]) {
          const code = await attempt(role, statement);
          assert.ok(code === '42501' || code === '0A000' || code === '42P01', `${role}: ${statement} gave ${code}`);
        }
      }
    }
  });

  test('no helper of app, no trigger function and no catalogue shortcut is open', async () => {
    const helpers = (await sql(
      `select p.oid::regprocedure::text as name, p.pronargs as n from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app'`,
    ));
    assert.ok(helpers.length > 60);
    for (const role of ['anon', 'authenticated']) {
      for (const helper of helpers) {
        const granted = await one(`select has_function_privilege($1, $2::regprocedure, 'execute') as yes`, [role, helper.name]);
        assert.equal(granted.yes, false, `${role} can execute ${helper.name}`);
      }
      for (const statement of [
        `select app.settings()`, `select app.caller()`, `select app.counted_bytes('${w.B.id}')`,
        `select app.drop_workspace('${w.B.id}')`, `select app.charge('${w.A.id}', 1, 'always')`,
        `create table public.mine (id int)`, `create function public.f() returns int language sql as 'select 1'`,
        `create schema mine`, `set role postgres`, `set session authorization postgres`,
        `select pg_read_file('/etc/passwd')`,
        `select pg_sleep(0) from app.people`, `create temp table t as select * from app.people`,
      ]) {
        assert.notEqual(await attempt(role, statement), null, `${role}: ${statement}`);
      }
    }
  });
});
