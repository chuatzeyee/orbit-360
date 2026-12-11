// add_people: a super administrator adds their staff and managers as one
// pasted list. All of the list or none of it.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, resetRates, sql, withPlan, withSettings } from './helpers/db.ts';
import { assertCounted, ok, refused, trail } from './helpers/expect.ts';
import { account, address } from './helpers/personas.ts';
import { call } from './helpers/rest.ts';
import { invite, member, suite, workspace, type Workspace } from './helpers/world.ts';

suite();

type Line = Record<string, unknown>;
const list = (ws: Workspace, people: unknown) => ({ ws: ws.id, body: JSON.stringify({ people }) });
const line = (label: string, extra: Line = {}): Line => ({
  displayName: `${label[0].toUpperCase()}${label.slice(1)} Example`,
  email: address(label),
  role: 'STAFF',
  ...extra,
});
const peopleIn = async (ws: string) => (await one('select count(*) as n from app.people where workspace_id = $1', [ws])).n;
const addedToday = async (userId: string) =>
  (await one('select coalesce(sum(people_added), 0) as n from app.rate_days where user_id = $1', [userId])).n;
/** The problems of a refused list, by row. */
const problems = async (who: any, ws: Workspace, people: unknown) => {
  const details = await refused(who, 'add_people', list(ws, people), 'VALIDATION_FAILED');
  assert.ok(Array.isArray(details.rows), JSON.stringify(details));
  return details.rows as { row: number; path: string; code: string; message: string }[];
};

describe('a list of staff and managers', () => {
  test('is added whole, in order, each person pending, with managers from the list and from the workspace', async () => {
    const A = await workspace('bulk');
    const head = line('head', { role: 'MANAGER', jobTitle: 'Head of Operations', managerEmail: A.owner.email.toUpperCase() });
    const lead = line('lead', { role: 'MANAGER', managerEmail: head.email });
    const people = [
      // A report may stand before the manager it names.
      line('early', { managerEmail: lead.email }),
      head,
      lead,
      line('second', { managerEmail: `  ${String(lead.email).toUpperCase()}  `, username: 'second.chosen' }),
      line('hr', { role: 'HR_ADMIN' }),
      line('alone'),
    ];
    const before_ = await trail(A.id);
    const { added } = await ok(A.owner, 'add_people', list(A, people));

    assert.equal(added.length, 6);
    assert.deepEqual(added.map((each: any) => each.email), people.map((each) => each.email));
    assert.deepEqual(added.map((each: any) => each.role), ['STAFF', 'MANAGER', 'MANAGER', 'STAFF', 'HR_ADMIN', 'STAFF']);
    assert.deepEqual(Object.keys(added[0]).sort(), [
      'acceptedAt', 'displayName', 'division', 'email', 'id', 'isActive', 'isPending',
      'jobTitle', 'manager', 'role', 'username',
    ]);
    for (const each of added) {
      assert.equal(each.isPending, true);
      assert.equal(each.acceptedAt, null);
      assert.equal(each.isActive, true);
    }
    const [early, headRow, leadRow, second, , alone] = added;
    assert.equal(early.manager.id, leadRow.id);
    assert.equal(leadRow.manager.id, headRow.id);
    assert.equal(headRow.manager.id, A.owner.personId);
    assert.equal(second.manager.id, leadRow.id);
    assert.equal(alone.manager, null);
    assert.equal(headRow.jobTitle, 'Head of Operations');
    assert.equal(second.username, 'second.chosen');
    assert.equal(early.username, String(people[0].email).split('@')[0]);

    // What the directory then shows is what was answered.
    const read = await ok(A.owner, 'people', { ws: A.id, filter: JSON.stringify({ pageSize: 100 }) });
    assert.equal(read.total, 7);
    for (const each of added) {
      assert.deepEqual(read.items.find((item: any) => item.id === each.id), each);
    }
    const rows = await sql('select added_by, user_id, created_at from app.people where id = any($1)', [added.map((each: any) => each.id)]);
    assert.ok(rows.every((row) => row.added_by === A.owner.personId && row.user_id === null));

    // One audit row a person, as create_person writes it, and every byte counted.
    const written = (await trail(A.id)).slice(before_.length);
    assert.equal(written.length, 6);
    assert.ok(written.every((row) => row.action === 'USER_CREATED' && row.actor_person_id === A.owner.personId));
    assert.deepEqual(written.map((row) => row.entity_id), added.map((each: any) => each.id));
    assert.deepEqual(written[0].facts, {
      username: early.username, role: 'STAFF', displayName: early.displayName, email: early.email,
      manager: leadRow.username,
    });
    await assertCounted(A.id);
  });

  test('each person joins by signing in with the address that was entered', async () => {
    const A = await workspace('joins');
    const one_ = line('joiner', { role: 'MANAGER' });
    const two = line('other');
    const { added } = await ok(A.owner, 'add_people', list(A, [one_, two]));
    const joiner = await account({ email: String(one_.email) });
    const session = await ok(joiner, 'session');
    assert.equal(session.invitations.length, 1);
    assert.equal(session.invitations[0].workspaceSlug, A.slug);
    assert.equal(session.invitations[0].invitedByEmail, A.owner.email);
    const joined = await ok(joiner, 'accept_invitation', { invitation_id: added[0].id });
    assert.deepEqual(joined, { id: A.id, name: A.name, slug: A.slug, role: 'MANAGER' });
    assert.equal((await ok(joiner, 'me', { ws: A.id })).role, 'MANAGER');
    // An account with another address is offered nothing.
    assert.deepEqual((await ok(await account(), 'session')).invitations, []);
    await refused(await account(), 'accept_invitation', { invitation_id: added[1].id }, 'NOT_FOUND');
  });

  test('a username is made from the address and made unique, here and within the list', async () => {
    const A = await workspace('usernames');
    await invite(A, 'STAFF', { username: 'sam' });
    const { added } = await ok(A.owner, 'add_people', list(A, [
      line('x', { email: 'sam@one.orbit.test' }),
      line('x', { email: 'SAM@two.orbit.test' }),
      line('x', { email: 'sam+tag@three.orbit.test' }),
      line('x', { email: 'jo@four.orbit.test' }),
      line('x', { email: `${'l'.repeat(70)}@five.orbit.test` }),
      line('x', { email: `${'l'.repeat(70)}@six.orbit.test` }),
      line('x', { email: 'given@seven.orbit.test', username: 'sam-4' }),
    ]));
    assert.deepEqual(added.map((each: any) => each.username), [
      'sam-2', 'sam-3', 'sam-tag', 'jo-', 'l'.repeat(64), `${'l'.repeat(62)}-2`, 'sam-4',
    ]);
    assert.equal(added[1].email, 'sam@two.orbit.test');
  });

  test('an HR administrator adds staff and managers; a manager and a member of staff add nobody', async () => {
    const A = await workspace('by-hr');
    const hr = await member(A, 'HR_ADMIN');
    const manager = await member(A, 'MANAGER');
    const staff = await member(A, 'STAFF');
    const { added } = await ok(hr, 'add_people', list(A, [line('a'), line('b', { role: 'MANAGER' })]));
    assert.equal(added.length, 2);
    const held = await peopleIn(A.id);
    for (const who of [manager, staff]) {
      await refused(who, 'add_people', list(A, [line('c')]), 'FORBIDDEN');
    }
    await refused(await account(), 'add_people', list(A, [line('c')]), 'NOT_FOUND');
    assert.equal((await call(null, 'add_people', list(A, [line('c')]))).status, 401);
    assert.equal(await peopleIn(A.id), held);
  });
});

describe('a list with something wrong in it adds nobody', () => {
  test('every wrong row is named at once, by its place in the list, with the first thing wrong with it', async () => {
    const A = await workspace('wrong-rows');
    const there = await invite(A, 'STAFF', { username: 'already.here' });
    const gone = await invite(A, 'MANAGER');
    await ok(A.owner, 'deactivate_person', { ws: A.id, person_id: gone.id });
    const twice = address('twice');
    const held = await peopleIn(A.id);
    const used = (await one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id])).used_bytes;
    const rows = await problems(A.owner, A, [
      line('fine'),                                             // 0
      line('noname', { displayName: '   ' }),                   // 1
      line('noaddress', { email: 'not an address' }),           // 2
      line('norole', { role: 'OWNER' }),                        // 3
      line('here', { email: there.email.toUpperCase() }),       // 4
      line('twice', { email: twice }),                          // 5
      line('twice', { email: ` ${twice.toUpperCase()} ` }),     // 6
      line('user', { username: 'Already.Here' }),               // 7
      line('user', { username: 'chosen.twice' }),               // 8
      line('user', { username: 'CHOSEN.TWICE' }),               // 9
      line('badname', { username: 'no spaces' }),               // 10
      line('nomanager', { managerEmail: address('nobody') }),   // 11
      line('gonemanager', { managerEmail: gone.email }),        // 12
      line('extra', { managerId: A.owner.personId }),           // 13
      'not a person',                                           // 14
      line('long', { jobTitle: 'j'.repeat(101) }),              // 15
      line('missing', { email: undefined }),                    // 16
      line('typed', { role: ['SUPER_ADMIN'] }),                 // 17
      line('lines', { displayName: 'Two\nLines' }),             // 18
    ]);
    assert.deepEqual(rows.map(({ row, path, code }) => [row, path, code]), [
      [1, 'displayName', 'VALIDATION_FAILED'],
      [2, 'email', 'VALIDATION_FAILED'],
      [3, 'role', 'VALIDATION_FAILED'],
      [4, 'email', 'PERSON_EMAIL_TAKEN'],
      [6, 'email', 'PERSON_EMAIL_TAKEN'],
      [7, 'username', 'USERNAME_TAKEN'],
      [9, 'username', 'USERNAME_TAKEN'],
      [10, 'username', 'VALIDATION_FAILED'],
      [11, 'managerEmail', 'VALIDATION_FAILED'],
      [12, 'managerEmail', 'PERSON_MANAGER_NOT_ACTIVE'],
      [13, 'managerId', 'VALIDATION_FAILED'],
      [14, '', 'VALIDATION_FAILED'],
      [15, 'jobTitle', 'VALIDATION_FAILED'],
      [16, 'email', 'VALIDATION_FAILED'],
      [17, 'role', 'VALIDATION_FAILED'],
      [18, 'displayName', 'VALIDATION_FAILED'],
    ]);
    for (const each of rows) {
      assert.equal(typeof each.message, 'string');
      assert.ok(each.message.length > 5 && !each.message.includes('@'), 'a message never repeats what was sent');
    }
    assert.equal(await peopleIn(A.id), held, 'nobody was added');
    assert.equal(
      (await one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id])).used_bytes, used,
      'and nothing was charged',
    );
    await assertCounted(A.id);
  });

  test('managers that go round in a circle are refused, each row of the circle named', async () => {
    const A = await workspace('circle');
    const a = line('a'); const b = line('b'); const c = line('c');
    const held = await peopleIn(A.id);
    let rows = await problems(A.owner, A, [
      { ...a, managerEmail: b.email }, { ...b, managerEmail: c.email }, { ...c, managerEmail: a.email },
      line('outside', { managerEmail: a.email }), line('free'),
    ]);
    assert.deepEqual(rows.map(({ row, path, code }) => [row, path, code]), [
      [0, 'managerEmail', 'PERSON_MANAGER_LOOP'],
      [1, 'managerEmail', 'PERSON_MANAGER_LOOP'],
      [2, 'managerEmail', 'PERSON_MANAGER_LOOP'],
    ]);
    rows = await problems(A.owner, A, [{ ...a, managerEmail: String(a.email).toUpperCase() }]);
    assert.deepEqual(rows.map(({ row, code }) => [row, code]), [[0, 'PERSON_MANAGER_LOOP']]);
    rows = await problems(A.owner, A, [{ ...a, managerEmail: b.email }, { ...b, managerEmail: a.email }]);
    assert.deepEqual(rows.map(({ row, code }) => [row, code]), [[0, 'PERSON_MANAGER_LOOP'], [1, 'PERSON_MANAGER_LOOP']]);
    assert.equal(await peopleIn(A.id), held);
    // A long line that is not a circle is fine.
    const chain = Array.from({ length: 12 }, (_, at) => line(`link${at}`));
    const { added } = await ok(A.owner, 'add_people', list(A, chain.map((each, at) => (
      at === 0 ? each : { ...each, managerEmail: chain[at - 1].email }
    ))));
    assert.equal(added[11].manager.id, added[10].id);
    await assertCounted(A.id);
  });

  test('an HR administrator cannot give the role of super administrator through a list', async () => {
    const A = await workspace('climb');
    const hr = await member(A, 'HR_ADMIN');
    const held = await peopleIn(A.id);
    const rows = await problems(hr, A, [
      line('ok'), line('climber', { role: 'SUPER_ADMIN' }), line('peer', { role: 'HR_ADMIN' }),
    ]);
    assert.deepEqual(rows.map(({ row, path, code }) => [row, path, code]), [
      [1, 'role', 'ACCOUNT_NOT_MANAGEABLE'], [2, 'role', 'ACCOUNT_NOT_MANAGEABLE'],
    ]);
    assert.equal(await peopleIn(A.id), held);
    assert.equal((await one(`select count(*) as n from app.people where workspace_id = $1 and role = 'SUPER_ADMIN'`, [A.id])).n, 1);
    // A super administrator may.
    const { added } = await ok(A.owner, 'add_people', list(A, [line('second', { role: 'SUPER_ADMIN' })]));
    assert.equal(added[0].role, 'SUPER_ADMIN');
  });

  test('the body itself: not an object, no list, an empty list, 51 rows, a field it does not take', async () => {
    const A = await workspace('bodies');
    const held = await peopleIn(A.id);
    const bad: [string, string][] = [
      ['', ''], ['[]', ''], ['null', ''], ['not json', ''], ['{}', 'people'], ['{"people": {}}', 'people'],
      ['{"people": "everyone"}', 'people'], ['{"people": []}', 'people'],
      [JSON.stringify({ people: Array.from({ length: 51 }, (_, at) => line(`p${at}`)) }), 'people'],
      [JSON.stringify({ people: [line('a')], ws: A.id }), 'ws'],
    ];
    for (const [body, path] of bad) {
      const details = await refused(A.owner, 'add_people', { ws: A.id, body }, 'VALIDATION_FAILED');
      assert.equal(details.fields[0].path, path, body.slice(0, 30));
      assert.equal(details.rows, undefined);
    }
    await refused(A.owner, 'add_people', { ws: A.id, body: null }, 'VALIDATION_FAILED');
    assert.equal(await peopleIn(A.id), held);
  });
});

describe('the ceilings', () => {
  test('the plan\'s count of people is held for the whole list: one too many adds nobody', async () => {
    const A = await workspace('ceiling');
    await withPlan({ max_people: 6 }, async () => {
      await ok(A.owner, 'add_people', list(A, [line('a'), line('b')]));
      const details = await refused(
        A.owner, 'add_people', list(A, [line('c'), line('d'), line('e'), line('f')]), 'QUOTA_EXCEEDED',
      );
      assert.deepEqual(details, { limit: 'people', held: 3, most: 6, needed: 4 });
      assert.equal(await peopleIn(A.id), 3);
      const { added } = await ok(A.owner, 'add_people', list(A, [line('c'), line('d'), line('e')]));
      assert.equal(added.length, 3);
      await refused(A.owner, 'add_people', list(A, [line('g')]), 'QUOTA_EXCEEDED');
      // A row that is wrong is said before the ceiling is.
      await problems(A.owner, A, [line('h', { role: 'NOBODY' })]);
    });
    await assertCounted(A.id);
  });

  test('the day\'s limit on people added counts the rows of a list, with those added one at a time', async () => {
    const A = await workspace('per-day');
    await resetRates();
    await withPlan({ people_added_per_day: 7 }, async () => {
      await invite(A);
      assert.equal(await addedToday(A.owner.userId), 1);
      await ok(A.owner, 'add_people', list(A, [line('a'), line('b'), line('c'), line('d')]));
      assert.equal(await addedToday(A.owner.userId), 5);
      const details = await refused(A.owner, 'add_people', list(A, [line('e'), line('f'), line('g')]), 'RATE_LIMITED');
      assert.deepEqual(details, { limit: 'peopleAddedPerDay', held: 5, most: 7, needed: 3 });
      assert.equal(await addedToday(A.owner.userId), 5, 'a refused list is not counted');
      assert.equal(await peopleIn(A.id), 6);
      // A list that is refused for its rows is not counted either.
      await problems(A.owner, A, [line('e', { role: 'NOBODY' })]);
      assert.equal(await addedToday(A.owner.userId), 5);
      await ok(A.owner, 'add_people', list(A, [line('e'), line('f')]));
      assert.equal(await addedToday(A.owner.userId), 7);
      await refused(A.owner, 'add_people', list(A, [line('g')]), 'RATE_LIMITED');
      // The gate now stops create_person too: the two share one counter.
      const stopped = await call(A.owner, 'create_person', { ws: A.id, body: '{}' });
      assert.equal(stopped.status, 429);
      assert.deepEqual(JSON.parse(stopped.body.details), { limit: 'peopleAddedPerDay' });
    });
    assert.equal((await one(`select status from app.error_status where code = 'RATE_LIMITED'`)).status, 429);
    await resetRates();
  });

  test('the byte budget is charged once for the list, and a list the budget cannot take adds nobody', async () => {
    const A = await workspace('bytes');
    const usage = () => one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id]);
    const before_ = (await usage()).used_bytes;
    await ok(A.owner, 'add_people', list(A, [line('a'), line('b'), line('c')]));
    const grew = (await usage()).used_bytes - before_;
    assert.ok(grew > 3 * 1000 + 3 * 350, `three people and three audit rows were charged (${grew})`);
    await assertCounted(A.id);
    const used = (await usage()).used_bytes;
    await withPlan({ budget_bytes: used + 2500 }, async () => {
      const details = await refused(A.owner, 'add_people', list(A, [line('d'), line('e'), line('f')]), 'QUOTA_EXCEEDED');
      assert.equal(details.limit, 'workspaceBytes');
      assert.equal(await peopleIn(A.id), 4);
      assert.equal((await usage()).used_bytes, used);
    });
    await assertCounted(A.id);
  });

  test('is refused in read-only mode and in a suspended workspace', async () => {
    const A = await workspace('closed-door');
    await withSettings({ read_only: true }, async () => {
      await refused(A.owner, 'add_people', list(A, [line('a')]), 'SERVICE_UNAVAILABLE');
    });
    await sql(`select app.suspend_workspace($1, 'test')`, [A.id]);
    await refused(A.owner, 'add_people', list(A, [line('a')]), 'WORKSPACE_SUSPENDED');
    await sql(`select app.resume_workspace($1)`, [A.id]);
    assert.equal(await peopleIn(A.id), 1);
  });
});
