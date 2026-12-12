// The reporting line and a person's place in the organisation.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ok, refused, lastAudit } from './helpers/expect.ts';
import { newId } from './helpers/tokens.ts';
import { invite, personBody, placed, suite, workspace, type Workspace } from './helpers/world.ts';

suite();

const save = (ws: Workspace, person: any, body: Record<string, unknown>) => ({
  ws: ws.id,
  person_id: person.id,
  body: JSON.stringify({ expectedUpdatedAt: person.updatedAt, ...body }),
});

const unit = async (ws: Workspace, level: string, name: string, parentId: string | null = null) =>
  ok(ws.owner, 'save_org_unit', {
    ws: ws.id,
    body: JSON.stringify(await placed(ws, { level, parentId, name, code: name.replace(/\s+/g, '-').slice(0, 20) })),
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
  test('one entry at any level, read with those above it from the top down', async () => {
    const A = await workspace('place');
    const division = await unit(A, 'DIVISION', 'Operations');
    const branch = await unit(A, 'BRANCH', 'Fleet', division.id);
    const team = await unit(A, 'UNIT', 'Night Shift', branch.id);
    const person = await invite(A, 'STAFF', { unitId: team.id });
    // Beside the name: the Division. On the person: the whole path.
    assert.equal(person.unit.name, 'Operations');
    assert.deepEqual(person.place.map((entry: any) => entry.name), ['Operations', 'Fleet', 'Night Shift']);
    assert.deepEqual(
      person.place.map((entry: any) => entry.levelId),
      [division.levelId, branch.levelId, team.levelId],
    );
    assert.equal((await lastAudit(A.id)).facts.unit, 'Night Shift (Night-Shift)');

    const raised = await ok(A.owner, 'update_person', save(A, person, { unitId: division.id }));
    assert.deepEqual(raised.place.map((entry: any) => entry.name), ['Operations']);
    assert.deepEqual((await lastAudit(A.id)).facts, {
      unitBefore: 'Night Shift (Night-Shift)', unitAfter: 'Operations',
    });
    // Somebody in a Branch alone: any level may be held.
    const middle = await ok(A.owner, 'update_person', save(A, raised, { unitId: branch.id }));
    assert.deepEqual(middle.place.map((entry: any) => entry.name), ['Operations', 'Fleet']);
    assert.equal(middle.unit.name, 'Operations');
    const cleared = await ok(A.owner, 'update_person', save(A, middle, { unitId: null }));
    assert.deepEqual([cleared.place, cleared.unit], [[], null]);
    assert.deepEqual((await lastAudit(A.id)).facts, { unitBefore: 'Fleet' });
    // A save that leaves the place out leaves the place alone.
    const back = await ok(A.owner, 'update_person', save(A, cleared, { unitId: team.id }));
    const renamed = await ok(A.owner, 'update_person', save(A, back, { displayName: 'Renamed Only' }));
    assert.equal(renamed.place.length, 3);
  });

  test('is refused when the entry is not of this organisation, naming the field', async () => {
    const A = await workspace('place-bad');
    const B = await workspace('place-other');
    await unit(A, 'DIVISION', 'North');
    const foreign = await unit(B, 'DIVISION', 'Elsewhere');
    const person = await invite(A);
    for (const place of [{ unitId: foreign.id }, { unitId: newId() }]) {
      const details = await refused(A.owner, 'update_person', save(A, person, place), 'PERSON_ORG_NOT_VALID');
      assert.deepEqual(details, { field: 'unitId' }, JSON.stringify(place));
      const created = await refused(
        A.owner, 'create_person',
        { ws: A.id, body: JSON.stringify(personBody('STAFF', place)) },
        'PERSON_ORG_NOT_VALID',
      );
      assert.deepEqual(created, { field: 'unitId' });
    }
    // The three identifiers of before are no longer fields.
    for (const old of ['divisionId', 'branchId']) {
      const gone = await refused(A.owner, 'update_person', save(A, person, { [old]: null }), 'VALIDATION_FAILED');
      assert.equal(gone.fields[0].path, old);
    }
  });

  test('a retired entry is kept by those who hold it and offered for no new choice', async () => {
    const A = await workspace('retired');
    const division = await unit(A, 'DIVISION', 'Legacy');
    const other = await unit(A, 'DIVISION', 'Current');
    const holder = await invite(A, 'STAFF', { unitId: division.id });
    await ok(A.owner, 'update_org_unit', {
      ws: A.id, unit_id: division.id, body: JSON.stringify({ name: 'Legacy', code: 'Legacy', isActive: false }),
    });
    const newcomer = await invite(A);
    const details = await refused(
      A.owner, 'update_person', save(A, newcomer, { unitId: division.id }), 'PERSON_ORG_NOT_VALID',
    );
    assert.deepEqual(details, { field: 'unitId' });
    // The holder can be saved with it, and can leave it, but not come back.
    const kept = await ok(A.owner, 'update_person', save(A, holder, { displayName: 'Still Here', unitId: division.id }));
    assert.equal(kept.unit.isActive, false);
    const moved = await ok(A.owner, 'update_person', save(A, kept, { unitId: other.id }));
    await refused(A.owner, 'update_person', save(A, moved, { unitId: division.id }), 'PERSON_ORG_NOT_VALID');
  });
});
