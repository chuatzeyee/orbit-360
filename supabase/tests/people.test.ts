// The people of a workspace: reading, adding, changing, and the rules of who
// manages whom.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, sql, withPlan, withSettings } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused, trail } from './helpers/expect.ts';
import { account, address } from './helpers/personas.ts';
import { newId } from './helpers/tokens.ts';
import { invite, member, openCall, personBody, placed, suite, untilBlocked, world, workspace, type World } from './helpers/world.ts';

suite();

let w: World;
before(async () => {
  w = await world();
});

const create = (who: any, ws: string, body: unknown) =>
  ({ who, name: 'create_person', args: { ws, body: typeof body === 'string' ? body : JSON.stringify(body) } });

describe('me', () => {
  test('is the contract\'s signed-in person, for every role', async () => {
    const me = await ok(w.staffA, 'me', { ws: w.A.id });
    assert.deepEqual(Object.keys(me).sort(), [
      'displayName', 'email', 'id', 'jobTitle', 'passwordIsTemporary', 'role', 'username',
    ]);
    assert.equal(me.id, w.staffA.personId);
    assert.equal(me.email, w.staffA.email);
    assert.equal(me.role, 'STAFF');
    assert.equal(me.passwordIsTemporary, false);
    assert.equal((await ok(w.superA, 'me', { ws: w.A.id })).role, 'SUPER_ADMIN');
  });
});

describe('reading', () => {
  test('people: paged, sorted, searched and filtered', async () => {
    const A = await workspace('directory');
    const division = await ok(A.owner, 'save_org_unit', {
      ws: A.id, body: JSON.stringify(await placed(A, { level: 'DIVISION', parentId: null, name: 'Works', code: 'WRK' })),
    });
    const branch = await ok(A.owner, 'save_org_unit', {
      ws: A.id, body: JSON.stringify(await placed(A, { level: 'BRANCH', parentId: division.id, name: 'Forge', code: 'FRG' })),
    });
    const names = ['Chidi', 'Amara', 'Bola', 'Dayo', 'Efua'];
    for (const [at, displayName] of names.entries()) {
      await invite(A, at < 2 ? 'MANAGER' : 'STAFF', {
        displayName, username: `u${5 - at}.${displayName.toLowerCase()}`,
        // Chidi and Efua in the Division itself, Bola in a Branch of it.
        unitId: at % 2 === 0 ? (displayName === 'Bola' ? branch.id : division.id) : null,
      });
    }
    const list = async (filter: unknown) =>
      ok(A.owner, 'people', { ws: A.id, filter: filter === undefined ? undefined : JSON.stringify(filter) });
    const shown = (page: any) => page.items.map((item: any) => item.displayName);

    const all = await list(undefined);
    assert.equal(all.total, 6);
    assert.equal(all.page, 1);
    assert.equal(all.pageSize, 20);
    assert.deepEqual(shown(all).filter((name: string) => names.includes(name)), [...names].sort());
    assert.deepEqual(Object.keys(all.items[0]).sort(), [
      'acceptedAt', 'displayName', 'email', 'id', 'isActive', 'isPending',
      'jobTitle', 'manager', 'role', 'unit', 'username',
    ]);
    // Beside a name: the Division, for somebody in a Branch of it too.
    assert.deepEqual(
      all.items.filter((item: any) => item.unit).map((item: any) => [item.displayName, item.unit.code, item.unit.levelId === division.levelId]),
      [['Bola', 'WRK', true], ['Chidi', 'WRK', true], ['Efua', 'WRK', true]],
    );

    assert.deepEqual(shown(await list({ role: 'STAFF', direction: 'desc' })), ['Efua', 'Dayo', 'Bola']);
    assert.deepEqual(shown(await list({ role: 'MANAGER', sort: 'username' })), ['Amara', 'Chidi']);
    assert.deepEqual(shown(await list({ search: 'AY' })), ['Dayo']);
    // An entry finds those who hold it and those below it.
    assert.deepEqual(shown(await list({ unitId: division.id })), ['Bola', 'Chidi', 'Efua']);
    assert.deepEqual(shown(await list({ unitId: branch.id })), ['Bola']);
    assert.deepEqual(shown(await list({ unitId: newId() })), []);
    const second = await list({ pageSize: 2, page: 2, role: 'STAFF' });
    assert.deepEqual([shown(second), second.total, second.page], [['Efua'], 3, 2]);
    assert.equal((await list({ page: 9 })).items.length, 0);

    const bola = all.items.find((item: any) => item.displayName === 'Bola');
    await ok(A.owner, 'deactivate_person', { ws: A.id, person_id: bola.id });
    assert.equal((await list({})).total, 5);
    assert.deepEqual(shown(await list({ status: 'DEACTIVATED' })), ['Bola']);
    assert.equal((await list({ status: 'ALL' })).total, 6);
    const sorted = shown(await list({ sort: 'unit', status: 'ALL' }));
    assert.deepEqual(sorted.slice(-3).sort(), ['Bola', 'Chidi', 'Efua'], 'those with a Division sort after those without');
  });

  test('people: a filter that is not understood is refused, field by field', async () => {
    const bad: [unknown, string][] = [
      [{ page: 0 }, 'page'], [{ page: 1.5 }, 'page'], [{ page: '1' }, 'page'],
      [{ pageSize: 101 }, 'pageSize'], [{ pageSize: 0 }, 'pageSize'],
      [{ sort: 'email' }, 'sort'], [{ direction: 'up' }, 'direction'],
      [{ role: 'OWNER' }, 'role'], [{ status: 'GONE' }, 'status'],
      [{ unitId: 'x' }, 'unitId'], [{ divisionId: null }, 'divisionId'], [{ sort: 'division' }, 'sort'], [{ managerId: 7 }, 'managerId'],
      [{ reportingLineNeedsAttention: 'yes' }, 'reportingLineNeedsAttention'],
      [{ search: 'x'.repeat(201) }, 'search'], [{ limit: 5 }, 'limit'],
    ];
    for (const [filter, path] of bad) {
      const details = await refused(w.hrA, 'people', { ws: w.A.id, filter: JSON.stringify(filter) }, 'VALIDATION_FAILED');
      assert.equal(details.fields[0].path, path);
    }
    for (const filter of ['not json', '[1]', '"text"', 'null']) {
      await refused(w.hrA, 'people', { ws: w.A.id, filter }, 'VALIDATION_FAILED');
    }
    await refused(w.hrA, 'people', { ws: w.A.id, filter: `{"search": "${'x'.repeat(2100)}"}` }, 'PAYLOAD_TOO_LARGE');
  });

  test('people_overview: counts, the organisation list and the roles the reader may give', async () => {
    const forSuper = await ok(w.superA, 'people_overview', { ws: w.A.id });
    assert.deepEqual(Object.keys(forSuper).sort(), [
      'creatableRoles', 'deactivatedCount', 'pendingCount', 'totalCount', 'units',
    ]);
    assert.equal(forSuper.totalCount, 5);
    assert.equal(forSuper.pendingCount, 1);
    assert.deepEqual(forSuper.creatableRoles, ['SUPER_ADMIN', 'HR_ADMIN', 'MANAGER', 'STAFF']);
    assert.deepEqual((await ok(w.hrA, 'people_overview', { ws: w.A.id })).creatableRoles, ['MANAGER', 'STAFF']);
  });

  test('person: the detail, with what the reader may do', async () => {
    const forSuper = await ok(w.superA, 'person', { ws: w.A.id, person_id: w.hrA.personId });
    assert.deepEqual(forSuper.allowedActions, {
      canChangeDetails: true, canChangeEmail: false,
      assignableRoles: ['SUPER_ADMIN', 'MANAGER', 'STAFF'],
      canDeactivate: true, canReactivate: false, canUnlink: true,
      canResetPassword: false, canUnlock: false,
    });
    const forHr = await ok(w.hrA, 'person', { ws: w.A.id, person_id: w.superA.personId });
    assert.deepEqual(forHr.allowedActions, {
      canChangeDetails: false, canChangeEmail: false, assignableRoles: [],
      canDeactivate: false, canReactivate: false, canUnlink: false,
      canResetPassword: false, canUnlock: false,
    });
    const own = await ok(w.superA, 'person', { ws: w.A.id, person_id: w.superA.personId });
    assert.deepEqual(
      [own.allowedActions.assignableRoles, own.allowedActions.canDeactivate, own.allowedActions.canUnlink],
      [[], false, false],
    );
    const pending = await ok(w.hrA, 'person', { ws: w.A.id, person_id: w.invited.personId });
    assert.equal(pending.isPending, true);
    assert.equal(pending.acceptedAt, null);
    assert.equal(pending.allowedActions.canChangeEmail, true);
    assert.equal(pending.allowedActions.canUnlink, false);
    assert.ok(!JSON.stringify(pending).includes(w.invited.sub), 'nothing of the invited account leaves');
    assert.ok(!JSON.stringify(forSuper).includes(w.hrA.sub), 'nor the subject of one who accepted');

    await refused(w.hrA, 'person', { ws: w.A.id, person_id: newId() }, 'NOT_FOUND');
    await refused(w.hrA, 'person', { ws: w.A.id, person_id: null }, 'NOT_FOUND');
  });

  test('reading is for administrators', async () => {
    for (const who of [w.staffA, w.managerA]) {
      await refused(who, 'people', { ws: w.A.id }, 'FORBIDDEN');
      await refused(who, 'people_overview', { ws: w.A.id }, 'FORBIDDEN');
      await refused(who, 'person', { ws: w.A.id, person_id: who.personId }, 'FORBIDDEN');
    }
  });
});

describe('create_person', () => {
  test('adds a pending person, charges the budget and writes the audit row', async () => {
    const A = await workspace('adding');
    const usage = await one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id]);
    const body = personBody('MANAGER', { displayName: '  Grace Obi  ', email: `  ${address('Grace').toUpperCase()} `, jobTitle: 'Planner' });
    const { person, temporaryPassword } = await ok(A.owner, 'create_person', { ws: A.id, body: JSON.stringify(body) });
    assert.equal(temporaryPassword, '');
    assert.equal(person.displayName, 'Grace Obi');
    assert.equal(person.email, body.email.trim().toLowerCase());
    assert.equal(person.jobTitle, 'Planner');
    assert.equal(person.role, 'MANAGER');
    assert.equal(person.isActive, true);
    assert.equal(person.isPending, true);
    assert.equal(person.manager, null);
    assert.deepEqual(person.directReports, []);

    const row = await one('select * from app.people where id = $1', [person.id]);
    assert.equal(row.added_by, A.owner.personId);
    assert.equal(row.user_id, null);

    const audit = await lastAudit(A.id);
    assert.equal(audit.action, 'USER_CREATED');
    assert.equal(audit.entity_type, 'USER');
    assert.equal(audit.entity_id, person.id);
    assert.equal(audit.entity_label, 'Grace Obi');
    assert.equal(audit.actor_person_id, A.owner.personId);
    assert.deepEqual(audit.facts, {
      username: body.username, role: 'MANAGER', displayName: 'Grace Obi',
      email: person.email, jobTitle: 'Planner',
    });
    const after_ = await one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id]);
    const facts = await one(
      `select octet_length(facts::text) as bytes from app.audit_logs where workspace_id = $1 order by seq desc limit 1`,
      [A.id],
    );
    assert.equal(
      after_.used_bytes - usage.used_bytes, 1000 + 350 + facts.bytes,
      'a person, an audit row and the bytes of its facts',
    );
    await assertCounted(A.id);
  });

  test('refuses a body that breaks a rule, naming the field', async () => {
    const good = () => personBody('STAFF');
    const bad: [Record<string, unknown>, string][] = [
      [{ username: 'ab' }, 'username'], [{ username: 'has space' }, 'username'],
      [{ username: 'x'.repeat(65) }, 'username'], [{ username: null }, 'username'],
      [{ displayName: '' }, 'displayName'], [{ displayName: 'x'.repeat(101) }, 'displayName'],
      [{ displayName: 'two\nlines' }, 'displayName'], [{ displayName: 5 }, 'displayName'],
      [{ email: 'not-an-address' }, 'email'], [{ email: `${'x'.repeat(250)}@orbit.test` }, 'email'],
      [{ email: 'two words@orbit.test' }, 'email'],
      [{ role: 'OWNER' }, 'role'], [{ role: null }, 'role'],
      [{ jobTitle: 'x'.repeat(101) }, 'jobTitle'], [{ jobTitle: 7 }, 'jobTitle'],
      [{ managerId: 'someone' }, 'managerId'], [{ unitId: 12 }, 'unitId'], [{ divisionId: null }, 'divisionId'],
      [{ password: 'hunter2' }, 'password'], [{ isActive: false }, 'isActive'],
    ];
    const before_ = (await one('select count(*) as n from app.people where workspace_id = $1', [w.A.id])).n;
    for (const [change, path] of bad) {
      const { who, name, args } = create(w.hrA, w.A.id, { ...good(), ...change });
      const details = await refused(who, name, args, 'VALIDATION_FAILED');
      assert.equal(details.fields[0].path, path, JSON.stringify(change));
      assert.ok(!JSON.stringify(details).includes('hunter2'), 'a refusal never repeats the value received');
    }
    for (const body of ['', 'nonsense', '[]', '"x"', '7']) {
      await refused(w.hrA, 'create_person', { ws: w.A.id, body }, 'VALIDATION_FAILED');
    }
    await refused(w.hrA, 'create_person', { ws: w.A.id, body: null }, 'VALIDATION_FAILED');
    await refused(w.hrA, 'create_person', { ws: w.A.id, body: JSON.stringify({ ...good(), jobTitle: 'x'.repeat(4000) }) }, 'PAYLOAD_TOO_LARGE');
    assert.equal((await one('select count(*) as n from app.people where workspace_id = $1', [w.A.id])).n, before_);
  });

  test('a username and an address each belong to one person of the workspace, without regard to case', async () => {
    const A = await workspace('unique');
    const first = await invite(A);
    const twin = (change: Record<string, unknown>) => create(A.owner, A.id, { ...personBody('STAFF'), ...change });
    let attempt = twin({ username: first.username.toUpperCase() });
    await refused(attempt.who, attempt.name, attempt.args, 'USERNAME_TAKEN');
    attempt = twin({ email: first.email.toUpperCase() });
    assert.deepEqual(await refused(attempt.who, attempt.name, attempt.args, 'PERSON_EMAIL_TAKEN'), { field: 'email' });
    // The same username and address are free in another workspace.
    const B = await workspace('unique-other');
    await ok(B.owner, 'create_person', {
      ws: B.id,
      body: JSON.stringify({ username: first.username, displayName: 'Same', email: first.email, role: 'STAFF' }),
    });
  });

  test('an HR administrator gives the roles of manager and staff only; managers and staff add nobody', async () => {
    for (const role of ['SUPER_ADMIN', 'HR_ADMIN']) {
      const attempt = create(w.hrA, w.A.id, personBody(role));
      await refused(attempt.who, attempt.name, attempt.args, 'ACCOUNT_NOT_MANAGEABLE');
    }
    for (const who of [w.managerA, w.staffA]) {
      const attempt = create(who, w.A.id, personBody('STAFF'));
      await refused(attempt.who, attempt.name, attempt.args, 'FORBIDDEN');
    }
  });

  test('stops at the plan\'s count of people, and in read-only mode', async () => {
    const A = await workspace('ceiling');
    await withPlan({ max_people: 3 }, async () => {
      await invite(A);
      await invite(A);
      const attempt = create(A.owner, A.id, personBody('STAFF'));
      const details = await refused(attempt.who, attempt.name, attempt.args, 'QUOTA_EXCEEDED');
      assert.deepEqual(details, { limit: 'people', held: 3, most: 3 });
    });
    await withSettings({ read_only: true }, async () => {
      const attempt = create(A.owner, A.id, personBody('STAFF'));
      await refused(attempt.who, attempt.name, attempt.args, 'SERVICE_UNAVAILABLE');
      await ok(A.owner, 'people', { ws: A.id });
    });
  });
});

describe('update_person', () => {
  const change = (who: any, ws: string, person: any, body: Record<string, unknown>) =>
    ({ ws, person_id: person.id, body: JSON.stringify({ expectedUpdatedAt: person.updatedAt, ...body }) });

  test('changes only what is sent, moves the token, and records before and after', async () => {
    const A = await workspace('changing');
    const person = await invite(A, 'STAFF', { jobTitle: 'Clerk' });
    const next = address('corrected');
    const changed = await ok(A.owner, 'update_person', change(A.owner, A.id, person, {
      displayName: 'Renamed Person', email: next.toUpperCase(), jobTitle: null,
    }));
    assert.equal(changed.displayName, 'Renamed Person');
    assert.equal(changed.email, next);
    assert.equal(changed.jobTitle, null);
    assert.equal(changed.username, person.username);
    assert.ok(changed.updatedAt > person.updatedAt);
    const audit = await lastAudit(A.id);
    assert.equal(audit.action, 'USER_CHANGED');
    assert.equal(audit.entity_label, 'Renamed Person');
    assert.deepEqual(audit.facts, {
      displayNameBefore: person.displayName, displayNameAfter: 'Renamed Person',
      emailBefore: person.email, emailAfter: next, jobTitleBefore: 'Clerk',
    });
    await assertCounted(A.id);
  });

  test('a save that changes nothing writes nothing', async () => {
    const A = await workspace('nothing');
    const person = await invite(A);
    const rows = (await trail(A.id)).length;
    const same = await ok(A.owner, 'update_person', change(A.owner, A.id, person, { displayName: person.displayName }));
    assert.equal(same.updatedAt, person.updatedAt);
    assert.equal((await trail(A.id)).length, rows);
  });

  test('a stale copy is refused', async () => {
    const A = await workspace('stale');
    const person = await invite(A);
    await ok(A.owner, 'update_person', change(A.owner, A.id, person, { displayName: 'First Save' }));
    await refused(A.owner, 'update_person', change(A.owner, A.id, person, { displayName: 'Second Save' }), 'PERSON_CHANGED');
    await refused(A.owner, 'update_person', { ws: A.id, person_id: person.id, body: '{"displayName": "No token"}' }, 'VALIDATION_FAILED');
  });

  test('the address of a person who has accepted cannot be changed; of a pending one it can', async () => {
    const A = await workspace('linked');
    const linked = await member(A);
    const detail = await ok(A.owner, 'person', { ws: A.id, person_id: linked.personId });
    await refused(A.owner, 'update_person', change(A.owner, A.id, detail, { email: address('other') }), 'PERSON_LINKED');
    // The same address in another case is no change.
    await ok(A.owner, 'update_person', change(A.owner, A.id, detail, { email: linked.email.toUpperCase() }));
    const pending = await invite(A);
    const taken = await refused(A.owner, 'update_person', change(A.owner, A.id, pending, { email: linked.email }), 'PERSON_EMAIL_TAKEN');
    assert.deepEqual(taken, { field: 'email' });
    await ok(A.owner, 'update_person', change(A.owner, A.id, pending, { email: address('fixed') }));
  });

  test('fields are validated, and the username is not one of them', async () => {
    const person = await ok(w.hrA, 'person', { ws: w.A.id, person_id: w.staffA.personId });
    const bad: [Record<string, unknown>, string][] = [
      [{ username: 'renamed' }, 'username'], [{ role: 'SUPER_ADMIN' }, 'role'],
      [{ displayName: '' }, 'displayName'], [{ displayName: null }, 'displayName'],
      [{ email: 'nope' }, 'email'], [{ jobTitle: 'x'.repeat(101) }, 'jobTitle'],
      [{ managerId: 'x' }, 'managerId'], [{ unitId: 4 }, 'unitId'], [{ branchId: null }, 'branchId'],
    ];
    for (const [body, path] of bad) {
      const details = await refused(w.hrA, 'update_person', change(w.hrA, w.A.id, person, body), 'VALIDATION_FAILED');
      assert.equal(details.fields[0].path, path);
    }
  });

  test('an HR administrator changes managers and staff, never an administrator', async () => {
    for (const target of [w.superA, w.hrA]) {
      const person = await ok(w.hrA, 'person', { ws: w.A.id, person_id: target.personId });
      await refused(w.hrA, 'update_person', change(w.hrA, w.A.id, person, { displayName: 'Changed' }), 'ACCOUNT_NOT_MANAGEABLE');
    }
    await refused(w.staffA, 'update_person', { ws: w.A.id, person_id: w.staffA.personId, body: '{}' }, 'FORBIDDEN');
    await refused(w.hrA, 'update_person', { ws: w.A.id, person_id: newId(), body: '{"expectedUpdatedAt": "x"}' }, 'NOT_FOUND');
  });
});

describe('set_role', () => {
  test('changes the role and records it', async () => {
    const A = await workspace('roles');
    const person = await member(A, 'STAFF');
    const changed = await ok(A.owner, 'set_role', { ws: A.id, person_id: person.personId, role: 'HR_ADMIN' });
    assert.equal(changed.role, 'HR_ADMIN');
    const audit = await lastAudit(A.id);
    assert.equal(audit.action, 'ROLE_CHANGED');
    assert.deepEqual(audit.facts, { roleBefore: 'STAFF', roleAfter: 'HR_ADMIN' });
    // The new role bites on the very next call.
    await ok(person, 'people', { ws: A.id });
    const rows = (await trail(A.id)).length;
    await ok(A.owner, 'set_role', { ws: A.id, person_id: person.personId, role: 'HR_ADMIN' });
    assert.equal((await trail(A.id)).length, rows, 'the same role again writes nothing');
    await assertCounted(A.id);
  });

  test('never one\'s own, never beyond what the caller manages, never a role that does not exist', async () => {
    await refused(w.superA, 'set_role', { ws: w.A.id, person_id: w.superA.personId, role: 'STAFF' }, 'OWN_ACCOUNT');
    await refused(w.hrA, 'set_role', { ws: w.A.id, person_id: w.hrA.personId, role: 'SUPER_ADMIN' }, 'OWN_ACCOUNT');
    await refused(w.hrA, 'set_role', { ws: w.A.id, person_id: w.staffA.personId, role: 'HR_ADMIN' }, 'ACCOUNT_NOT_MANAGEABLE');
    await refused(w.hrA, 'set_role', { ws: w.A.id, person_id: w.staffA.personId, role: 'SUPER_ADMIN' }, 'ACCOUNT_NOT_MANAGEABLE');
    await refused(w.hrA, 'set_role', { ws: w.A.id, person_id: w.superA.personId, role: 'STAFF' }, 'ACCOUNT_NOT_MANAGEABLE');
    await refused(w.managerA, 'set_role', { ws: w.A.id, person_id: w.staffA.personId, role: 'MANAGER' }, 'FORBIDDEN');
    for (const role of ['OWNER', '', null, 'staff']) {
      await refused(w.superA, 'set_role', { ws: w.A.id, person_id: w.staffA.personId, role }, 'VALIDATION_FAILED');
    }
    assert.equal((await one('select role from app.people where id = $1', [w.staffA.personId])).role, 'STAFF');
  });

  test('one active super administrator always remains, even when two demote each other at once', async () => {
    const A = await workspace('remains');
    const second = await member(A, 'SUPER_ADMIN');
    // Nobody can do it to themselves, and with two there is always another:
    // the guard is what settles a race. The first call holds the workspace's
    // lock until it commits; the second then finds itself the last.
    const first = await openCall(A.owner, 'set_role', [A.id, second.personId, 'STAFF']);
    assert.equal((await first.answer).role, 'STAFF');
    const racing = await openCall(second, 'set_role', [A.id, A.owner.personId, 'STAFF']);
    await untilBlocked('set_role');
    await first.commit();
    const lost = await racing.answer;
    await racing.commit();
    assert.equal(lost.code, 'LAST_SUPER_ADMIN');
    const left = await sql(
      `select id from app.people where workspace_id = $1 and role = 'SUPER_ADMIN' and is_active`, [A.id],
    );
    assert.deepEqual(left, [{ id: A.owner.personId }]);
  });
});

describe('deactivate_person and reactivate_person', () => {
  test('a deactivated person keeps their link but is let into nothing', async () => {
    const A = await workspace('deactivating');
    const person = await member(A, 'HR_ADMIN');
    const off = await ok(A.owner, 'deactivate_person', { ws: A.id, person_id: person.personId });
    assert.equal(off.isActive, false);
    assert.equal(off.isPending, false, 'deactivating does not unlink');
    assert.deepEqual((await lastAudit(A.id)).facts, { isActiveBefore: true, isActiveAfter: false });
    assert.equal((await lastAudit(A.id)).action, 'USER_DEACTIVATED');
    await refused(person, 'me', { ws: A.id }, 'NOT_FOUND');
    await refused(person, 'people', { ws: A.id }, 'NOT_FOUND');

    const rows = (await trail(A.id)).length;
    await ok(A.owner, 'deactivate_person', { ws: A.id, person_id: person.personId });
    assert.equal((await trail(A.id)).length, rows, 'again changes nothing');

    const on = await ok(A.owner, 'reactivate_person', { ws: A.id, person_id: person.personId });
    assert.deepEqual(Object.keys(on).sort(), ['person', 'temporaryPassword']);
    assert.equal(on.temporaryPassword, null);
    assert.equal(on.person.isActive, true);
    assert.equal((await lastAudit(A.id)).action, 'USER_REACTIVATED');
    await ok(person, 'people', { ws: A.id });
    await ok(A.owner, 'reactivate_person', { ws: A.id, person_id: person.personId });
    assert.equal((await trail(A.id)).length, rows + 1, 'again changes nothing');
    await assertCounted(A.id);
  });

  test('never oneself, never beyond what the caller manages', async () => {
    await refused(w.superA, 'deactivate_person', { ws: w.A.id, person_id: w.superA.personId }, 'OWN_ACCOUNT');
    await refused(w.hrA, 'deactivate_person', { ws: w.A.id, person_id: w.hrA.personId }, 'OWN_ACCOUNT');
    await refused(w.hrA, 'deactivate_person', { ws: w.A.id, person_id: w.superA.personId }, 'ACCOUNT_NOT_MANAGEABLE');
    await refused(w.hrA, 'reactivate_person', { ws: w.A.id, person_id: w.superA.personId }, 'ACCOUNT_NOT_MANAGEABLE');
    await refused(w.managerA, 'deactivate_person', { ws: w.A.id, person_id: w.staffA.personId }, 'FORBIDDEN');
    await refused(w.staffA, 'reactivate_person', { ws: w.A.id, person_id: w.staffA.personId }, 'FORBIDDEN');
    await refused(w.hrA, 'deactivate_person', { ws: w.A.id, person_id: newId() }, 'NOT_FOUND');
  });

  test('two super administrators deactivating each other at once leave one', async () => {
    const A = await workspace('both');
    const second = await member(A, 'SUPER_ADMIN');
    const first = await openCall(A.owner, 'deactivate_person', [A.id, second.personId]);
    await first.answer;
    const racing = await openCall(second, 'deactivate_person', [A.id, A.owner.personId]);
    await untilBlocked('deactivate_person');
    await first.commit();
    const lost = await racing.answer;
    await racing.commit();
    assert.equal(lost.code, 'LAST_SUPER_ADMIN');
  });
});

describe('unlink_person', () => {
  test('parts the person from the account: pending again, the address can be corrected, another account accepts', async () => {
    const A = await workspace('unlinking');
    const person = await member(A, 'MANAGER');
    const unlinked = await ok(A.owner, 'unlink_person', { ws: A.id, person_id: person.personId });
    assert.equal(unlinked.isPending, true);
    assert.equal(unlinked.acceptedAt, null);
    assert.equal(unlinked.role, 'MANAGER');
    const audit = await lastAudit(A.id);
    assert.equal(audit.action, 'MEMBERSHIP_UNLINKED');
    assert.equal(audit.entity_id, person.personId);
    assert.equal(audit.actor_person_id, A.owner.personId);
    await refused(person, 'me', { ws: A.id }, 'NOT_FOUND');

    const next = address('replacement');
    await ok(A.owner, 'update_person', {
      ws: A.id, person_id: person.personId,
      body: JSON.stringify({ expectedUpdatedAt: unlinked.updatedAt, email: next }),
    });
    assert.deepEqual((await ok(person, 'session')).invitations, [], 'the earlier account is no longer invited');
    const other = await account({ email: next });
    await ok(other, 'accept_invitation', { invitation_id: person.personId });
    assert.equal((await ok(other, 'me', { ws: A.id })).role, 'MANAGER');
    await assertCounted(A.id);
  });

  test('unlinking a person who is pending changes nothing', async () => {
    const A = await workspace('pending');
    const person = await invite(A);
    const rows = (await trail(A.id)).length;
    const same = await ok(A.owner, 'unlink_person', { ws: A.id, person_id: person.id });
    assert.equal(same.updatedAt, person.updatedAt);
    assert.equal((await trail(A.id)).length, rows);
  });

  test('never oneself, never beyond what the caller manages', async () => {
    await refused(w.superA, 'unlink_person', { ws: w.A.id, person_id: w.superA.personId }, 'OWN_ACCOUNT');
    await refused(w.hrA, 'unlink_person', { ws: w.A.id, person_id: w.superA.personId }, 'ACCOUNT_NOT_MANAGEABLE');
    await refused(w.managerA, 'unlink_person', { ws: w.A.id, person_id: w.staffA.personId }, 'FORBIDDEN');
    await refused(w.hrA, 'unlink_person', { ws: w.A.id, person_id: newId() }, 'NOT_FOUND');
    await ok(w.staffA, 'me', { ws: w.A.id });
  });
});
