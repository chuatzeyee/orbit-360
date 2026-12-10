// The audit trail: written with the change, numbered per workspace, never changed.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { failure, one, sql } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused, trail } from './helpers/expect.ts';
import { invite, member, personBody, suite, workspace } from './helpers/world.ts';

suite();

describe('a row of the trail', () => {
  test('is written with the change it records, by the account and the person who made it', async () => {
    const A = await workspace('trail');
    const hr = await member(A, 'HR_ADMIN');
    const person = await invite(A, 'STAFF', { displayName: 'Added By HR' }, hr);
    const row = await lastAudit(A.id);
    assert.equal(row.action, 'USER_CREATED');
    assert.equal(row.entity_type, 'USER');
    assert.equal(row.entity_id, person.id);
    assert.equal(row.entity_label, 'Added By HR');
    assert.equal(row.actor_person_id, hr.personId);
    assert.equal(row.actor_user_id, hr.userId);
  });

  test('is numbered 1, 2, 3 within its workspace, whatever happens in another', async () => {
    const A = await workspace('numbers-a');
    const B = await workspace('numbers-b');
    for (let n = 0; n < 3; n += 1) {
      await invite(A);
      await invite(B);
    }
    await invite(A);
    assert.deepEqual((await trail(A.id)).map((row) => row.seq), [1, 2, 3, 4, 5]);
    assert.deepEqual((await trail(B.id)).map((row) => row.seq), [1, 2, 3, 4]);
    assert.equal((await trail(A.id))[0].action, 'WORKSPACE_CREATED');
    await assertCounted(A.id);
    await assertCounted(B.id);
  });

  test('has a random identifier, so nothing in it counts the platform', async () => {
    const A = await workspace('ids');
    const ids = await sql('select id::text from app.audit_logs where workspace_id = $1', [A.id]);
    assert.match(ids[0].id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  test('a refused call leaves none, and no gap in the numbers', async () => {
    const A = await workspace('refused');
    const rows = (await trail(A.id)).length;
    await refused(A.owner, 'create_person', { ws: A.id, body: JSON.stringify(personBody('NOBODY')) }, 'VALIDATION_FAILED');
    await refused(A.owner, 'delete_workspace', { ws: A.id, confirm_name: 'not the name' }, 'VALIDATION_FAILED');
    assert.equal((await trail(A.id)).length, rows);
    await invite(A);
    assert.equal((await lastAudit(A.id)).seq, rows + 1);
  });

  test('is never changed and never deleted, not even by the owner of the database', async () => {
    const A = await workspace('frozen');
    const changed = await failure(`update app.audit_logs set action = 'ROLE_CHANGED' where workspace_id = $1`, [A.id]);
    assert.equal(changed?.code, 'ORBAU');
    const deleted = await failure('delete from app.audit_logs where workspace_id = $1', [A.id]);
    assert.equal(deleted?.code, 'ORBAU');
    const emptied = await failure('truncate app.audit_logs');
    assert.equal(emptied?.code, 'ORBAU');
    const platform = await failure('delete from app.audit_logs where workspace_id is null');
    assert.equal(platform?.code, 'ORBAU');
    assert.equal((await trail(A.id)).length, 1);
  });

  test('goes with its workspace, and only then', async () => {
    const A = await workspace('going');
    const B = await workspace('staying');
    await invite(A);
    await ok(A.owner, 'delete_workspace', { ws: A.id, confirm_name: A.name });
    assert.equal((await trail(A.id)).length, 0);
    assert.equal((await trail(B.id)).length, 1);
    const kept = await one(
      `select count(*) as n from app.audit_logs
       where workspace_id is null and action = 'WORKSPACE_DELETED' and entity_id = $1`,
      [A.id],
    );
    assert.equal(kept.n, 1, 'the platform keeps its own record of the deletion');
  });

  test('takes only an action and an entity the contract knows', async () => {
    const A = await workspace('closed');
    const insert = (action: string, entity: string | null) =>
      failure(
        `insert into app.audit_logs (workspace_id, seq, action, entity_type) values ($1, 99, $2, $3)`,
        [A.id, action, entity],
      );
    assert.equal((await insert('SOMETHING_ELSE', 'USER'))?.code, '23514');
    assert.equal((await insert('USER_CREATED', 'ANSWER'))?.code, '23514');
    assert.equal((await insert('PLATFORM_NOTICE_SET', 'PLATFORM'))?.code, '23514', 'a platform event is no row of a workspace');
    const unnumbered = await failure(
      `insert into app.audit_logs (workspace_id, seq, action) values ($1, null, 'USER_CREATED')`, [A.id],
    );
    assert.equal(unnumbered?.code, '23514');
    const twice = await failure(
      `insert into app.audit_logs (workspace_id, seq, action) values ($1, 1, 'USER_CREATED')`, [A.id],
    );
    assert.equal(twice?.code, '23505');
  });
});

describe('the facts of a row', () => {
  test('are kept whole while they fit, without nulls', async () => {
    const row = await one(
      `select app.fit_facts('{"a": 1, "b": null, "c": "text"}'::jsonb) as facts, app.fit_facts(null) as none`,
    );
    assert.deepEqual(row.facts, { a: 1, c: 'text' });
    assert.deepEqual(row.none, {});
  });

  test('are cut to fit 1,000 bytes, and say so', async () => {
    const long = Object.fromEntries(
      Array.from({ length: 30 }, (_, at) => [`fact${at}`, 'x'.repeat(200)]),
    );
    const row = await one(
      `select app.fit_facts($1::jsonb) as facts, octet_length(app.fit_facts($1::jsonb)::text) as bytes`,
      [JSON.stringify(long)],
    );
    assert.ok(row.bytes <= 1000, `${row.bytes} bytes`);
    assert.equal(row.facts.truncated, true);
    assert.equal(row.facts.fact0, `${'x'.repeat(60)}...`);
    assert.ok(Object.keys(row.facts).length > 5);
  });

  test('a change with long values is still recorded, within the bound and charged for what was kept', async () => {
    const A = await workspace('long-facts');
    const person = await invite(A, 'STAFF', {
      displayName: 'a'.repeat(100), jobTitle: 'b'.repeat(100), username: 'c'.repeat(64),
    });
    await ok(A.owner, 'update_person', {
      ws: A.id, person_id: person.id,
      body: JSON.stringify({
        expectedUpdatedAt: person.updatedAt, displayName: 'd'.repeat(100), jobTitle: 'e'.repeat(100),
        email: `${'g'.repeat(150)}@orbit.test`,
      }),
    });
    const row = await one(
      `select octet_length(facts::text) as bytes from app.audit_logs where workspace_id = $1 order by seq desc limit 1`,
      [A.id],
    );
    assert.ok(row.bytes <= 1000);
    await assertCounted(A.id);
  });
});

describe('the platform\'s own rows', () => {
  test('belong to no workspace, carry no number, and keep a digest instead of a Google subject', async () => {
    const A = await workspace('platform-rows');
    const row = await one(
      `select workspace_id, seq, facts, actor_user_id from app.audit_logs
       where workspace_id is null and action = 'WORKSPACE_CREATED' and entity_id = $1`,
      [A.id],
    );
    assert.equal(row.workspace_id, null);
    assert.equal(row.seq, null);
    assert.equal(row.actor_user_id, A.owner.userId);
    const text = JSON.stringify(row.facts);
    assert.ok(!text.includes(A.owner.sub), 'the subject is not kept in the clear');
    assert.ok(!text.includes(A.owner.email));
    assert.match(row.facts.subHash, /^[0-9a-f]{64}$/);
  });
});
