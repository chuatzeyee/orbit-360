// Attack: the pasted list. Reach another organisation through it, climb
// through it, flood through it, or leave half of it behind.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, sql } from '../helpers/db.ts';
import { assertCounted, faultCount, ok, refused, stopped } from '../helpers/expect.ts';
import { address } from '../helpers/personas.ts';
import { call } from '../helpers/rest.ts';
import { invite, openCall, snapshot, suite, untilBlocked, world, type World } from '../helpers/world.ts';

suite();

let w: World;
before(async () => {
  w = await world();
});

const body = (people: unknown) => JSON.stringify({ people });
const person = (extra: Record<string, unknown> = {}) => ({
  displayName: 'Listed Example', email: address('listed'), role: 'STAFF', ...extra,
});

describe('across organisations', () => {
  test('a manager of another organisation is nobody: the same words as for an address nobody has', async () => {
    const digestA = await snapshot(w.A.id);
    const digestB = await snapshot(w.B.id);
    const theirs = await refused(
      w.superA, 'add_people', { ws: w.A.id, body: body([person({ managerEmail: w.superB.email })]) }, 'VALIDATION_FAILED',
    );
    const nobody = await refused(
      w.superA, 'add_people', { ws: w.A.id, body: body([person({ managerEmail: address('nobody') })]) }, 'VALIDATION_FAILED',
    );
    assert.deepEqual(theirs, nobody);
    assert.equal(await snapshot(w.A.id), digestA);
    assert.equal(await snapshot(w.B.id), digestB);
  });

  test('an address that is a person of another organisation is free here, and says nothing of there', async () => {
    const digestB = await snapshot(w.B.id);
    const { added } = await ok(w.superA, 'add_people', { ws: w.A.id, body: body([person({ email: w.superB.email })]) });
    assert.equal(added[0].isPending, true);
    assert.equal(added[0].acceptedAt, null);
    const text = JSON.stringify(added);
    assert.ok(!text.includes(w.B.id) && !text.includes(w.B.name) && !text.includes(w.superB.personId!));
    assert.equal(await snapshot(w.B.id), digestB);
    // The person is added to A as an invitation; B's super administrator is not a member until they accept.
    await refused(w.superB, 'me', { ws: w.A.id }, 'NOT_FOUND');
  });

  test('the list goes into the workspace named and no other, whatever its rows say', async () => {
    const digestB = await snapshot(w.B.id);
    for (const extra of [{ workspaceId: w.B.id }, { ws: w.B.id }, { workspace_id: w.B.id }, { id: w.superB.personId }, { userId: w.superA.userId }, { isActive: false }, { acceptedAt: '2026-01-01T00:00:00.000Z' }, { googleSub: w.superA.sub }]) {
      const details = await refused(w.superA, 'add_people', { ws: w.A.id, body: body([person(extra)]) }, 'VALIDATION_FAILED');
      assert.deepEqual(details.rows.map((row: any) => [row.row, row.path]), [[0, Object.keys(extra)[0]]]);
    }
    assert.equal(await snapshot(w.B.id), digestB);
  });
});

describe('climbing', () => {
  test('nobody below a super administrator makes one, and an invited account that has not accepted adds nobody', async () => {
    const digest = await snapshot(w.A.id);
    const climb = { ws: w.A.id, body: body([person({ role: 'SUPER_ADMIN', email: w.hrSecond.email })]) };
    const details = await refused(w.hrA, 'add_people', climb, 'VALIDATION_FAILED');
    assert.deepEqual(details.rows.map((row: any) => row.code), ['ACCOUNT_NOT_MANAGEABLE']);
    await refused(w.managerA, 'add_people', climb, 'FORBIDDEN');
    await refused(w.staffA, 'add_people', climb, 'FORBIDDEN');
    await refused(w.invited, 'add_people', climb, 'NOT_FOUND');
    await refused(w.stranger, 'add_people', climb, 'NOT_FOUND');
    await refused(w.hrSecond, 'add_people', climb, 'NOT_FOUND');
    assert.equal(await snapshot(w.A.id), digest);
    assert.deepEqual((await ok(w.hrSecond, 'session')).invitations, []);
  });

  test('a row cannot name itself linked, active under another account, or added by someone else', async () => {
    const { added } = await ok(w.hrA, 'add_people', { ws: w.A.id, body: body([person({ email: w.stranger.email })]) });
    const row = await one('select user_id, google_sub, accepted_at, added_by, role from app.people where id = $1', [added[0].id]);
    assert.deepEqual(row, { user_id: null, google_sub: null, accepted_at: null, added_by: w.hrA.personId, role: 'STAFF' });
    // Being listed is an invitation, not a membership.
    await refused(w.stranger, 'me', { ws: w.A.id }, 'NOT_FOUND');
    assert.equal((await ok(w.stranger, 'session')).invitations.length, 1);
    await ok(w.stranger, 'decline_invitation', { invitation_id: added[0].id });
  });
});

describe('hostile lists', () => {
  test('are ordinary refusals: never a fault, never half a list', async () => {
    const faults = await faultCount();
    const digest = await snapshot(w.A.id);
    const hostile: string[] = [
      body([person({ displayName: `Robert'); drop table app.people; --`, role: `STAFF' or '1'='1` })]),
      body([person({ email: `a@b.c'; delete from app.people; --` }), person({ role: 'NOBODY' })]),
      body([person({ email: { $ne: null } })]),
      body([person({ displayName: ['a', 'b'] })]),
      body([person(), null]),
      body([person(), [person()]]),
      body([person(), 7]),
      body([person({ managerEmail: 12 })]),
      body([person({ displayName: 'x'.repeat(101) })]),
      body([person({ email: `${'x'.repeat(250)}@orbit.test` })]),
      body([person({ displayName: 'Zero\u0000Byte' })]),
      body([person({ username: '../../etc' })]),
      `{"people": [${'['.repeat(2000)}${']'.repeat(2000)}]}`,
      `{"people": [{"displayName": "A", "email": "a@orbit.test", "role": "STAFF"}`,
      body(Array.from({ length: 50 }, () => person({ email: 'same@orbit.test' }))),
      body(Array.from({ length: 51 }, () => person())),
      JSON.stringify({ people: [person()], people2: [person()] }),
      `{"people": [], "people": [{"displayName": "Second Key", "email": "second.key@orbit.test", "role": "NOBODY"}]}`,
    ];
    for (const text of hostile) {
      const answer = await call(w.superA, 'add_people', { ws: w.A.id, body: text });
      assert.ok(answer.status >= 400 && answer.status < 500, `HTTP ${answer.status} ${JSON.stringify(answer.body).slice(0, 200)} for ${text.slice(0, 60)}`);
      assert.equal(typeof answer.body.code, 'string');
      assert.ok(!JSON.stringify(answer.body).includes('drop table'), 'the value received is not repeated');
    }
    assert.equal(await faultCount(), faults);
    assert.equal(await snapshot(w.A.id), digest);
  });

  test('text that looks like SQL or markup is kept as the text it is', async () => {
    const name = `D'Example <b>&amp;</b> "Sons"; drop table app.people; --`;
    const { added } = await ok(w.superA, 'add_people', { ws: w.A.id, body: body([person({ displayName: name, jobTitle: `'; --` })]) });
    assert.equal(added[0].displayName, name);
    assert.equal(added[0].jobTitle, `'; --`);
    assert.equal((await one('select display_name from app.people where id = $1', [added[0].id])).display_name, name);
    await assertCounted(w.A.id);
  });

  test('a body over the bound is stopped by the gate before it is read', async () => {
    const digest = await snapshot(w.A.id);
    const rpc = (await sql(`select max_body_bytes, kind from app.function_kinds where name = 'add_people'`))[0];
    assert.deepEqual(rpc, { max_body_bytes: 120000, kind: 'write' });
    await stopped(w.superA, 'add_people', { ws: w.A.id, body: 'x'.repeat(120001) }, 413);
    // Under the gate's bound and over the function's own.
    const details = await refused(w.superA, 'add_people', { ws: w.A.id, body: `{"people": "${'x'.repeat(101000)}"}` }, 'PAYLOAD_TOO_LARGE');
    assert.deepEqual(details, { maxBytes: 100000 });
    assert.equal(await snapshot(w.A.id), digest);
  });
});

describe('two lists at once', () => {
  test('the same address in two overlapping lists is added once: the second waits, then is refused whole', async () => {
    const shared = address('shared');
    const first = await openCall(w.superA, 'add_people', [w.A.id, body([person({ email: shared }), person()])]);
    assert.equal((await first.answer).added.length, 2);
    const second = await openCall(w.hrA, 'add_people', [w.A.id, body([person(), person({ email: shared })])]);
    await untilBlocked('add_people');
    await first.commit();
    const lost = await second.answer;
    await second.commit();
    assert.equal(lost.code, 'VALIDATION_FAILED');
    assert.deepEqual(lost.details.rows.map((row: any) => [row.row, row.code]), [[1, 'PERSON_EMAIL_TAKEN']]);
    assert.equal((await one('select count(*) as n from app.people where workspace_id = $1 and email = $2', [w.A.id, shared])).n, 1);
    await assertCounted(w.A.id);
  });

  test('two lists that together pass the ceiling: the second is refused whole', async () => {
    const held = (await one('select count(*) as n from app.people where workspace_id = $1', [w.A.id])).n;
    await sql(`update app.plans set max_people = $1 where code = 'free'`, [held + 3]);
    try {
      const first = await openCall(w.superA, 'add_people', [w.A.id, body([person(), person()])]);
      await first.answer;
      const second = await openCall(w.hrA, 'add_people', [w.A.id, body([person(), person()])]);
      await untilBlocked('add_people');
      await first.commit();
      const lost = await second.answer;
      await second.commit();
      assert.equal(lost.code, 'QUOTA_EXCEEDED');
      assert.deepEqual(lost.details, { limit: 'people', held: held + 2, most: held + 3, needed: 2 });
      assert.equal((await one('select count(*) as n from app.people where workspace_id = $1', [w.A.id])).n, held + 2);
    } finally {
      await sql(`update app.plans set max_people = 50 where code = 'free'`);
    }
    await invite(w.A);
    await assertCounted(w.A.id);
  });
});
