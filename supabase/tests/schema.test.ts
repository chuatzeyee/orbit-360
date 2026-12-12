// The rules every migration follows, checked from the catalogue so that a new
// table or function cannot be forgotten.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describeRpc, render, RPC_FILE } from '../../tools/db/emit-rpc.mjs';
import { failure, one, pool, pristine, sql } from './helpers/db.ts';
import { slug, suite, threeLevels, workspace } from './helpers/world.ts';

suite();

const BROWSER_ROLES = ['anon', 'authenticated'];
const SCHEMAS = ['app', 'api', 'gate'];

describe('schemas and grants', () => {
  test('no browser role has USAGE on app; both have it on api and gate', async () => {
    for (const role of BROWSER_ROLES) {
      const row = await one(
        `select has_schema_privilege($1, 'app', 'usage') as app,
                has_schema_privilege($1, 'api', 'usage') as api,
                has_schema_privilege($1, 'gate', 'usage') as gate,
                has_schema_privilege($1, 'app', 'create') as app_create,
                has_schema_privilege($1, 'api', 'create') as api_create,
                has_schema_privilege($1, 'gate', 'create') as gate_create`,
        [role],
      );
      assert.deepEqual(row, {
        app: false, api: true, gate: true,
        app_create: false, api_create: false, gate_create: false,
      });
    }
  });

  test('api holds functions only: no table, no view, no sequence', async () => {
    const rows = await sql(
      `select c.relname, c.relkind from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname in ('api', 'gate')`,
    );
    assert.deepEqual(rows, []);
  });

  test('every table of app has row level security on, no policy, and no privilege for any browser role', async () => {
    const tables = await sql(
      `select c.oid::regclass::text as name, c.relrowsecurity as rls,
              (select count(*) from pg_policy p where p.polrelid = c.oid) as policies
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'app' and c.relkind in ('r', 'p')
       order by 1`,
    );
    assert.ok(tables.length >= 16, `app has its tables (${tables.length})`);
    for (const table of tables) {
      assert.equal(table.rls, true, `${table.name} has RLS on`);
      assert.equal(table.policies, 0, `${table.name} has no policy`);
      for (const role of [...BROWSER_ROLES, 'public']) {
        const granted = await sql(
          `select privilege_type from information_schema.role_table_grants
           where table_schema = 'app' and table_name = $1 and grantee = $2`,
          [table.name.replace('app.', ''), role === 'public' ? 'PUBLIC' : role],
        );
        assert.deepEqual(granted, [], `${role} holds nothing on ${table.name}`);
      }
      for (const role of BROWSER_ROLES) {
        const any = await one(
          `select has_table_privilege($1, $2, 'select, insert, update, delete, truncate, references, trigger') as any`,
          [role, table.name],
        );
        assert.equal(any.any, false, `${role} cannot touch ${table.name}`);
      }
    }
  });

  test('no views, and no column of any table draws on a platform-wide sequence', async () => {
    const others = await sql(
      `select c.relname, c.relkind from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'app' and c.relkind in ('S', 'v', 'm')`,
    );
    assert.deepEqual(others, [], 'no sequence, view or materialised view in app');
    const columns = await sql(
      `select table_name, column_name from information_schema.columns
       where table_schema = 'app'
         and (is_identity = 'YES' or column_default like '%nextval%')`,
    );
    assert.deepEqual(columns, []);
  });

  test('every table that belongs to a workspace and has an id is unique on (workspace_id, id)', async () => {
    const missing = await sql(
      `select c.relname from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'app' and c.relkind = 'r'
         and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'workspace_id')
         and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'id')
         and c.relname <> 'audit_logs'
         and not exists (
           select 1 from pg_index i
           where i.indrelid = c.oid and i.indisunique
             and (select array_agg(a.attname::text order by k.n)
                  from unnest(i.indkey) with ordinality k(attnum, n)
                  join pg_attribute a on a.attrelid = c.oid and a.attnum = k.attnum)
                 = array['workspace_id', 'id']
         )`,
    );
    assert.deepEqual(missing, []);
  });

  test('every workspace table goes with its workspace by cascade', async () => {
    const loose = await sql(
      `select c.relname from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'app' and c.relkind = 'r'
         and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'workspace_id')
         and not exists (
           select 1 from pg_constraint k
           where k.conrelid = c.oid and k.contype = 'f'
             and k.confrelid = 'app.workspaces'::regclass and k.confdeltype = 'c'
         )`,
    );
    // The cells of a result have no foreign key at all, for the time a close
    // takes: they go with their group row, which goes with the workspace.
    assert.deepEqual(loose, [{ relname: 'result_cells' }]);
    const follow = await sql(
      `select t.tgenabled from pg_trigger t
       where t.tgrelid = 'app.result_groups'::regclass and t.tgname = 'result_cells_follow'`,
    );
    assert.deepEqual(follow, [{ tgenabled: 'O' }]);
  });
});

describe('functions', () => {
  test('every function of app, api and gate pins search_path to empty', async () => {
    const loose = await sql(
      `select p.oid::regprocedure::text as name from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = any($1)
         and not coalesce(p.proconfig, '{}') && array['search_path=""', 'search_path=']`,
      [SCHEMAS],
    );
    assert.deepEqual(loose, []);
  });

  test('no function is executable by PUBLIC', async () => {
    const open = await sql(
      `select p.oid::regprocedure::text as name from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = any($1)
         and (p.proacl is null or exists (
           select 1 from aclexplode(p.proacl) a where a.grantee = 0
         ))`,
      [SCHEMAS],
    );
    assert.deepEqual(open, []);
  });

  test('anon can execute api.platform_status and gate.check and nothing else', async () => {
    const rows = await sql(
      `select p.oid::regprocedure::text as name from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = any($1) and has_function_privilege('anon', p.oid, 'execute')
       order by 1`,
      [SCHEMAS],
    );
    assert.deepEqual(rows.map((row) => row.name), [
      'api.platform_status()',
      'gate."check"()',
    ]);
  });

  test('authenticated can execute every function of api, the hook, and nothing of app', async () => {
    const rows = await sql(
      `select n.nspname as schema, count(*) as all,
              count(*) filter (where has_function_privilege('authenticated', p.oid, 'execute')) as granted
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = any($1) group by 1 order by 1`,
      [SCHEMAS],
    );
    const by = Object.fromEntries(rows.map((row) => [row.schema, row]));
    assert.equal(by.api.granted, by.api.all);
    assert.equal(by.gate.granted, 1);
    assert.equal(by.app.granted, 0);
    assert.ok(by.app.all > 40);
  });

  test('every function of api is a security definer owned by the owner, returns jsonb, and catches its refusals', async () => {
    const rows = await sql(
      `select p.proname as name, p.prosecdef, format_type(p.prorettype, null) as returns,
              pg_get_userbyid(p.proowner) as owner, p.prosrc as source, p.provolatile
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'api' order by 1`,
    );
    assert.equal(rows.length, 98, 'the 28 functions of the foundations, the 36 of the domain, the 8 of the results, the 2 of registration, the 12 of Singapore, the 9 of the coach and the 3 of the structure');
    for (const row of rows) {
      assert.equal(row.prosecdef, true, `${row.name} is security definer`);
      assert.equal(row.returns, 'jsonb');
      assert.equal(row.owner, 'postgres');
      if (row.name === 'platform_status') {
        assert.equal(row.provolatile, 's', 'platform_status is stable, so a GET can answer it');
      } else {
        assert.equal(row.provolatile, 'v', `${row.name} is volatile, so the gate can count it`);
        assert.match(
          row.source,
          new RegExp(`exception when others then\\s+return app\\.refusal\\(sqlstate, sqlerrm, '${row.name}'\\);`),
          `${row.name} returns its refusals`,
        );
      }
    }
  });

  test('every function of api is in function_kinds, and every kind names a function', async () => {
    const rows = await sql(
      `select coalesce(p.proname, k.name) as name, p.proname is not null as fn, k.name is not null as kind
       from (select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'api') p
       full join app.function_kinds k on k.name = p.proname
       where p.proname is null or k.name is null`,
    );
    assert.deepEqual(rows, []);
  });

  test('no function of api is overloaded', async () => {
    const rows = await sql(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'api' group by 1 having count(*) > 1`,
    );
    assert.deepEqual(rows, []);
  });

  test('supabase/rpc.json is what the catalogue says', async () => {
    const client = await pool.connect();
    try {
      const current = render(await describeRpc(client));
      assert.equal(
        readFileSync(RPC_FILE, 'utf8'),
        current,
        'stale: run node tools/db/emit-rpc.mjs',
      );
    } finally {
      client.release();
    }
  });

  test('the pre-request hook is set on the role of the Data API', async () => {
    const row = await one(
      `select s.setconfig from pg_db_role_setting s
       join pg_roles r on r.oid = s.setrole where r.rolname = 'authenticator'`,
    );
    assert.ok(row.setconfig.includes('pgrst.db_pre_request=gate.check'));
  });
});

describe('the plan and the statuses as the migrations wrote them', () => {
  test('the free plan carries the design\'s figures', async () => {
    const { plan, settings } = await pristine();
    assert.deepEqual(
      {
        budget: plan.budget_bytes, margin: plan.margin_percent,
        people: plan.max_people, units: plan.max_org_units,
        surveys: plan.max_surveys, versions: plan.max_versions_per_survey,
        text: plan.survey_text_bytes, questions: plan.max_questions,
        cycles: plan.max_cycles, open: plan.max_open_cycles,
        ratees: plan.max_ratees, assignments: plan.max_assignments,
        comments: plan.assignment_text_bytes, settings: plan.settings_bytes,
        logo: plan.logo_bytes, facts: plan.audit_facts_bytes,
        owned: plan.max_workspaces_owned, created: plan.max_workspaces_created_30d,
        memberships: plan.max_memberships,
        calls: plan.calls_per_minute, writes: plan.writes_per_minute,
        answers: plan.answers_per_minute, logos: plan.logos_per_hour,
        exports: plan.exports_per_day, added: plan.people_added_per_day,
        out: plan.bytes_out_per_day,
      },
      {
        budget: 8000000, margin: 5, people: 50, units: 60, surveys: 6, versions: 5,
        text: 100000, questions: 60, cycles: 8, open: 2, ratees: 40, assignments: 400,
        comments: 3000, settings: 120000, logo: 30000, facts: 1000,
        owned: 2, created: 3, memberships: 10,
        calls: 120, writes: 20, answers: 40, logos: 20, exports: 5, added: 100,
        out: 20000000,
      },
    );
    assert.deepEqual(
      {
        preview: settings.preview, listedOnly: settings.listed_only, open: settings.workspace_creation_open,
        readOnly: settings.read_only, most: settings.max_workspaces,
        perDay: settings.max_workspaces_per_day, base: settings.db_base_mb,
        soft: settings.db_soft_limit_mb, hard: settings.db_hard_limit_mb,
        factor: Number(settings.disk_factor),
      },
      { preview: true, listedOnly: true, open: true, readOnly: false, most: 80, perDay: 10, base: 30, soft: 350, hard: 430, factor: 1.3 },
    );
  });

  test('the nine codes of the platform have their statuses', async () => {
    const rows = await sql(
      `select code, status from app.error_status where code = any($1) order by code`,
      [[
        'EMAIL_NOT_VERIFIED', 'ACCOUNT_BLOCKED', 'WORKSPACE_SUSPENDED', 'PREVIEW_ONLY',
        'ASSIGNMENT_HELD', 'PERSON_LINKED', 'QUOTA_EXCEEDED', 'PAYLOAD_TOO_LARGE', 'PLATFORM_FULL',
      ]],
    );
    assert.deepEqual(Object.fromEntries(rows.map((row) => [row.code, row.status])), {
      ACCOUNT_BLOCKED: 403, ASSIGNMENT_HELD: 403, EMAIL_NOT_VERIFIED: 403,
      PAYLOAD_TOO_LARGE: 413, PERSON_LINKED: 409, PLATFORM_FULL: 503,
      PREVIEW_ONLY: 403, QUOTA_EXCEEDED: 409, WORKSPACE_SUSPENDED: 403,
    });
  });
});

describe('the checks of the tables refuse their bad rows', () => {
  const bad = async (text: string, params: unknown[], code: string) => {
    const error = await failure(text, params);
    assert.ok(error, `refused: ${text.slice(0, 60)}`);
    assert.equal(error.code, code, error.message);
  };

  test('people', async () => {
    const A = await workspace('checks');
    const B = await workspace('checks-other');
    const row = (extra: string, values: string) =>
      `insert into app.people (workspace_id, username, email, display_name, role${extra})
       values ($1, 'someone', 'someone@orbit.test', 'Someone', 'STAFF'${values})`;
    // linked or pending, never half of each
    await bad(row(', google_sub', `, '123'`), [A.id], '23514');
    await bad(row(', accepted_at', ', now()'), [A.id], '23514');
    await bad(row(', user_id', ', $2'), [A.id, A.owner.userId], '23514');
    // a role outside the four, an address not in lower case, a bad username
    await bad(row('', '').replace(`'STAFF'`, `'OWNER'`), [A.id], '23514');
    await bad(row('', '').replace('someone@orbit.test', 'Someone@Orbit.test'), [A.id], '23514');
    await bad(row('', '').replace(`'someone',`, `'so',`), [A.id], '23514');
    await bad(row('', '').replace(`'Someone'`, `' Someone'`), [A.id], '23514');
    // a manager of another workspace, and oneself as manager
    await bad(row(', manager_id', ', $2'), [A.id, B.owner.personId], '23503');
    await bad(
      `update app.people set manager_id = id where id = $1`, [A.owner.personId], '23514',
    );
    // one address and one username per workspace, without regard to case
    await bad(row('', '').replace('someone@orbit.test', A.owner.email), [A.id], '23505');
    // the same account twice in one workspace
    await bad(
      row(', user_id, google_sub, accepted_at', ', $2, $3, now()'),
      [A.id, A.owner.userId, 'another-subject'], '23505',
    );
    await bad(
      row(', user_id, google_sub, accepted_at', ', $2, $3, now()'),
      [A.id, B.owner.userId, A.owner.sub], '23505',
    );
    // a person held by one account is never handed to another, nor readdressed
    await bad(`update app.people set google_sub = 'other' where id = $1`, [A.owner.personId], 'ORBPB');
    await bad(`update app.people set user_id = $2 where id = $1`, [A.owner.personId, B.owner.userId], 'ORBPB');
    await bad(`update app.people set email = 'elsewhere@orbit.test' where id = $1`, [A.owner.personId], 'ORBPB');
  });

  test('the organisation list and a person\'s place', async () => {
    const A = await workspace('units');
    const B = await workspace('units-other');
    const a = await threeLevels(A);
    const b = await threeLevels(B);
    const unit = async (ws: string, level: string, code: string, parent: string | null) =>
      (await one(
        `insert into app.org_units (workspace_id, level_id, name, code, parent_id)
         values ($1, $2, $3, $3, $4) returning id`,
        [ws, level, code, parent],
      )).id;
    const division = await unit(A.id, a.DIVISION, 'DIV', null);
    const branch = await unit(A.id, a.BRANCH, 'BR', division);
    const other = await unit(B.id, b.DIVISION, 'DIV', null);
    const add = `insert into app.org_units (workspace_id, level_id, name, code, parent_id) values ($1, $2, 'X', 'X', $3)`;
    await bad(add, [A.id, a.DIVISION, division], 'ORBOU'); // the top level with a parent
    await bad(add, [A.id, a.BRANCH, null], 'ORBOU'); // a lower level with none
    await bad(add, [A.id, a.UNIT, division], 'ORBOU'); // two levels below its parent
    await bad(add, [A.id, a.BRANCH, other], 'ORBOU'); // a parent of another workspace
    await bad(add, [A.id, b.DIVISION, null], 'ORBOU'); // a level of another workspace
    await bad(add.replace(`'X', 'X'`, `'X', 'div'`), [A.id, a.DIVISION, null], '23505');
    await bad(add.replace(`'X', 'X'`, `'X', 'a b'`), [A.id, a.DIVISION, null], '23514');
    // The place of an entry never changes outside the functions of the structure.
    await bad(`update app.org_units set level_id = $2 where id = $1`, [branch, a.UNIT], 'ORBOU');
    await bad(`update app.org_units set parent_id = null where id = $1`, [branch], 'ORBOU');
    // A person holds one entry of their own workspace, at any level.
    const place = `update app.people set org_unit_id = $2 where id = $1`;
    await bad(place, [A.owner.personId, other], '23503'); // another workspace's entry
    await sql(place, [A.owner.personId, division]);
    await sql(place, [A.owner.personId, branch]);
    await bad(`delete from app.org_units where id = $1`, [branch], '23503');
    // A level that holds entries cannot be deleted from under them, and a
    // level is never numbered beyond six or named with what a name may not hold.
    await bad(`delete from app.org_levels where id = $1`, [a.DIVISION], '23503');
    const level = `insert into app.org_levels (workspace_id, position, singular, plural) values ($1, $2, $3, $4)`;
    await bad(level, [A.id, 7, 'Seventh', 'Sevenths'], '23514');
    await bad(level, [A.id, 4, 'Bad<name>', 'Bads'], '23514');
    await bad(level, [A.id, 4, 'x'.repeat(31), 'Longs'], '23514');
    await bad(level, [A.id, 4, 'Fine', ' padded '], '23514');
  });

  test('settings, the logo and the single rows', async () => {
    const A = await workspace('single');
    await bad(
      `update app.workspace_settings set site = site || '{"logo": {"dataUrl": "data:x"}}' where workspace_id = $1`,
      [A.id], '23514',
    );
    await bad(
      `update app.workspace_settings set site = jsonb_build_object('logo', null, 'pad', repeat('x', 130000)) where workspace_id = $1`,
      [A.id], '23514',
    );
    await bad(
      `insert into app.workspace_logos (workspace_id, png, version) values ($1, '\\xffd8ffe000104a46'::bytea, 1)`,
      [A.id], '23514',
    );
    await bad(
      `insert into app.workspace_logos (workspace_id, png, version)
       values ($1, '\\x89504e470d0a1a0a'::bytea || convert_to(repeat('x', 30000), 'UTF8'), 1)`,
      [A.id], '23514',
    );
    await bad(`insert into app.platform_settings (id) values (false)`, [], '23514');
    await bad(`insert into app.platform_settings (id) values (true)`, [], '23505');
    await bad(`insert into app.workspaces (name, slug, created_by_sub) values ('  padded', $1, 'x')`, [slug()], '23514');
    await bad(`insert into app.workspaces (name, slug, created_by_sub) values ($1, $2, 'x')`, ['x'.repeat(81), slug()], '23514');
    // an address is never absent, never misshapen and never shared
    await bad(`insert into app.workspaces (name, created_by_sub) values ('No address', 'x')`, [], '23502');
    await bad(`insert into app.workspaces (name, slug, created_by_sub) values ('Bad address', 'Bad_Address', 'x')`, [], '23514');
    await bad(`insert into app.workspaces (name, slug, created_by_sub) values ('Same address', $1, 'x')`, [A.slug], '23505');
    await bad(`update app.workspaces set slug = 'a--b' where id = $1`, [A.id], '23514');
    await bad(`update app.workspace_usage set used_bytes = -1 where workspace_id = $1`, [A.id], '23514');
    await bad(`insert into app.function_kinds values ('thing', 'other', 8000)`, [], '23514');
    await bad(`insert into app.function_kinds values ('thing', 'read', 280001)`, [], '23514');
  });
});

describe('supabase/config.jsonc', () => {
  // The file is JSON with comments; none of its strings holds "//".
  const text = readFileSync(new URL('../config.jsonc', import.meta.url), 'utf8');
  const config = JSON.parse(
    text
      .split('\n')
      .filter((line) => !line.trim().startsWith('//'))
      .join('\n')
      .replace(/"(https?):\/\//g, '"$1:@@')
      .replace(/\/\/.*$/gm, '')
      .replace(/:@@/g, '://'),
  );

  test('exposes the schema api and nothing else', () => {
    assert.deepEqual(config.api.schemas, ['api']);
    assert.deepEqual(config.api.extra_search_path, []);
  });

  test('the coach is the one function, and the gateway verifies the caller\'s token before it runs', () => {
    assert.deepEqual(config.functions, { coach: { enabled: true, verify_jwt: true } });
  });

  test('Google is the only provider, and nothing else can sign in', () => {
    const enabled = Object.entries(config.auth.external)
      .filter(([, provider]: [string, any]) => provider.enabled)
      .map(([name]) => name);
    assert.deepEqual(enabled, ['google']);
    assert.equal(config.auth.email.enabled, false);
    assert.equal(config.auth.sms.enabled, false);
    assert.equal(config.auth.enable_anonymous_sign_ins, false);
    assert.equal(config.auth.enable_manual_linking, false);
    assert.equal(config.auth.web3, undefined);
    assert.equal(config.auth.third_party, undefined);
  });

  test('holds no secret: the Google secret is read from the environment', () => {
    assert.match(config.auth.external.google.secret, /^env\([A-Z_]+\)$/);
    assert.doesNotMatch(text, /GOCSPX-|sb_secret_|eyJ[A-Za-z0-9_-]{10,}\./);
  });

  test('is for the hosted major version of Postgres', async () => {
    const row = await one(`select current_setting('server_version_num')::int / 10000 as major`);
    assert.equal(config.db.major_version, row.major);
  });
});
