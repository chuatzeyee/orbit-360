// The organisation list, in an organisation of the three levels every one
// had before it could name its own: Divisions, Branches and Units.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, withPlan, withSettings } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused, trail } from './helpers/expect.ts';
import { newId } from './helpers/tokens.ts';
import { invite, placed, suite, threeLevels, world, workspace, type World, type Workspace } from './helpers/world.ts';

suite();

let w: World;
before(async () => {
  w = await world();
});

const add = async (ws: Workspace, body: Record<string, unknown>, who = ws.owner) =>
  ok(who, 'save_org_unit', { ws: ws.id, body: JSON.stringify(await placed(ws, body)) });
const division = (ws: Workspace, name: string, code = name) =>
  add(ws, { level: 'DIVISION', parentId: null, name, code });

describe('org_units', () => {
  test('the whole list in the order it is shown, with what holds each entry', async () => {
    const A = await workspace('list');
    const zeta = await division(A, 'Zeta', 'Z');
    const alpha = await division(A, 'alpha', 'A');
    const zetaWest = await add(A, { level: 'BRANCH', parentId: zeta.id, name: 'West', code: 'ZW' });
    const zetaEast = await add(A, { level: 'BRANCH', parentId: zeta.id, name: 'East', code: 'ZE' });
    const alphaMain = await add(A, { level: 'BRANCH', parentId: alpha.id, name: 'Main', code: 'AM' });
    const two = await add(A, { level: 'UNIT', parentId: zetaEast.id, name: 'Two', code: 'U2' });
    const one_ = await add(A, { level: 'UNIT', parentId: zetaEast.id, name: 'One', code: 'U1' });
    await invite(A, 'STAFF', { unitId: one_.id });
    await invite(A, 'STAFF', { unitId: zeta.id });

    const { items } = await ok(A.owner, 'org_units', { ws: A.id });
    assert.deepEqual(
      items.map((item: any) => item.name),
      ['alpha', 'Main', 'Zeta', 'East', 'One', 'Two', 'West'],
    );
    assert.deepEqual(Object.keys(items[0]).sort(), [
      'childCount', 'code', 'externalId', 'id', 'isActive', 'levelId', 'name',
      'parentId', 'peopleCount', 'updatedAt',
    ]);
    const by = Object.fromEntries(items.map((item: any) => [item.id, item]));
    assert.deepEqual(
      [by[zeta.id].peopleCount, by[zeta.id].childCount, by[zetaEast.id].peopleCount, by[zetaEast.id].childCount],
      [2, 2, 1, 2],
    );
    assert.deepEqual([by[one_.id].peopleCount, by[two.id].peopleCount, by[alphaMain.id].childCount], [1, 0, 0]);
    assert.equal(by[zetaWest.id].parentId, zeta.id);
    assert.equal(by[alpha.id].parentId, null);
  });

  test('is for administrators', async () => {
    await ok(w.hrA, 'org_units', { ws: w.A.id });
    for (const who of [w.managerA, w.staffA]) {
      await refused(who, 'org_units', { ws: w.A.id }, 'FORBIDDEN');
      await refused(who, 'save_org_unit', { ws: w.A.id, body: '{}' }, 'FORBIDDEN');
      await refused(who, 'update_org_unit', { ws: w.A.id, unit_id: newId(), body: '{}' }, 'FORBIDDEN');
      await refused(who, 'delete_org_unit', { ws: w.A.id, unit_id: newId() }, 'FORBIDDEN');
    }
  });
});

describe('save_org_unit', () => {
  test('adds an entry, charges it and records it', async () => {
    const A = await workspace('adding');
    const levels = await threeLevels(A);
    const usage = await one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id]);
    const made = await add(A, { level: 'DIVISION', parentId: null, name: '  People & Culture ', code: ' P&C ' });
    assert.equal(made.name, 'People & Culture');
    assert.equal(made.code, 'P&C');
    assert.equal(made.isActive, true);
    assert.equal(made.levelId, levels.DIVISION);
    const audit = await lastAudit(A.id);
    assert.equal(audit.action, 'ORG_UNIT_ADDED');
    assert.equal(audit.entity_type, 'ORG_UNIT');
    assert.equal(audit.entity_label, 'People & Culture (P&C)');
    assert.deepEqual(audit.facts, { level: 'Division', name: 'People & Culture', code: 'P&C' });
    const after_ = await one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id]);
    assert.equal(after_.used_bytes - usage.used_bytes, 550 + 350 + JSON.stringify(audit.facts).length + 5);
    await assertCounted(A.id);
  });

  test('refuses a body that breaks a rule, naming the field', async () => {
    const good = await placed(w.A, { level: 'DIVISION', parentId: null, name: 'Fine', code: 'FINE' });
    const bad: [Record<string, unknown>, string][] = [
      [{ levelId: 'TEAM' }, 'levelId'], [{ levelId: null }, 'levelId'], [{ levelId: newId() }, 'levelId'],
      [{ level: 'DIVISION' }, 'level'],
      [{ name: '' }, 'name'], [{ name: 'x'.repeat(101) }, 'name'], [{ name: 'two\nlines' }, 'name'],
      [{ code: '' }, 'code'], [{ code: 'x'.repeat(21) }, 'code'], [{ code: 'A B' }, 'code'],
      [{ code: 'A_B' }, 'code'], [{ parentId: 'x' }, 'parentId'],
      [{ isActive: true }, 'isActive'],
    ];
    for (const [change, path] of bad) {
      const details = await refused(
        w.hrA, 'save_org_unit', { ws: w.A.id, body: JSON.stringify({ ...good, ...change }) }, 'VALIDATION_FAILED',
      );
      assert.equal(details.fields[0].path, path, JSON.stringify(change));
    }
    await refused(w.hrA, 'save_org_unit', { ws: w.A.id, body: 'not json' }, 'VALIDATION_FAILED');
    await refused(w.hrA, 'save_org_unit', { ws: w.A.id, body: `{"name": "${'x'.repeat(2100)}"}` }, 'PAYLOAD_TOO_LARGE');
  });

  test('the parent is an active entry of the level above, in this workspace', async () => {
    const A = await workspace('parents');
    const B = await workspace('parents-other');
    const top = await division(A, 'Top');
    const branch = await add(A, { level: 'BRANCH', parentId: top.id, name: 'Branch', code: 'BR' });
    const foreign = await division(B, 'Foreign');
    const bad: Record<string, unknown>[] = [
      { level: 'DIVISION', parentId: top.id },
      { level: 'BRANCH', parentId: null },
      { level: 'BRANCH', parentId: branch.id },
      { level: 'BRANCH', parentId: foreign.id },
      { level: 'BRANCH', parentId: newId() },
      { level: 'UNIT', parentId: top.id },
      { level: 'UNIT', parentId: null },
    ];
    for (const change of bad) {
      const details = await refused(
        A.owner, 'save_org_unit',
        { ws: A.id, body: JSON.stringify(await placed(A, { name: 'Child', code: 'CH', ...change })) },
        'VALIDATION_FAILED',
      );
      assert.equal(details.fields[0].path, 'parentId', JSON.stringify(change));
    }
    await ok(A.owner, 'update_org_unit', {
      ws: A.id, unit_id: top.id, body: JSON.stringify({ name: 'Top', code: 'Top', isActive: false }),
    });
    await refused(
      A.owner, 'save_org_unit',
      { ws: A.id, body: JSON.stringify(await placed(A, { level: 'BRANCH', parentId: top.id, name: 'Late', code: 'LATE' })) },
      'VALIDATION_FAILED',
    );
  });

  test('a name is one entry\'s among its siblings, a code one entry\'s of its level', async () => {
    const A = await workspace('taken');
    const north = await division(A, 'North', 'N');
    const south = await division(A, 'South', 'S');
    await add(A, { level: 'BRANCH', parentId: north.id, name: 'Depot', code: 'ND' });
    const attempt = async (body: Record<string, unknown>) =>
      refused(A.owner, 'save_org_unit', { ws: A.id, body: JSON.stringify(await placed(A, body)) }, 'ORG_UNIT_TAKEN');
    assert.deepEqual(await attempt({ level: 'DIVISION', parentId: null, name: 'NORTH', code: 'X' }), { field: 'name' });
    assert.deepEqual(await attempt({ level: 'DIVISION', parentId: null, name: 'East', code: 'n' }), { field: 'code' });
    assert.deepEqual(await attempt({ level: 'BRANCH', parentId: north.id, name: 'depot', code: 'X' }), { field: 'name' });
    assert.deepEqual(await attempt({ level: 'BRANCH', parentId: south.id, name: 'Other', code: 'nd' }), { field: 'code' });
    // The same name under another parent, and the same code at another level, are free.
    await add(A, { level: 'BRANCH', parentId: south.id, name: 'Depot', code: 'SD' });
    await add(A, { level: 'BRANCH', parentId: south.id, name: 'Yard', code: 'N' });
  });

  test('stops at the plan\'s count of entries, and in read-only mode', async () => {
    const A = await workspace('ceiling');
    await withPlan({ max_org_units: 2 }, async () => {
      await division(A, 'One');
      await division(A, 'Two');
      const details = await refused(
        A.owner, 'save_org_unit',
        { ws: A.id, body: JSON.stringify(await placed(A, { level: 'DIVISION', parentId: null, name: 'Three', code: 'Three' })) },
        'QUOTA_EXCEEDED',
      );
      assert.deepEqual(details, { limit: 'orgUnits', held: 2, most: 2 });
    });
    await withSettings({ read_only: true }, async () => {
      await refused(
        A.owner, 'save_org_unit',
        { ws: A.id, body: JSON.stringify(await placed(A, { level: 'DIVISION', parentId: null, name: 'Three', code: 'Three' })) },
        'SERVICE_UNAVAILABLE',
      );
    });
  });
});

describe('update_org_unit', () => {
  const change = (ws: Workspace, id: string, body: Record<string, unknown>, who = ws.owner) =>
    ({ ws: ws.id, unit_id: id, body: JSON.stringify(body) });

  test('renames, recodes, retires and restores; only what differs is recorded', async () => {
    const A = await workspace('changing');
    const made = await division(A, 'Sales', 'SAL');
    const renamed = await ok(A.owner, 'update_org_unit', change(A, made.id, { name: 'Revenue', code: 'SAL', isActive: true }));
    assert.equal(renamed.name, 'Revenue');
    assert.ok(renamed.updatedAt > made.updatedAt);
    assert.deepEqual((await lastAudit(A.id)).facts, { level: 'Division', nameBefore: 'Sales', nameAfter: 'Revenue' });
    assert.equal((await lastAudit(A.id)).action, 'ORG_UNIT_CHANGED');

    const retired = await ok(A.owner, 'update_org_unit', change(A, made.id, { name: 'Revenue', code: 'REV', isActive: false }));
    assert.equal(retired.isActive, false);
    assert.deepEqual((await lastAudit(A.id)).facts, {
      level: 'Division', codeBefore: 'SAL', codeAfter: 'REV', isActiveBefore: true, isActiveAfter: false,
    });

    const rows = (await trail(A.id)).length;
    const same = await ok(A.owner, 'update_org_unit', change(A, made.id, { name: 'Revenue', code: 'REV', isActive: false }));
    assert.equal(same.updatedAt, retired.updatedAt);
    assert.equal((await trail(A.id)).length, rows, 'a save that changes nothing writes nothing');
    await assertCounted(A.id);
  });

  test('every field is sent, and none other', async () => {
    const A = await workspace('fields');
    const made = await division(A, 'Sales', 'SAL');
    const bad: [Record<string, unknown>, string][] = [
      [{ name: 'Sales', code: 'SAL' }, 'isActive'],
      [{ name: 'Sales', isActive: true }, 'code'],
      [{ code: 'SAL', isActive: true }, 'name'],
      [{ name: 'Sales', code: 'SAL', isActive: 'yes' }, 'isActive'],
      [{ name: 'Sales', code: 'SAL', isActive: true, level: 'UNIT' }, 'level'],
      [{ name: 'Sales', code: 'SAL', isActive: true, parentId: null }, 'parentId'],
    ];
    for (const [body, path] of bad) {
      const details = await refused(A.owner, 'update_org_unit', change(A, made.id, body), 'VALIDATION_FAILED');
      assert.equal(details.fields[0].path, path);
    }
  });

  test('cannot take a sibling\'s name or a code of its level; another workspace\'s entry is not found', async () => {
    const A = await workspace('clash');
    const B = await workspace('clash-other');
    const north = await division(A, 'North', 'N');
    await division(A, 'South', 'S');
    const foreign = await division(B, 'Foreign', 'F');
    assert.deepEqual(
      await refused(A.owner, 'update_org_unit', change(A, north.id, { name: 'south', code: 'N', isActive: true }), 'ORG_UNIT_TAKEN'),
      { field: 'name' },
    );
    assert.deepEqual(
      await refused(A.owner, 'update_org_unit', change(A, north.id, { name: 'North', code: 's', isActive: true }), 'ORG_UNIT_TAKEN'),
      { field: 'code' },
    );
    // Its own name in another case is no clash.
    await ok(A.owner, 'update_org_unit', change(A, north.id, { name: 'NORTH', code: 'n', isActive: true }));
    for (const id of [foreign.id, newId()]) {
      await refused(A.owner, 'update_org_unit', change(A, id, { name: 'Mine', code: 'M', isActive: true }), 'NOT_FOUND');
    }
    const untouched = await ok(B.owner, 'org_units', { ws: B.id });
    assert.equal(untouched.items[0].name, 'Foreign');
  });
});

describe('delete_org_unit', () => {
  test('removes an entry nobody uses, and gives its bytes back', async () => {
    const A = await workspace('removing');
    const made = await division(A, 'Short Lived', 'SL');
    const usage = await one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id]);
    assert.equal(await ok(A.owner, 'delete_org_unit', { ws: A.id, unit_id: made.id }), null);
    assert.deepEqual((await ok(A.owner, 'org_units', { ws: A.id })).items, []);
    const audit = await lastAudit(A.id);
    assert.equal(audit.action, 'ORG_UNIT_REMOVED');
    assert.equal(audit.entity_label, 'Short Lived (SL)');
    assert.deepEqual(audit.facts, { level: 'Division', name: 'Short Lived', code: 'SL' });
    const after_ = await one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id]);
    assert.equal(after_.used_bytes - usage.used_bytes, -550 + 350 + JSON.stringify(audit.facts).length + 5);
    await refused(A.owner, 'delete_org_unit', { ws: A.id, unit_id: made.id }, 'NOT_FOUND');
    await assertCounted(A.id);
  });

  test('is refused while people hold it or entries sit below it', async () => {
    const A = await workspace('in-use');
    const top = await division(A, 'Top');
    const branch = await add(A, { level: 'BRANCH', parentId: top.id, name: 'Branch', code: 'BR' });
    await refused(A.owner, 'delete_org_unit', { ws: A.id, unit_id: top.id }, 'ORG_UNIT_IN_USE');
    const person = await invite(A, 'STAFF', { unitId: branch.id });
    await refused(A.owner, 'delete_org_unit', { ws: A.id, unit_id: branch.id }, 'ORG_UNIT_IN_USE');
    await ok(A.owner, 'update_person', {
      ws: A.id, person_id: person.id,
      body: JSON.stringify({ expectedUpdatedAt: person.updatedAt, unitId: null }),
    });
    await ok(A.owner, 'delete_org_unit', { ws: A.id, unit_id: branch.id });
    await ok(A.owner, 'delete_org_unit', { ws: A.id, unit_id: top.id });
  });

  test('another workspace\'s entry is not found, and stays', async () => {
    const B = await workspace('other');
    const foreign = await division(B, 'Foreign');
    await refused(w.superA, 'delete_org_unit', { ws: w.A.id, unit_id: foreign.id }, 'NOT_FOUND');
    assert.equal((await ok(B.owner, 'org_units', { ws: B.id })).items.length, 1);
  });
});
