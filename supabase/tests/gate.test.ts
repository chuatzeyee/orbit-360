// The gate: the pre-request hook counts every call, refused or not, and stops
// what it can before the function runs.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import {
  freshMinute, installProbe, one, removeProbes, resetRates, sql,
  withPlan, withRealRates,
} from './helpers/db.ts';
import { ok, refused, stopped } from './helpers/expect.ts';
import { account } from './helpers/personas.ts';
import { call, REST } from './helpers/rest.ts';
import { newId } from './helpers/tokens.ts';
import { invite, suite, workspace, slug } from './helpers/world.ts';

suite();

const counts = (userId: string) =>
  one(
    `select coalesce(sum(calls), 0)::int as calls, coalesce(sum(writes), 0)::int as writes,
            coalesce(sum(logos), 0)::int as logos
     from app.rate_minutes where user_id = $1`,
    [userId],
  );

describe('a refusal is an answer, and is counted', () => {
  test('a refusal returned by a function carries its HTTP status through the Data API', async () => {
    const persona = await account();
    const answer = await call(persona, 'me', { ws: newId() });
    assert.equal(answer.status, 404);
    assert.deepEqual(Object.keys(answer.body).sort(), ['code', 'details', 'hint', 'message']);
    assert.equal(answer.body.code, 'NOT_FOUND');
    assert.match(answer.headers.get('content-type') ?? '', /application\/json/);
  });

  test('a run of refused calls is counted call by call', async () => {
    const persona = await account();
    for (let n = 0; n < 7; n += 1) {
      await refused(persona, 'decline_invitation', { invitation_id: newId() }, 'NOT_FOUND');
    }
    await ok(persona, 'session');
    assert.deepEqual(await counts(persona.userId), { calls: 8, writes: 7, logos: 0 });
  });

  test('what a refused call wrote is undone, and only that', async () => {
    const A = await workspace('undone');
    const before_ = await one('select * from app.workspace_usage where workspace_id = $1', [A.id]);
    // The same username twice: the second is refused after the function has
    // already taken its lock and read its counts.
    const person = await invite(A, 'STAFF');
    await refused(
      A.owner, 'create_person',
      { ws: A.id, body: JSON.stringify({ username: person.username, displayName: 'Twin', email: 'twin@orbit.test', role: 'STAFF' }) },
      'USERNAME_TAKEN',
    );
    const after_ = await one('select * from app.workspace_usage where workspace_id = $1', [A.id]);
    assert.equal(after_.audit_seq, before_.audit_seq + 1, 'one audit row, for the one success');
    const people = await one('select count(*) as n from app.people where workspace_id = $1', [A.id]);
    assert.equal(people.n, 2);
  });

  test('an error that is not a refusal of ours becomes INTERNAL_ERROR, is recorded, and is still counted', async () => {
    await installProbe('zz_broken', '', `
      begin
        perform 1 / 0;
        return '{}'::jsonb;
      exception when others then
        return app.refusal(sqlstate, sqlerrm, 'zz_broken');
      end;`);
    try {
      const persona = await account();
      const details = await refused(persona, 'zz_broken', {}, 'INTERNAL_ERROR');
      assert.equal(details, null, 'nothing of the error leaves');
      const fault = await one(
        `select function_name, sqlstate, message from app.faults order by at desc limit 1`,
      );
      assert.deepEqual(fault, { function_name: 'zz_broken', sqlstate: '22012', message: 'division by zero' });
      assert.equal((await counts(persona.userId)).calls, 1);
      await sql(`delete from app.faults where function_name = 'zz_broken'`);
    } finally {
      await removeProbes();
    }
  });
});

describe('the limits of an account', () => {
  test('the limit bites at the 121st call of a minute', async () => {
    await withRealRates(async () => {
      await freshMinute();
      const persona = await account();
      const other = await account();
      for (let n = 1; n <= 120; n += 1) {
        const answer = await call(persona, 'session');
        assert.equal(answer.status, 200, `call ${n}`);
      }
      const over = await stopped(persona, 'session', {}, 429);
      assert.equal(over.body.message, 'RATE_LIMITED');
      assert.deepEqual(JSON.parse(over.body.details), { limit: 'callsPerMinute' });
      // The counter stays at its limit; another account is not touched.
      await stopped(persona, 'session', {}, 429);
      assert.equal((await counts(persona.userId)).calls, 120);
      await ok(other, 'session');
    });
  });

  test('20 writes a minute, and refused writes count towards them', async () => {
    await withRealRates(async () => {
      await freshMinute();
      const persona = await account();
      for (let n = 1; n <= 20; n += 1) {
        await refused(persona, 'accept_invitation', { invitation_id: newId() }, 'NOT_FOUND');
      }
      const over = await stopped(persona, 'accept_invitation', { invitation_id: newId() }, 429);
      assert.deepEqual(JSON.parse(over.body.details), { limit: 'writesPerMinute' });
      // Reading is still allowed.
      await ok(persona, 'session');
    });
  });

  test('workspaces attempted in a day, people added in a day, and bytes drawn in a day', async () => {
    const persona = await account();
    await withPlan({ creations_per_day: 3 }, async () => {
      for (let n = 0; n < 3; n += 1) {
        await refused(persona, 'create_workspace', { name: '', slug: slug() }, 'VALIDATION_FAILED');
      }
      const over = await stopped(persona, 'create_workspace', { name: '', slug: slug() }, 429);
      assert.deepEqual(JSON.parse(over.body.details), { limit: 'creationsPerDay' });
    });

    const A = await workspace('added');
    await withPlan({ people_added_per_day: 2 }, async () => {
      await invite(A);
      await refused(A.owner, 'create_person', { ws: A.id, body: '{}' }, 'VALIDATION_FAILED');
      const over = await stopped(A.owner, 'create_person', { ws: A.id, body: '{}' }, 429);
      assert.deepEqual(JSON.parse(over.body.details), { limit: 'peopleAddedPerDay' });
    });

    const reader = await account();
    const first = await ok(reader, 'session');
    const size = JSON.stringify(first).length;
    const drawn = await one('select bytes_out from app.rate_days where user_id = $1', [reader.userId]);
    assert.ok(Math.abs(drawn.bytes_out - size) < 40, `the answer is counted (${drawn.bytes_out} of ${size})`);
    await withPlan({ bytes_out_per_day: drawn.bytes_out * 3 }, async () => {
      await ok(reader, 'session');
      await ok(reader, 'session');
      const over = await stopped(reader, 'session', {}, 429);
      assert.deepEqual(JSON.parse(over.body.details), { limit: 'bytesOutPerDay' });
    });
  });

  test('old counts are forgotten', async () => {
    const persona = await account();
    await sql(
      `insert into app.rate_minutes (user_id, minute, calls) values ($1, date_trunc('minute', now()) - interval '3 hours', 500);
       insert into app.rate_days (user_id, day, bytes_out) values ($1, app.today() - 5, 5)`
        .replaceAll('$1', `'${persona.userId}'`),
    );
    // The clean-up runs one call in fifty.
    for (let n = 0; n < 400; n += 1) {
      await call(persona, 'session');
      if (n % 50 === 49) {
        const left = await one(
          `select (select count(*) from app.rate_minutes where user_id = $1 and calls = 500) as minutes,
                  (select count(*) from app.rate_days where user_id = $1 and bytes_out = 5) as days`,
          [persona.userId],
        );
        if (left.minutes === 0 && left.days === 0) {
          return;
        }
      }
    }
    assert.fail('the old rows were never deleted');
  });
});

describe('what the gate stops before the function', () => {
  before(async () => {
    await installProbe('zz_probe', `pad text default ''`, `
      insert into harness.entered (name) values ('zz_probe');
      return '{"entered": true}'::jsonb;`);
  });
  after(async () => {
    await removeProbes();
  });
  const entered = async () =>
    (await one(`select count(*) as n from harness.entered where name = 'zz_probe'`)).n;

  test('an oversized body is refused by its declared length, and the function is never entered', async () => {
    const persona = await account();
    const start = await entered();
    assert.deepEqual(await ok(persona, 'zz_probe', { pad: 'x'.repeat(7000) }), { entered: true });
    assert.equal(await entered(), start + 1);

    const over = await stopped(persona, 'zz_probe', { pad: 'x'.repeat(8000) }, 413);
    assert.equal(over.body.message, 'PAYLOAD_TOO_LARGE');
    assert.deepEqual(JSON.parse(over.body.details), { maxBytes: 8000 });
    assert.equal(await entered(), start + 1, 'the function did not run');
    // Padding outside the arguments counts too: it is the body that is measured.
    await stopped(persona, 'zz_probe', {}, 413, { rawBody: `{"pad": "x"}${' '.repeat(8000)}` });
    assert.equal(await entered(), start + 1);
  });

  test('a body with no declared length is refused', async () => {
    const persona = await account();
    const start = await entered();
    const url = new URL(`${REST}/rpc/zz_probe`);
    const status = await new Promise<number>((resolve, reject) => {
      const outgoing = request(
        {
          host: url.hostname, port: url.port, path: url.pathname, method: 'POST',
          headers: {
            authorization: `Bearer ${persona.token}`,
            'content-type': 'application/json',
            'transfer-encoding': 'chunked',
          },
        },
        (incoming) => {
          incoming.resume();
          incoming.on('end', () => resolve(incoming.statusCode ?? 0));
        },
      );
      outgoing.on('error', reject);
      outgoing.write('{"pad":');
      outgoing.end('"x"}');
    });
    assert.equal(status, 411);
    assert.equal(await entered(), start);
  });

  test('an unknown function, and anything that is not a function', async () => {
    const persona = await account();
    for (const path of ['/rpc/no_such_function', '/rpc/check', '/people', '/workspaces', '/', '/rpc/']) {
      for (const method of ['GET', 'POST']) {
        const answer = await call(persona, '', {}, { method, path });
        assert.ok([404, 405].includes(answer.status), `${method} ${path}: HTTP ${answer.status}`);
      }
    }
  });

  test('a function in api that the gate does not know is refused, whatever it is', async () => {
    const persona = await account();
    await sql(`delete from app.function_kinds where name = 'zz_probe'`);
    try {
      const start = await entered();
      await stopped(persona, 'zz_probe', {}, 404);
      assert.equal(await entered(), start);
    } finally {
      await sql(`insert into app.function_kinds values ('zz_probe', 'write', 8000)`);
    }
  });

  test('only POST, except for platform_status', async () => {
    const persona = await account();
    for (const method of ['GET', 'HEAD', 'PUT', 'PATCH', 'DELETE']) {
      for (const name of ['session', 'zz_probe', 'delete_my_account']) {
        const answer = await call(persona, name, {}, { method });
        assert.ok([404, 405].includes(answer.status), `${method} ${name}: HTTP ${answer.status}`);
      }
    }
    assert.equal((await call(persona, 'platform_status', {}, { method: 'GET' })).status, 200);
    assert.equal((await counts(persona.userId)).calls, 0, 'nothing of this was counted or let in');
  });
});

describe('platform_status is the one anonymous call', () => {
  test('GET and POST, with no token, cacheable for a minute', async () => {
    await resetRates();
    for (const method of ['GET', 'POST']) {
      const answer = await call(null, 'platform_status', {}, { method });
      assert.equal(answer.status, 200);
      assert.deepEqual(Object.keys(answer.body).sort(), [
        'agreements', 'full', 'limits', 'listedOnly', 'notice', 'open', 'operatorContact', 'preview', 'readOnly',
        'retentionChoices', 'retentionDefault', 'singaporeOnly',
      ]);
      assert.equal(answer.headers.get('cache-control'), 'public, max-age=60');
      assert.ok(JSON.stringify(answer.body).length < 650);
    }
    assert.equal((await one('select count(*) as n from app.rate_minutes')).n, 0);
  });

  test('anon is refused every other function by the Data API itself', async () => {
    const names = (await sql(`select name from app.function_kinds where name <> 'platform_status'`)).map((row) => row.name);
    assert.ok(names.length >= 27);
    for (const name of names) {
      const answer = await call(null, name, {});
      assert.ok([401, 404].includes(answer.status), `${name}: HTTP ${answer.status}`);
      assert.notEqual(answer.body?.code, 'UNAUTHENTICATED', 'the function body was never reached');
    }
  });
});
