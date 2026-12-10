// The reporting line and a person's place in the organisation.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ok, refused, lastAudit } from './helpers/expect.ts';
import { newId } from './helpers/tokens.ts';
import { invite, personBody, suite, workspace, type Workspace } from './helpers/world.ts';

suite();

const save = (ws: Workspace, person: any, body: Record<string, unknown>) => ({
  ws: ws.id,
  person_id: person.id,
  body: JSON.stringify({ expectedUpdatedAt: person.updatedAt, ...body }),
});

const unit = (ws: Workspace, level: string, name: string, parentId: string | null = null) =>
  ok(ws.owner, 'save_org_unit', {
    ws: ws.id,
    body: JSON.stringify({ level, parentId, name, code: name.replace(/\s+/g, '-').slice(0, 20) }),
  });

describe('the manager of a person', () => {
  test('is a person of the same workspace, shown on both ends of the line', async () => {
    const A = await workspace('line');
    const boss = await invite(A, 'MANAGER', { displayName: 'Boss' });
    const one = await invite(A, 'STAFF', { displayName: 'Report One', managerId: boss.id });
    const two = await invite(A, 'STAFF', { displayName: 'Another Report', managerId: boss.id });
    assert.equal(one.manager.id, boss.id);
    assert.equal(one.manager.displayName, 'Boss');
    assert.equal((await lastAudit(A.id)).facts.manager, boss.username);

    const detail = await ok(A.owner, 'person', { ws: A.id, person_id: boss.id });
    assert.equal(detail.directReportCount, 2);
    assert.deepEqual(
      detail.directReports.map((each: any) => each.displayName),
      ['Another Report', 'Report One'],
    );
    const reports = await ok(A.owner, 'people', {
      ws: A.id, filter: JSON.stringify({ managerId: boss.id }),
    });
    assert.deepEqual(reports.items.map((each: any) => each.id).sort(), [one.id, two.id].sort());
  });

  test('must exist in this workspace: one of another workspace is as unknown as a random identifier', async () => {
    const A = await workspace('line-a');
    const B = await workspace('line-b');
    const stranger = await invite(B);
    for (const managerId of [newId(), stranger.id, B.owner.personId]) {
      const details = await refused(
        A.owner, 'create_person',
        { ws: A.id, body: JSON.stringify(personBody('STAFF', { managerId })) },
        'VALIDATION_FAILED',
      );
      assert.equal(details.fields[0].path, 'managerId');
      const person = await invite(A);
      const again = await refused(A.owner, 'update_person', save(A, person, { managerId }), 'VALIDATION_FAILED');
      assert.equal(again.fields[0].path, 'managerId');
    }
  });

  test('must be active', async () => {
    const A = await workspace('line-active');
    const boss = await invite(A, 'MANAGER');
    await ok(A.owner, 'deactivate_person', { ws: A.id, person_id: boss.id });
    const details = await refused(
      A.owner, 'create_person',
      { ws: A.id, body: JSON.stringify(personBody('STAFF', { managerId: boss.id })) },
      'PERSON_MANAGER_NOT_ACTIVE',
    );
    assert.deepEqual(details, { field: 'managerId' });
    const person = await invite(A);
    await refused(A.owner, 'update_person', save(A, person, { managerId: boss.id }), 'PERSON_MANAGER_NOT_ACTIVE');
  });

  test('closes no loop: not oneself, and nobody who reports to them', async () => {
    const A = await workspace('loop');
    const top = await invite(A, 'MANAGER', { displayName: 'Top' });
    const middle = await invite(A, 'MANAGER', { displayName: 'Middle', managerId: top.id });
    const bottom = await invite(A, 'STAFF', { displayName: 'Bottom', managerId: middle.id });

    const self = await refused(A.owner, 'update_person', save(A, top, { managerId: top.id }), 'PERSON_MANAGER_LOOP');
    assert.deepEqual(self, { chain: ['Top'] });
    const far = await refused(A.owner, 'update_person', save(A, top, { managerId: bottom.id }), 'PERSON_MANAGER_LOOP');
    assert.deepEqual(far, { chain: ['Bottom', 'Middle', 'Top'] });
    const near = await refused(A.owner, 'update_person', save(A, top, { managerId: middle.id }), 'PERSON_MANAGER_LOOP');
    assert.deepEqual(near, { chain: ['Middle', 'Top'] });

    // Moving sideways is no loop, and the line can be cleared.
    const moved = await ok(A.owner, 'update_person', save(A, bottom, { managerId: top.id }));
    assert.equal(moved.manager.id, top.id);
    assert.deepEqual((await lastAudit(A.id)).facts, { managerBefore: middle.username, managerAfter: top.username });
    const cleared = await ok(A.owner, 'update_person', save(A, moved, { managerId: null }));
    assert.equal(cleared.manager, null);
    assert.deepEqual((await lastAudit(A.id)).facts, { managerBefore: top.username });
  });

  test('a line that needs attention: no manager, or a deactivated one', async () => {
    const A = await workspace('attention');
    const boss = await invite(A, 'MANAGER', { displayName: 'Boss' });
    const fine = await invite(A, 'STAFF', { displayName: 'Fine', managerId: boss.id });
    const lost = await invite(A, 'STAFF', { displayName: 'Lost' });
    const names = async (needs: boolean) =>
      (await ok(A.owner, 'people', {
        ws: A.id, filter: JSON.stringify({ reportingLineNeedsAttention: needs }),
      })).items.map((each: any) => each.id);
    assert.deepEqual(await names(false), [fine.id]);
    assert.ok((await names(true)).includes(lost.id) && (await names(true)).includes(boss.id));
    await ok(A.owner, 'deactivate_person', { ws: A.id, person_id: boss.id });
    assert.ok((await names(true)).includes(fine.id), 'a deactivated manager is kept and marked');
    const detail = await ok(A.owner, 'person', { ws: A.id, person_id: fine.id });
    assert.equal(detail.manager.isActive, false);
  });
});

describe('the place of a person', () => {
  test('a Division, a Branch within it and a Unit within that', async () => {
    const A = await workspace('place');
    const division = await unit(A, 'DIVISION', 'Operations');
    const branch = await unit(A, 'BRANCH', 'Fleet', division.id);
    const team = await unit(A, 'UNIT', 'Night Shift', branch.id);
    const person = await invite(A, 'STAFF', { divisionId: division.id, branchId: branch.id, unitId: team.id });
    assert.equal(person.division.name, 'Operations');
    assert.equal(person.branch.name, 'Fleet');
    assert.equal(person.unit.name, 'Night Shift');
    assert.deepEqual(
      [(await lastAudit(A.id)).facts.division, (await lastAudit(A.id)).facts.unit],
      ['Operations', 'Night Shift (Night-Shift)'],
    );

    const cleared = await ok(A.owner, 'update_person', save(A, person, { divisionId: division.id, branchId: null, unitId: null }));
    assert.equal(cleared.branch, null);
    assert.deepEqual((await lastAudit(A.id)).facts, { branchBefore: 'Fleet', unitBefore: 'Night Shift (Night-Shift)' });
  });

  test('is refused when it does not hold together, naming the field', async () => {
    const A = await workspace('place-bad');
    const B = await workspace('place-other');
    const division = await unit(A, 'DIVISION', 'North');
    const south = await unit(A, 'DIVISION', 'South');
    const branch = await unit(A, 'BRANCH', 'Depot', division.id);
    const team = await unit(A, 'UNIT', 'Crew', branch.id);
    const foreign = await unit(B, 'DIVISION', 'Elsewhere');
    const person = await invite(A);
    const bad: [Record<string, unknown>, string][] = [
      [{ divisionId: null, branchId: branch.id, unitId: null }, 'branchId'], // no Division
      [{ divisionId: division.id, branchId: null, unitId: team.id }, 'unitId'], // no Branch
      [{ divisionId: branch.id, branchId: null, unitId: null }, 'divisionId'], // not a Division
      [{ divisionId: south.id, branchId: branch.id, unitId: null }, 'branchId'], // not in that Division
      [{ divisionId: division.id, branchId: branch.id, unitId: division.id }, 'unitId'], // not a Unit
      [{ divisionId: foreign.id, branchId: null, unitId: null }, 'divisionId'], // another workspace's
      [{ divisionId: newId(), branchId: null, unitId: null }, 'divisionId'],
    ];
    for (const [place, field] of bad) {
      const details = await refused(A.owner, 'update_person', save(A, person, place), 'PERSON_ORG_NOT_VALID');
      assert.deepEqual(details, { field }, JSON.stringify(place));
      const created = await refused(
        A.owner, 'create_person',
        { ws: A.id, body: JSON.stringify(personBody('STAFF', place)) },
        'PERSON_ORG_NOT_VALID',
      );
      assert.deepEqual(created, { field });
    }
    // The place is sent whole or not at all.
    const partial = await refused(A.owner, 'update_person', save(A, person, { divisionId: division.id }), 'VALIDATION_FAILED');
    assert.equal(partial.fields[0].path, 'divisionId');
  });

  test('a retired entry is kept by those who hold it and offered for no new choice', async () => {
    const A = await workspace('retired');
    const division = await unit(A, 'DIVISION', 'Legacy');
    const other = await unit(A, 'DIVISION', 'Current');
    const holder = await invite(A, 'STAFF', { divisionId: division.id });
    await ok(A.owner, 'update_org_unit', {
      ws: A.id, unit_id: division.id, body: JSON.stringify({ name: 'Legacy', code: 'Legacy', isActive: false }),
    });
    const newcomer = await invite(A);
    const details = await refused(
      A.owner, 'update_person',
      save(A, newcomer, { divisionId: division.id, branchId: null, unitId: null }),
      'PERSON_ORG_NOT_VALID',
    );
    assert.deepEqual(details, { field: 'divisionId' });
    // The holder can be saved with it, and can leave it, but not come back.
    const kept = await ok(A.owner, 'update_person', save(A, holder, {
      displayName: 'Still Here', divisionId: division.id, branchId: null, unitId: null,
    }));
    assert.equal(kept.division.isActive, false);
    const moved = await ok(A.owner, 'update_person', save(A, kept, { divisionId: other.id, branchId: null, unitId: null }));
    await refused(
      A.owner, 'update_person',
      save(A, moved, { divisionId: division.id, branchId: null, unitId: null }),
      'PERSON_ORG_NOT_VALID',
    );
  });
});
