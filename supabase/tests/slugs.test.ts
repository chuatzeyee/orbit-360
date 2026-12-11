// The address of an organisation: the shape of a slug, the reserved words, a
// slug that is taken, one held for a deleted workspace, and the operator's
// two functions.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { failure, one, pool, sql } from './helpers/db.ts';
import { ok, refused } from './helpers/expect.ts';
import { account } from './helpers/personas.ts';
import { newId } from './helpers/tokens.ts';
import { slug, suite, workspace } from './helpers/world.ts';
import { tenantRules } from './helpers/contract.ts';

suite();

/** The web client's copy of the list: the two must not drift apart. */
const { RESERVED_SLUGS: RESERVED, isReservedSlug, slugSkeleton } = await tenantRules();

const available = (who: any, value: unknown) => ok(who, 'slug_available', { slug: value });
const workspaces = async () => (await one('select count(*) as n from app.workspaces')).n;

describe('the shape of a slug', () => {
  const BAD: [string, unknown][] = [
    ['upper case', 'Acme'], ['2 characters', 'ab'], ['33 characters', 'a'.repeat(33)],
    ['a leading hyphen', '-acme'], ['a trailing hyphen', 'acme-'], ['two hyphens together', 'ac--me'],
    ['a dot', 'ac.me'], ['a letter that is not ASCII', 'café'], ['another', 'acmé-co'],
    ['a space inside', 'ac me'], ['a space before', ' acme'], ['a space after', 'acme '],
    ['an underscore', 'ac_me'], ['a line break at the end', 'acme\n'], ['nothing', ''], ['null', null],
    ['a slash', 'ac/me'], ['one character', 'a'],
  ];
  const GOOD = ['abc', 'a-b', '123', 'a1-b2-c3', 'x'.repeat(32), '0a0', 'north-wind-trading'];

  test('slug_available says SHAPE for each text that is not a slug, and nothing else about it', async () => {
    const who = await account();
    for (const [label, value] of BAD) {
      const answer = await available(who, value);
      assert.deepEqual(
        answer,
        { slug: value === null ? null : String(value).slice(0, 64), available: false, reason: 'SHAPE' },
        label,
      );
    }
  });

  test('and free for each that is', async () => {
    const who = await account();
    for (const value of GOOD) {
      // Made unique where a run before this one may have taken the word.
      const word = value.length < 20 ? `${value}-${newId().slice(0, 8)}` : `${newId().slice(0, 8)}${value.slice(8)}`;
      assert.deepEqual(await available(who, word), { slug: word, available: true, reason: null }, word);
    }
    for (const value of GOOD) {
      assert.equal((await one('select app.slug_shape($1) as fits', [value])).fits, true, value);
    }
  });

  test('create_workspace refuses each bad shape with SLUG_NOT_ALLOWED and creates nothing', async () => {
    const who = await account();
    const before_ = await workspaces();
    for (const [label, value] of BAD) {
      const details = await refused(who, 'create_workspace', { name: 'Shaped', slug: value }, 'SLUG_NOT_ALLOWED');
      assert.deepEqual(details, { reason: 'SHAPE' }, label);
    }
    assert.equal(await workspaces(), before_);
    assert.deepEqual((await ok(who, 'session')).memberships, []);
  });

  test('the name is judged before the address', async () => {
    const who = await account();
    const details = await refused(who, 'create_workspace', { name: '', slug: 'Not A Slug' }, 'VALIDATION_FAILED');
    assert.equal(details.fields[0].path, 'name');
  });

  test('the table refuses a misshapen slug whatever function wrote it', async () => {
    for (const [, value] of BAD.filter(([, each]) => each !== null)) {
      const error = await failure(
        `insert into app.workspaces (name, slug, created_by_sub) values ('Past the function', $1, 'x')`, [value],
      );
      assert.equal(error?.code, '23514', String(value));
    }
  });
});

describe('reserved words', () => {
  test('the list is the one the web client carries', async () => {
    const rows = await sql('select slug from app.reserved_slugs order by slug');
    // A test further down reserves words of its own, all beginning "kept-".
    assert.deepEqual(
      rows.map((row) => row.slug).filter((word) => !word.startsWith('kept-')),
      [...RESERVED].sort(),
    );
  });

  test('none can be registered, and slug_available says why', async () => {
    const who = await account();
    const before_ = await workspaces();
    for (const word of RESERVED) {
      const fits = /^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$/.test(word);
      const reason = fits ? 'RESERVED' : 'SHAPE';
      assert.deepEqual(await available(who, word), { slug: word, available: false, reason }, word);
      const details = await refused(who, 'create_workspace', { name: 'Reserved', slug: word }, 'SLUG_NOT_ALLOWED');
      assert.deepEqual(details, { reason }, word);
    }
    assert.equal(await workspaces(), before_);
  });
});

describe('look-alikes', () => {
  const DOUBLES = [
    '0rbit', 'orb1t', 'orbit-360', 'orbit360', 'orbit-admin', 'orbit-support', 'orbit-security', 'my-orbit', 'orblt',
    'administrator', 'signin', 'signup', 'sign-up', 'log-in', 'logout', 'callback', 'oauth', 'sso', 'accounts',
    'billing', 'secure', 'verify', 'password', 'webmail', 'wpad', 'autodiscover', 'autoconfig', 'mta-sts',
    'www1', 'www22', 'api1', 'adm1n', 'adrnin', 'he1p', 'google', 'g00gle', 'supabase', 'sup-port',
  ];
  const OWN = ['test-2026', 'north-wind', 'acme-hr-9', 'morning-star'];

  test('of a reserved word and of Orbit\'s own name are RESERVED, to the database and to the web client alike', async () => {
    const who = await account();
    for (const word of DOUBLES) {
      assert.deepEqual(await available(who, word), { slug: word, available: false, reason: 'RESERVED' }, word);
      assert.equal(isReservedSlug(word), true, `the contract on ${word}`);
    }
    assert.deepEqual(
      await refused(who, 'create_workspace', { name: 'Double', slug: 'orbit-support' }, 'SLUG_NOT_ALLOWED'),
      { reason: 'RESERVED' },
    );
    for (const word of OWN) {
      const fresh = `${word}-${newId().slice(0, 6)}`;
      assert.equal((await one('select app.slug_reserved($1) as kept', [fresh])).kept, false, fresh);
      assert.equal(isReservedSlug(fresh), false, `the contract on ${fresh}`);
    }
  });

  test('the skeleton is the same function on both sides', async () => {
    for (const word of [...RESERVED, ...DOUBLES, 'a-b-c', 'rn-vv-01i', 'corn-flower', 'il1-0o']) {
      assert.equal((await one('select app.slug_skeleton($1) as s', [word])).s, slugSkeleton(word), word);
      assert.equal((await one('select app.slug_reserved($1) as kept', [word])).kept, isReservedSlug(word), word);
    }
  });

  test('of an organisation\'s address are TAKEN: with a hyphen moved, a 0 for an o, an rn for an m', async () => {
    const tail = newId().slice(0, 8).replace(/[01]/g, 'a');
    const who = await account();
    const made = await ok(who, 'create_workspace', { name: 'Holme Mill', slug: `holme-mill-${tail}` });
    const other = await account();
    for (const double of [`holmemill-${tail}`, `holme-mill${tail}`, `h0lme-mill-${tail}`, `holme-rnill-${tail}`, `holme-m1ll-${tail}`]) {
      assert.deepEqual(await available(other, double), { slug: double, available: false, reason: 'TAKEN' }, double);
      await refused(other, 'create_workspace', { name: 'Holme Mill', slug: double }, 'SLUG_TAKEN');
    }
    // And of one that is gone.
    await ok(who, 'delete_workspace', { ws: made.id, confirm_name: 'Holme Mill' });
    assert.equal((await available(other, `holmemill-${tail}`)).reason, 'TAKEN');
  });
});

describe('a slug that is taken', () => {
  test('is refused to the next organisation with SLUG_TAKEN, and nothing is created', async () => {
    const A = await workspace('first-come');
    const other = await account();
    assert.deepEqual(await available(other, A.slug), { slug: A.slug, available: false, reason: 'TAKEN' });
    const before_ = await workspaces();
    const details = await refused(other, 'create_workspace', { name: 'Second Come', slug: A.slug }, 'SLUG_TAKEN');
    assert.equal(details, null);
    // Its own super administrator cannot take it twice either.
    await refused(A.owner, 'create_workspace', { name: 'Twice', slug: A.slug }, 'SLUG_TAKEN');
    assert.equal(await workspaces(), before_);
    assert.deepEqual((await ok(other, 'session')).memberships, []);
  });

  test('a suspended workspace keeps its address', async () => {
    const A = await workspace('paused');
    await sql(`select app.suspend_workspace($1, 'test')`, [A.id]);
    const other = await account();
    assert.equal((await available(other, A.slug)).reason, 'TAKEN');
    await refused(other, 'create_workspace', { name: 'Taker', slug: A.slug }, 'SLUG_TAKEN');
    await sql(`select app.resume_workspace($1)`, [A.id]);
  });
});

describe('the slug of a deleted workspace', () => {
  test('is held until the operator frees it, however long ago the workspace went', async () => {
    const A = await workspace('short-lived');
    const other = await account();
    await ok(A.owner, 'delete_workspace', { ws: A.id, confirm_name: A.name });
    const held = await one(`select until = 'infinity' as for_good from app.retired_slugs where slug = $1`, [A.slug]);
    assert.equal(held.for_good, true);

    // To a stranger it is taken, word for word as a living one is.
    const B = await workspace('long-lived');
    const gone = await available(other, A.slug);
    const living = await available(other, B.slug);
    assert.deepEqual({ ...gone, slug: '' }, { ...living, slug: '' });
    await refused(other, 'create_workspace', { name: 'Too Soon', slug: A.slug }, 'SLUG_TAKEN');
    // Nor to the one who deleted it.
    await refused(A.owner, 'create_workspace', { name: 'Back Again', slug: A.slug }, 'SLUG_TAKEN');

    // Another deletion, years on, frees nothing.
    const C = await workspace('goes-later');
    await ok(C.owner, 'delete_workspace', { ws: C.id, confirm_name: C.name });
    assert.equal((await available(other, A.slug)).reason, 'TAKEN');

    assert.equal((await one('select app.release_slug($1) as freed', [A.slug])).freed, true);
    assert.equal((await one('select app.release_slug($1) as freed', [A.slug])).freed, false);
    const row = await one(`select * from app.audit_logs where workspace_id is null and action = 'PLATFORM_SLUG_RELEASED' order by at desc limit 1`);
    assert.ok(!JSON.stringify(row).includes(A.slug), 'the record keeps no address');
    assert.deepEqual(await available(other, A.slug), { slug: A.slug, available: true, reason: null });
    const made = await ok(other, 'create_workspace', { name: 'In Time', slug: A.slug });
    assert.equal(made.slug, A.slug);
  });

  test('nothing but the slug is kept', async () => {
    const A = await workspace('leaves-a-slug');
    await ok(A.owner, 'delete_workspace', { ws: A.id, confirm_name: A.name });
    const row = await one('select to_jsonb(r) as row from app.retired_slugs r where slug = $1', [A.slug]);
    assert.deepEqual(Object.keys(row.row).sort(), ['slug', 'until']);
    const audit = await one(
      `select * from app.audit_logs where workspace_id is null and action = 'WORKSPACE_DELETED' and entity_id = $1`, [A.id],
    );
    assert.ok(!JSON.stringify(audit).includes(A.slug), 'the platform\'s record keeps no address of a workspace that is gone');
  });

  test('a workspace that goes with its only person\'s account leaves its slug held too', async () => {
    const A = await workspace('goes-with-account');
    await ok(A.owner, 'delete_my_account');
    assert.equal((await one('select count(*) as n from app.workspaces where id = $1', [A.id])).n, 0);
    assert.equal((await available(await account(), A.slug)).reason, 'TAKEN');
  });
});

describe('a workspace made before slugs existed', () => {
  test('is given "org-" and the first eight characters of its identifier, more where that is taken', async () => {
    // The column as it was while the migration ran: without its NOT NULL and
    // its check. All of it inside one transaction that is rolled back.
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query('alter table app.workspaces alter column slug drop not null, drop constraint workspaces_slug_shape');
      const first = newId();
      const second = `${first.slice(0, 8)}-${newId().slice(9)}`;
      await client.query(
        `insert into app.workspaces (id, name, slug, created_by_sub, created_at)
         values ($1, 'Before Slugs', null, 'x', now() - interval '2 days'),
                ($2, 'Before Slugs Too', null, 'x', now() - interval '1 day')`,
        [first, second],
      );
      const { rows: [done] } = await client.query('select app.backfill_slugs() as n');
      assert.equal(done.n, 2);
      const { rows } = await client.query(
        'select id, slug, app.slug_shape(slug) as fits from app.workspaces where id = any($1) order by created_at',
        [[first, second]],
      );
      const hex = (id: string) => id.replaceAll('-', '');
      assert.deepEqual(rows, [
        { id: first, slug: `org-${hex(first).slice(0, 8)}`, fits: true },
        { id: second, slug: `org-${hex(second).slice(0, 12)}`, fits: true },
      ]);
      // A second run finds nothing to do, and the column takes its rule back.
      assert.equal((await client.query('select app.backfill_slugs() as n')).rows[0].n, 0);
      await client.query(
        'alter table app.workspaces alter column slug set not null, add constraint workspaces_slug_shape check (app.slug_shape(slug))',
      );
    } finally {
      await client.query('rollback');
      client.release();
    }
    assert.equal((await one(`select count(*) as n from app.workspaces where name like 'Before Slugs%'`)).n, 0);
  });
});

describe('the operator', () => {
  const platformRow = (action: string) =>
    one(`select * from app.audit_logs where workspace_id is null and action = $1 order by at desc limit 1`, [action]);

  test('reserve_slug keeps a word from being taken from now on; whoever has it keeps it', async () => {
    const who = await account();
    const word = `kept-${newId().slice(0, 8)}`;
    const held = await ok(who, 'create_workspace', { name: 'Had It First', slug: `kept-${newId().slice(0, 8)}` });
    await sql('select app.reserve_slug($1, $2)', [`  ${word.toUpperCase()} `, 'a test']);
    await sql('select app.reserve_slug($1)', [held.slug]);
    assert.deepEqual((await platformRow('PLATFORM_SLUG_RESERVED')).facts, { slug: held.slug });
    assert.deepEqual(await available(who, word), { slug: word, available: false, reason: 'RESERVED' });
    assert.deepEqual(
      await refused(await account(), 'create_workspace', { name: 'Late', slug: word }, 'SLUG_NOT_ALLOWED'),
      { reason: 'RESERVED' },
    );
    assert.equal((await ok(who, 'session')).memberships[0].slug, held.slug);
    await ok(who, 'me', { ws: held.id });
    for (const bad of [null, '', 'x'.repeat(33)]) {
      assert.match((await failure('select app.reserve_slug($1)', [bad]))!.message, /1 to 32/);
    }
  });

  test('set_slug gives a workspace another address and holds the old one', async () => {
    const A = await workspace('moves');
    const B = await workspace('stays');
    const next = slug('moved');
    await sql('select app.set_slug($1, $2)', [A.id, next]);
    assert.equal((await ok(A.owner, 'session')).memberships[0].slug, next);
    const row = await platformRow('WORKSPACE_SLUG_SET');
    assert.equal(row.entity_id, A.id);
    assert.ok(!JSON.stringify(row).includes(next) && !JSON.stringify(row).includes(A.slug));
    const stranger = await account();
    assert.equal((await available(stranger, A.slug)).reason, 'TAKEN');
    assert.equal((await available(stranger, next)).reason, 'TAKEN');

    assert.match((await failure('select app.set_slug($1, $2)', [A.id, B.slug]))!.message, /Another workspace/);
    assert.match((await failure('select app.set_slug($1, $2)', [A.id, 'Not A Slug']))!.message, /not a slug/);
    assert.match((await failure('select app.set_slug($1, $2)', [newId(), slug()]))!.message, /No such workspace/);
    // The same slug again changes nothing and holds nothing.
    await sql('select app.set_slug($1, $2)', [A.id, next]);
    assert.equal((await one('select count(*) as n from app.retired_slugs where slug = $1', [next])).n, 0);
    // The operator may give back the address that is held.
    await sql('select app.set_slug($1, $2)', [A.id, A.slug]);
    assert.equal((await one('select slug from app.workspaces where id = $1', [A.id])).slug, A.slug);
    assert.equal((await one('select count(*) as n from app.retired_slugs where slug = $1', [A.slug])).n, 0);
    assert.equal((await one('select count(*) as n from app.retired_slugs where slug = $1', [next])).n, 1);
  });
});
