// Attack: the address of an organisation. Take one that is not yours, smuggle
// something through one, learn more from one than "free" or "taken", or find
// out who exists faster than the gate allows.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { freshMinute, one, sql, withRealRates } from '../helpers/db.ts';
import { faultCount, ok, refused, stopped } from '../helpers/expect.ts';
import { account } from '../helpers/personas.ts';
import { call } from '../helpers/rest.ts';
import { mint, newId } from '../helpers/tokens.ts';
import { argsFor, functions, slug, snapshot, suite, world, type World } from '../helpers/world.ts';

suite();

let w: World;
before(async () => {
  w = await world();
});

const workspaces = async () => (await one('select count(*) as n from app.workspaces')).n;

/** Texts that are not slugs and would do harm if any layer took them for one. */
const HOSTILE: [string, string][] = [
  ['SQL', `x'; drop table app.workspaces; --`], ['SQL in a slug\'s clothes', `a' or '1'='1`],
  ['a comment', 'acme--'], ['a path upwards', '../admin'], ['a path', 'o/acme'], ['an encoded slash', 'acme%2fadmin'],
  ['a backslash', 'acme\\admin'], ['a host', 'acme.example.org'], ['a port', 'acme:8080'], ['a query', 'acme?x=1'],
  ['a fragment', 'acme#top'], ['a user', 'user@acme'], ['markup', '<script>alert(1)</script>'],
  ['a wildcard', '*'], ['a pattern', 'acme%'], ['an underscore pattern', 'a_me'],
  ['a Cyrillic letter that looks Latin', 'аcme'], ['a full-width letter', 'ａcme'],
  ['a zero-width space', 'ac​me'], ['a right-to-left mark', 'ac‮me'], ['a tab', 'ac\tme'],
  ['a carriage return and a line feed', 'acme\r\nx'], ['a trailing line feed', 'acme\n'],
  ['upper case of a reserved word', 'WWW'], ['padded', '  acme  '], ['punycode marks', 'xn--acme'],
  ['a dotless i', 'adım'], ['a combining accent', 'acmé'],
];

describe('what is not a slug never becomes one', () => {
  test('SQL, paths, hosts, markup and look-alike letters are refused as a shape, create nothing and fault nothing', async () => {
    const who = await account({ label: 'smuggler' });
    const before_ = await workspaces();
    const faults = await faultCount();
    for (const [label, value] of HOSTILE) {
      const details = await refused(who, 'create_workspace', { name: 'Smuggled', slug: value }, 'SLUG_NOT_ALLOWED');
      assert.deepEqual(details, { reason: 'SHAPE' }, label);
      const answer = await ok(who, 'slug_available', { slug: value });
      assert.deepEqual(answer, { slug: value.slice(0, 64), available: false, reason: 'SHAPE' }, label);
    }
    assert.equal(await workspaces(), before_);
    assert.equal(await faultCount(), faults);
    assert.equal((await one(`select count(*) as n from app.workspaces where not app.slug_shape(slug)`)).n, 0);
    assert.equal((await one(`select to_regclass('app.workspaces') is not null as there`)).there, true);
  });

  test('a null byte never reaches a function', async () => {
    const who = await account();
    const before_ = await workspaces();
    for (const name of ['create_workspace', 'slug_available']) {
      const args = name === 'slug_available' ? { slug: 'ac\u0000me' } : { name: 'Null', slug: 'ac\u0000me' };
      const answer = await call(who, name, args);
      assert.ok(answer.status >= 400 && answer.status < 500, `${name}: HTTP ${answer.status}`);
    }
    assert.equal(await workspaces(), before_);
  });

  test('10,000 characters are stopped by the gate before anything reads them; 7,000 are a shape', async () => {
    const who = await account();
    const faults = await faultCount();
    const long = 'a'.repeat(10000);
    for (const [name, args] of [
      ['create_workspace', { name: 'Long', slug: long }], ['slug_available', { slug: long }],
    ] as [string, Record<string, unknown>][]) {
      const answer = await stopped(who, name, args, 413);
      assert.ok(!JSON.stringify(answer.body).includes('aaaaaaaaaa'), 'the value received is not repeated');
    }
    const shorter = 'a'.repeat(7000);
    assert.deepEqual(
      await refused(who, 'create_workspace', { name: 'Long', slug: shorter }, 'SLUG_NOT_ALLOWED'), { reason: 'SHAPE' },
    );
    const answer = await ok(who, 'slug_available', { slug: shorter });
    assert.deepEqual(answer, { slug: 'a'.repeat(64), available: false, reason: 'SHAPE' });
    assert.equal(await faultCount(), faults);
  });

  test('a slug of the wrong type, missing or doubled never reaches the function', async () => {
    const who = await account();
    const before_ = await workspaces();
    const bad: [string, unknown][] = [
      ['create_workspace', { name: 'No Address' }],
      ['create_workspace', { name: 'Two', slug: [slug(), slug()] }],
      ['create_workspace', { name: 'Object', slug: { $ne: null } }],
      ['create_workspace', { name: 'Extra', slug: slug(), id: w.B.id }],
      ['create_workspace', { name: 'Extra', slug: slug(), created_by_sub: w.superB.sub }],
      ['slug_available', {}],
      ['slug_available', { slug: slug(), ws: w.B.id }],
    ];
    for (const [name, args] of bad) {
      const answer = await call(who, name, {}, { rawBody: JSON.stringify(args) });
      assert.ok(answer.status >= 400 && answer.status < 500, `${name} ${JSON.stringify(args)}: HTTP ${answer.status}`);
    }
    // A number is read as its text by the Data API, and is then a shape or a slug like any other.
    assert.equal((await call(who, 'slug_available', { slug: 12 })).body.reason, 'SHAPE');
    assert.equal(await workspaces(), before_);
  });
});

describe('another organisation\'s address', () => {
  test('cannot be taken, in any spelling', async () => {
    const before_ = await workspaces();
    const digest = await snapshot(w.B.id);
    await refused(w.superA, 'create_workspace', { name: w.B.name, slug: w.B.slug }, 'SLUG_TAKEN');
    await refused(w.stranger, 'create_workspace', { name: w.B.name, slug: w.B.slug }, 'SLUG_TAKEN');
    for (const spelling of [w.B.slug.toUpperCase(), ` ${w.B.slug}`, `${w.B.slug} `, `${w.B.slug}\n`, `${w.B.slug}.`, `${w.B.slug}/`]) {
      assert.deepEqual(
        await refused(w.stranger, 'create_workspace', { name: 'Near Miss', slug: spelling }, 'SLUG_NOT_ALLOWED'),
        { reason: 'SHAPE' },
      );
    }
    assert.equal(await workspaces(), before_);
    assert.equal(await snapshot(w.B.id), digest);
  });

  test('is not an identifier: a slug where a workspace is asked for opens nothing, in every function that takes one', async () => {
    const scoped = functions().filter((rpc) => rpc.args.some((arg) => arg.name === 'ws'));
    assert.equal(scoped.length, 78);
    const digest = await snapshot(w.B.id);
    const faults = await faultCount();
    const nowhere = slug('nowhere');
    for (const who of [w.superA, w.stranger, w.superB]) {
      for (const rpc of scoped) {
        const real = await call(who, rpc.name, argsFor(rpc, { ws: w.B.slug, confirm_name: w.B.name }));
        const none = await call(who, rpc.name, argsFor(rpc, { ws: nowhere, confirm_name: w.B.name }));
        assert.ok(real.status >= 400 && real.status < 500, `${rpc.name}: HTTP ${real.status}`);
        assert.equal(real.status, none.status, `${rpc.name} tells a real address from none`);
        assert.equal(real.body?.code, none.body?.code, rpc.name);
        const text = JSON.stringify(real.body);
        assert.ok(!text.includes(w.B.id) && !text.includes(w.B.name), `${rpc.name} names workspace B`);
      }
    }
    assert.equal(await snapshot(w.B.id), digest);
    assert.equal(await faultCount(), faults);
  });

  test('cannot be changed by anyone of the organisation, through any body', async () => {
    const digest = (await one('select slug from app.workspaces where id = $1', [w.A.id])).slug;
    const settings = (extra: Record<string, unknown>) => JSON.stringify({
      companyName: w.A.name, logo: null, copyrightLine: '', privacyPolicy: { type: 'doc', content: [] },
      termsOfUse: { type: 'doc', content: [] }, ...extra,
    });
    await refused(w.superA, 'save_site_settings', { ws: w.A.id, body: settings({ slug: 'stolen' }), edit_counter: 0 }, 'VALIDATION_FAILED');
    await refused(w.superA, 'save_site_settings', { ws: w.A.id, body: settings({ workspaceSlug: w.B.slug }), edit_counter: 0 }, 'VALIDATION_FAILED');
    for (const name of ['set_slug', 'reserve_slug', 'slug_refusal', 'slug_shape', 'backfill_slugs', 'set_listed_only']) {
      await stopped(w.superA, name, { ws: w.A.id, slug: 'stolen' }, 404);
    }
    assert.equal((await one('select slug from app.workspaces where id = $1', [w.A.id])).slug, digest);
  });
});

describe('what a slug tells', () => {
  test('a signed-out visitor is told nothing: no function reads an organisation by its address', async () => {
    const anonymous = [null, { token: mint(w.superA, { role: 'anon' }) }];
    for (const who of anonymous) {
      for (const method of ['POST', 'GET']) {
        for (const [name, args] of [
          ['slug_available', { slug: w.B.slug }],
          ['create_workspace', { name: 'Anonymous', slug: slug() }],
          ['session', {}],
        ] as [string, Record<string, string>][]) {
          const answer = await call(who, name, args, {
            method, path: method === 'GET' ? `/rpc/${name}?${new URLSearchParams(args)}` : undefined,
          });
          assert.ok(answer.status >= 400 && answer.status < 500, `${method} ${name}: HTTP ${answer.status}`);
          assert.ok(answer.body?.code === undefined || /^(PGRST|42501|PT)/.test(answer.body.code), `${name} was entered`);
          assert.ok(!JSON.stringify(answer.body).includes(w.B.name));
        }
      }
    }
    // The one thing anyone may read says nothing of any organisation.
    const status = JSON.stringify((await call(null, 'platform_status', {}, { method: 'GET' })).body);
    for (const mark of [w.A.slug, w.B.slug, w.A.id, w.B.id, w.A.name, w.B.name]) {
      assert.ok(!status.includes(mark));
    }
    const names = (await sql(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'api' and has_function_privilege('anon', p.oid, 'execute')`,
    )).map((row) => row.proname);
    assert.deepEqual(names, ['platform_status']);
  });

  test('a signed-in stranger learns that an address is taken and nothing more: not whose, not its name, not whether it lives', async () => {
    const live = await ok(w.stranger, 'slug_available', { slug: w.B.slug });
    assert.deepEqual(live, { slug: w.B.slug, available: false, reason: 'TAKEN' });
    const text = JSON.stringify(live);
    assert.ok(!text.includes(w.B.id) && !text.includes(w.B.name) && !text.includes(w.superB.email));
    // The same words for one's own, for a stranger's, and for a member's.
    for (const who of [w.superB, w.superA, w.invited, w.hrSecond]) {
      assert.deepEqual(await ok(who, 'slug_available', { slug: w.B.slug }), live);
    }
    // A stranger's session and invitations carry no address but their own.
    const session = JSON.stringify(await ok(w.stranger, 'session'));
    assert.ok(!session.includes(w.A.slug) && !session.includes(w.B.slug));
    const inA = JSON.stringify(await ok(w.staffA, 'session'));
    assert.ok(inA.includes(w.A.slug) && !inA.includes(w.B.slug));
  });

  test('an unverified or blocked account is told what any account is, and can register nothing', async () => {
    const unverified = await account({ verified: false });
    assert.equal((await ok(unverified, 'slug_available', { slug: w.B.slug })).reason, 'TAKEN');
    await refused(unverified, 'create_workspace', { name: 'Unverified', slug: slug() }, 'EMAIL_NOT_VERIFIED');
    const blocked = await account();
    await sql(`select app.block_subject($1, 'test')`, [blocked.sub]);
    await refused(blocked, 'slug_available', { slug: w.B.slug }, 'ACCOUNT_BLOCKED');
    await refused(blocked, 'create_workspace', { name: 'Blocked', slug: slug() }, 'ACCOUNT_BLOCKED');
    const signedOut = await account({ noSession: true });
    await refused(signedOut, 'slug_available', { slug: w.B.slug }, 'UNAUTHENTICATED');
  });
});

describe('asking under the real rates', () => {
  test('slug_available is a call like any other: 120 a minute for an account, and the 121st is stopped', async () => {
    await withRealRates(async () => {
      await freshMinute(25);
      const who = await account({ label: 'enumerator' });
      const other = await account();
      for (let n = 1; n <= 120; n += 1) {
        const answer = await call(who, 'slug_available', { slug: `guess-${n}-${newId().slice(0, 6)}` });
        assert.equal(answer.status, 200, `call ${n}`);
      }
      const over = await stopped(who, 'slug_available', { slug: w.B.slug }, 429);
      assert.deepEqual(JSON.parse(over.body.details), { limit: 'callsPerMinute' });
      assert.ok(!JSON.stringify(over.body).includes('TAKEN'), 'nothing is learnt past the limit');
      // It is a read: it does not spend the 20 changes a minute, and another account is untouched.
      const counts = await one(
        'select sum(calls) as calls, sum(writes) as writes from app.rate_minutes where user_id = $1', [who.userId],
      );
      assert.equal(Number(counts.writes), 0);
      await ok(other, 'slug_available', { slug: w.B.slug });
    });
  });

  test('registering is counted as an attempt whether or not the address was free: 10 a day', async () => {
    await withRealRates(async () => {
      await freshMinute(15);
      const who = await account({ label: 'squatter' });
      const before_ = await workspaces();
      for (let n = 1; n <= 10; n += 1) {
        await refused(who, 'create_workspace', { name: 'Squat', slug: w.B.slug }, 'SLUG_TAKEN');
      }
      const over = await stopped(who, 'create_workspace', { name: 'Squat', slug: slug() }, 429);
      assert.deepEqual(JSON.parse(over.body.details), { limit: 'creationsPerDay' });
      assert.equal(await workspaces(), before_);
    });
  });
});
