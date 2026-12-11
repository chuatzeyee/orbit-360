// Attack: wear the instance out, or get past the gate. Loops are stopped by
// the count of the account, refused or not; bodies are bounded before they
// are read; a call cannot run longer than the role allows.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  freshMinute, installProbe, one, removeProbes, resetRates, sql, withRealRates,
} from '../helpers/db.ts';
import { faultCount, ok, refused, stopped } from '../helpers/expect.ts';
import { account, signInAgain } from '../helpers/personas.ts';
import { call } from '../helpers/rest.ts';
import { mint, newId } from '../helpers/tokens.ts';
import {
  argsFor, functions, member, png, snapshot, suite, world, workspace, type World, slug,
} from '../helpers/world.ts';

suite();

let w: World;
before(async () => {
  w = await world();
});

const limitOf = (answer: { body: any }) => JSON.parse(answer.body.details).limit;

describe('loops', () => {
  test('a loop of logo fetches stops at 20 in an hour, across workspaces and sign-ins, and for that account only', async () => {
    const A = await workspace('logo-loop');
    const B = await workspace('logo-loop-b');
    const reader = await member(A);
    const also = await member(A);
    await ok(A.owner, 'save_workspace_logo', { ws: A.id, png_base64: png(512, 512, 30000) });
    await resetRates();
    await withRealRates(async () => {
      for (let n = 1; n <= 20; n += 1) {
        // Fetches that find nothing, or are refused, count as well.
        const target = n % 5 === 0 ? B.id : A.id;
        const answer = await call(reader, 'workspace_logo', { ws: target });
        assert.ok([200, 404].includes(answer.status), `fetch ${n}: HTTP ${answer.status}`);
      }
      const over = await stopped(reader, 'workspace_logo', { ws: A.id }, 429);
      assert.equal(over.body.message, 'RATE_LIMITED');
      assert.equal(limitOf(over), 'logosPerHour');
      assert.ok(JSON.stringify(over.body).length < 300, 'the refusal is small');
      await stopped(await signInAgain(reader), 'workspace_logo', { ws: A.id }, 429);
      // The count is of the hour, not of the minute.
      await sql(`update app.rate_minutes set minute = minute - interval '50 minutes' where user_id = $1`, [reader.userId]);
      await stopped(reader, 'workspace_logo', { ws: A.id }, 429);
      await sql(`update app.rate_minutes set minute = minute - interval '11 minutes' where user_id = $1`, [reader.userId]);
      await ok(reader, 'workspace_logo', { ws: A.id });
      // Everything else still works for that account, and the logo for another.
      await ok(reader, 'site_settings', { ws: A.id });
      await ok(also, 'workspace_logo', { ws: A.id });
    });
  });

  test('a loop of refused writes is rate limited like a loop of accepted ones', async () => {
    await resetRates();
    await withRealRates(async () => {
      await freshMinute();
      const digest = await snapshot(w.A.id);
      const attempts: [any, string, Record<string, unknown>, string][] = [
        [w.staffA, 'create_person', { ws: w.A.id, body: '{}' }, 'FORBIDDEN'],
        [w.superB, 'save_site_settings', { ws: w.A.id, body: '{}', edit_counter: 0 }, 'NOT_FOUND'],
        [w.hrA, 'save_org_unit', { ws: w.A.id, body: 'not json' }, 'VALIDATION_FAILED'],
        [w.stranger, 'delete_workspace', { ws: w.A.id, confirm_name: w.A.name }, 'NOT_FOUND'],
      ];
      for (const [who, name, args, code] of attempts) {
        for (let n = 1; n <= 20; n += 1) {
          await refused(who, name, args, code);
        }
        const over = await stopped(who, name, args, 429);
        assert.equal(limitOf(over), 'writesPerMinute', name);
        // Another writing function is behind the same count.
        await stopped(who, 'leave_workspace', { ws: newId() }, 429);
      }
      assert.equal(await snapshot(w.A.id), digest);
    });
    await resetRates();
  });

  test('a call that is turned away for its rate does not reach the function', async () => {
    await installProbe('zz_counted', '', `
      insert into harness.entered (name) values ('zz_counted');
      return '{}'::jsonb;`);
    try {
      await resetRates();
      await withRealRates(async () => {
        await freshMinute();
        const persona = await account();
        for (let n = 0; n < 30; n += 1) {
          await call(persona, 'zz_counted');
        }
        const entered = await one(`select count(*) as n from harness.entered where name = 'zz_counted'`);
        assert.equal(entered.n, 20);
      });
    } finally {
      await removeProbes();
      await sql(`delete from harness.entered where name = 'zz_counted'`);
      await resetRates();
    }
  });

  test('a new session, a forged claim or another workspace does not reset the count', async () => {
    await resetRates();
    await withRealRates(async () => {
      await freshMinute();
      const persona = await account();
      for (let n = 0; n < 20; n += 1) {
        await call(persona, 'accept_invitation', { invitation_id: newId() });
      }
      for (const who of [
        persona, await signInAgain(persona),
        { token: mint(persona, { user_metadata: { plan: 'unlimited' }, rate: 'none' }) },
      ]) {
        await stopped(who, 'accept_invitation', { invitation_id: newId() }, 429);
      }
    });
    await resetRates();
  });
});

describe('bodies', () => {
  test('a body over a function\'s bound is refused for every function, before it is parsed', async () => {
    const faults = await faultCount();
    const digest = await snapshot(w.A.id);
    const seen = new Set<number>();
    for (const rpc of functions()) {
      // The arguments are the function's own and would be accepted; blank
      // space after them takes the body over the bound.
      const args = JSON.stringify(argsFor(rpc, {
        ws: w.A.id, person_id: w.staffA.personId, unit_id: newId(), confirm_name: 'not the name', invitation_id: newId(),
      }));
      const answer = await call(w.superA, rpc.name, {}, { rawBody: args + ' '.repeat(rpc.maxBodyBytes + 1 - args.length) });
      assert.equal(answer.status, 413, `${rpc.name}: HTTP ${answer.status}`);
      assert.equal(answer.body.message, 'PAYLOAD_TOO_LARGE');
      assert.deepEqual(JSON.parse(answer.body.details), { maxBytes: rpc.maxBodyBytes });
      // Not JSON at all, and as large: turned away by the Data API or by the gate, never run.
      const junk = await call(w.superA, rpc.name, {}, { rawBody: 'x'.repeat(rpc.maxBodyBytes + 1) });
      assert.ok(junk.status >= 400 && junk.status < 500, `${rpc.name}: HTTP ${junk.status}`);
      seen.add(junk.status);
    }
    console.log(`      a body that is not JSON and over the bound: HTTP ${[...seen].join(', ')}`);
    assert.equal(await faultCount(), faults);
    assert.equal(await snapshot(w.A.id), digest);
  });

  test('no function takes more than 150 kB but the three that carry a report design, and most take 8', () => {
    const carriers = ['create_report_template', 'save_report_template_draft', 'publish_report_template'];
    const bounds = functions().filter((rpc) => !carriers.includes(rpc.name)).map((rpc) => rpc.maxBodyBytes);
    assert.ok(Math.max(...bounds) <= 150000);
    assert.deepEqual(functions().filter((rpc) => carriers.includes(rpc.name)).map((rpc) => rpc.maxBodyBytes), [280000, 280000, 280000]);
    assert.ok(bounds.filter((bound) => bound === 8000).length >= 20);
  });

  test('a body just under the bound that is not what the function expects is an ordinary refusal, never a fault', async () => {
    const faults = await faultCount();
    const digest = await snapshot(w.A.id);
    const fill = (bytes: number) => 'x'.repeat(Math.max(bytes - 200, 0));
    const hostile: [string, Record<string, unknown>][] = [
      ['create_person', { ws: w.A.id, body: fill(8000) }],
      ['create_person', { ws: w.A.id, body: JSON.stringify({ username: { $ne: 1 }, role: ['SUPER_ADMIN'], email: null }) }],
      ['create_person', { ws: w.A.id, body: `{"a":${'['.repeat(3000)}${']'.repeat(3000)}}` }],
      ['update_person', { ws: w.A.id, person_id: w.staffA.personId, body: '{"expectedUpdatedAt": "yesterday"}' }],
      ['update_person', { ws: w.A.id, person_id: w.staffA.personId, body: '"a string"' }],
      ['update_person', { ws: w.A.id, person_id: w.staffA.personId, body: 'null' }],
      ['people', { ws: w.A.id, filter: `{"q": "${'%'.repeat(500)}"}` }],
      ['people', { ws: w.A.id, filter: `{"q": "'; drop table app.people; --", "sort": "id; select pg_sleep(5)"}` }],
      ['people', { ws: w.A.id, filter: '{"page": -1, "pageSize": 100000000}' }],
      ['save_org_unit', { ws: w.A.id, body: `{"level": "DIVISION", "parentId": null, "name": "\\u0000", "code": "A"}` }],
      ['save_site_settings', { ws: w.A.id, body: fill(150000), edit_counter: 0 }],
      ['save_site_settings', { ws: w.A.id, body: `{"companyName": "x", "privacyPolicy": ${'{"content":['.repeat(2000)}`, edit_counter: 0 }],
      ['save_workspace_logo', { ws: w.A.id, png_base64: fill(60000) }],
      ['set_role', { ws: w.A.id, person_id: w.staffA.personId, role: `STAFF'; update app.people set role = 'SUPER_ADMIN` }],
      ['create_workspace', { name: fill(8000), slug: slug() }],
      ['delete_workspace', { ws: w.A.id, confirm_name: `${w.A.name}' or '1'='1` }],
    ];
    for (const [name, args] of hostile) {
      const answer = await call(w.superA, name, args);
      assert.ok(
        answer.status >= 400 && answer.status < 500,
        `${name}: HTTP ${answer.status} ${JSON.stringify(answer.body).slice(0, 200)}`,
      );
      assert.equal(typeof answer.body.code, 'string');
      assert.ok(!JSON.stringify(answer.body).includes('xxxxxxxxxx'), 'the value received is not repeated');
    }
    assert.equal(await faultCount(), faults, 'none of it was an error the function did not expect');
    assert.equal(await snapshot(w.A.id), digest);
    assert.equal((await one(`select count(*) as n from app.people`)).n > 0, true);
  });

  test('arguments of the wrong type, missing or unknown never reach a function', async () => {
    const digest = await snapshot(w.A.id);
    const bad: [string, unknown][] = [
      ['me', { ws: 'not-a-uuid' }], ['me', {}], ['me', { ws: w.A.id, as: w.superA.personId }],
      ['me', { ws: [w.A.id, w.B.id] }], ['me', [{ ws: w.B.id }]], ['person', { ws: w.A.id, person_id: { id: 1 } }],
      ['set_role', { ws: w.A.id, person_id: w.staffA.personId, role: 'SUPER_ADMIN', actor: w.superA.personId }],
      ['delete_workspace', { ws: w.A.id }], ['save_site_settings', { ws: w.A.id, body: '{}', edit_counter: 'x' }],
    ];
    for (const [name, args] of bad) {
      const answer = await call(w.staffA, name, {}, { rawBody: JSON.stringify(args) });
      assert.ok(answer.status >= 400 && answer.status < 500, `${name} ${JSON.stringify(args)}: HTTP ${answer.status}`);
    }
    assert.equal(await snapshot(w.A.id), digest);
  });
});

describe('the surface', () => {
  test('anon on every function: nothing but platform_status, with or without a token that says anon', async () => {
    const digest = await snapshot(w.A.id);
    const target = {
      ws: w.A.id, person_id: w.staffA.personId, unit_id: newId(), confirm_name: w.A.name, invitation_id: w.invited.personId,
    };
    const anonymous = [null, { token: mint(w.superA, { role: 'anon' }) }];
    for (const rpc of functions()) {
      for (const who of anonymous) {
        for (const method of ['POST', 'GET']) {
          const query = new URLSearchParams(argsFor(rpc, target) as any).toString();
          const answer = await call(who, rpc.name, argsFor(rpc, target), {
            method, path: method === 'GET' ? `/rpc/${rpc.name}?${query}` : undefined,
          });
          if (rpc.name === 'platform_status') {
            assert.equal(rpc.anon, true);
            assert.equal(answer.status, 200);
          } else {
            assert.equal(rpc.anon, false, rpc.name);
            assert.ok(answer.status >= 400 && answer.status < 500, `${method} ${rpc.name}: HTTP ${answer.status}`);
            assert.equal(answer.body?.code === undefined || /^(PGRST|42501|PT)/.test(answer.body.code), true, `${rpc.name} was entered: ${JSON.stringify(answer.body)}`);
          }
        }
      }
    }
    assert.equal(await snapshot(w.A.id), digest);
  });

  test('a GET, a HEAD, a PUT, a PATCH or a DELETE of any function but platform_status does nothing, even for a super administrator', async () => {
    const digest = await snapshot(w.A.id);
    await resetRates();
    const target = { ws: w.A.id, person_id: w.staffA.personId, unit_id: newId(), confirm_name: w.A.name, invitation_id: newId() };
    for (const rpc of functions().filter((each) => each.name !== 'platform_status')) {
      const query = new URLSearchParams(argsFor(rpc, target) as any).toString();
      for (const method of ['GET', 'HEAD', 'PUT', 'PATCH', 'DELETE']) {
        const answer = await call(w.superA, rpc.name, argsFor(rpc, target), { method, path: `/rpc/${rpc.name}?${query}` });
        assert.ok([404, 405].includes(answer.status), `${method} ${rpc.name}: HTTP ${answer.status}`);
      }
    }
    assert.equal(await snapshot(w.A.id), digest);
    assert.equal((await ok(w.superA, 'me', { ws: w.A.id })).role, 'SUPER_ADMIN');
    assert.equal((await one('select count(*) as n from app.workspaces where id = $1', [w.A.id])).n, 1);
  });

  test('a method override, a preference or a profile header opens nothing', async () => {
    const digest = await snapshot(w.A.id);
    const headerSets: Record<string, string>[] = [
      { 'x-http-method-override': 'GET' }, { prefer: 'tx=rollback, params=single-object, return=representation' },
      { prefer: 'timeout=600' }, { 'content-profile': 'app' }, { 'accept-profile': 'app' },
      { 'content-profile': 'gate' }, { 'content-profile': 'auth' }, { 'x-forwarded-for': '127.0.0.1', 'x-real-ip': '127.0.0.1' },
      { apikey: 'service_role', 'x-client-info': 'supabase-admin' },
    ];
    for (const headers of headerSets) {
      const asStaff = await call(w.staffA, 'people', { ws: w.A.id }, { headers });
      assert.ok(asStaff.status >= 400, `${JSON.stringify(headers)}: HTTP ${asStaff.status}`);
      const settings = await call(w.staffA, 'settings', {}, { headers });
      assert.ok(settings.status >= 400, `app.settings with ${JSON.stringify(headers)}`);
      const hook = await call(w.staffA, 'check', {}, { headers });
      assert.ok(hook.status >= 400, `gate.check with ${JSON.stringify(headers)}`);
    }
    assert.equal(await snapshot(w.A.id), digest);
  });

  test('there is no GraphQL, storage or realtime door on the Data API of the harness', async () => {
    for (const path of ['/graphql/v1', '/storage/v1/object/list/logos', '/realtime/v1/websocket', '/functions/v1/x', '/pg-meta/tables']) {
      for (const who of [w.superA, null]) {
        const answer = await call(who, '', {}, { path, rawBody: '{"query": "{ peopleCollection { edges { node { id } } } }"}' });
        assert.ok(answer.status >= 400 && answer.status < 500, `${path}: HTTP ${answer.status}`);
      }
    }
  });
});

describe('time', () => {
  before(async () => {
    await installProbe('zz_slow', 'seconds int default 0', `
      perform pg_sleep(seconds);
      insert into harness.entered (name) values ('zz_slow');
      return '{"finished": true}'::jsonb;
    exception when others then
      insert into harness.entered (name) values ('zz_slow caught');
      return '{"caught": true}'::jsonb;`);
  });
  after(async () => {
    await removeProbes();
    await sql(`delete from harness.entered where name like 'zz_slow%'`);
  });

  test('a 9-second call is cancelled at 8, its handler cannot swallow that, and nothing of it stays', async () => {
    const persona = await account();
    assert.deepEqual(await ok(persona, 'zz_slow', { seconds: 0 }), { finished: true });
    const started = Date.now();
    const answer = await call(persona, 'zz_slow', { seconds: 9 });
    const took = Date.now() - started;
    assert.ok(answer.status >= 500, `HTTP ${answer.status} ${JSON.stringify(answer.body)}`);
    assert.equal(answer.body.code, '57014');
    assert.ok(took >= 7500 && took < 8900, `cancelled after ${took} ms`);
    const left = await sql(`select name from harness.entered where name like 'zz_slow%'`);
    assert.deepEqual(left.map((row) => row.name), ['zz_slow'], 'only the quick call left a mark');
    // The connection is given back in working order.
    await ok(persona, 'session');
  });

  test('the limits are set on the roles, where a request cannot change them', async () => {
    const rows = await sql(
      `select r.rolname, s.setconfig from pg_roles r
       join pg_db_role_setting s on s.setrole = r.oid
       where r.rolname in ('anon', 'authenticated', 'authenticator') order by 1`,
    );
    const config = Object.fromEntries(rows.map((row) => [row.rolname, row.setconfig.join(' ')]));
    assert.match(config.anon, /statement_timeout=3s/);
    assert.match(config.authenticated, /statement_timeout=8s/);
    assert.match(config.authenticator, /pgrst\.db_pre_request=gate\.check/);
    const answer = await call(w.staffA, 'session', {}, { headers: { prefer: 'timeout=600' } });
    assert.equal(answer.status, 200);
  });
});
