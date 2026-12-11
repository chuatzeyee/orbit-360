// Runs: creating, listing, reading, deleting, the report template binding,
// reviewees and assignments while a draft, and the checks of the tables.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { failure, one, sql, withPlan } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused } from './helpers/expect.ts';
import { publishedTemplate, STANDARD_VERSION_ID } from './helpers/designs.ts';
import { cycleBody, publish, scene, type Published, type Scene } from './helpers/domain.ts';
import { newId } from './helpers/tokens.ts';
import { invite, member, suite, workspace, type Workspace } from './helpers/world.ts';

suite();

let A: Workspace;
let v: Published;
before(async () => {
  A = await workspace('cycles');
  v = await publish(A);
});

const create = (ws: Workspace, body: any, who = ws.owner) =>
  ok(who, 'create_cycle', { ws: ws.id, body: JSON.stringify(body) });
const used = async (ws: string) =>
  (await one('select used_bytes from app.workspace_usage where workspace_id = $1', [ws])).used_bytes;

describe('create_cycle', () => {
  test('makes a draft with its groups, bound to the Reel, charged and recorded', async () => {
    const before_ = await used(A.id);
    const made = await create(A, cycleBody(v.versionId, { name: '  Spring review ', description: 'First run.', minimum: 4 }));
    assert.equal(made.name, 'Spring review');
    assert.equal(made.status, 'DRAFT');
    assert.equal(made.surveyVersion.id, v.versionId);
    assert.deepEqual(made.raterGroups, [
      { raterGroupType: 'SELF', isAnonymous: false, minimum: null, assignmentCount: 0 },
      { raterGroupType: 'MANAGER', isAnonymous: false, minimum: null, assignmentCount: 0 },
      { raterGroupType: 'PEER', isAnonymous: true, minimum: 4, assignmentCount: 0 },
    ]);
    assert.deepEqual([made.minimum, made.rateeCount, made.assignmentCount, made.resultsStatus, made.resultsReleased], [4, 0, 0, null, false]);
    assert.equal(made.createdBy.id, A.owner.personId);
    const template = await ok(A.owner, 'cycle_template', { ws: A.id, cycle_id: made.id });
    assert.deepEqual([template.template.name, template.template.isStandard, template.isFrozen], ['Reel', false, false]);
    const audit = await lastAudit(A.id);
    assert.equal(audit.action, 'CYCLE_CREATED');
    assert.equal((await used(A.id)) - before_, 1200 + 'First run.'.length + 3 * 150 + 350 + JSON.stringify(audit.facts).length + [...JSON.stringify(audit.facts)].filter((c) => c === ',' || c === ':').length);
    await assertCounted(A.id);
    const list = await ok(A.owner, 'cycles', { ws: A.id, filter: JSON.stringify({ search: 'spring' }) });
    assert.deepEqual(list.items.map((item: any) => item.id), [made.id]);
    assert.equal(list.total, 1);
    assert.equal((await ok(A.owner, 'cycles', { ws: A.id, filter: '{"status":"ACTIVE"}' })).total, 0);
    await ok(A.owner, 'delete_cycle', { ws: A.id, cycle_id: made.id, confirm_name: 'Spring review' });
  });

  test('refuses a body that breaks a rule', async () => {
    const good = cycleBody(v.versionId);
    const bad: [Record<string, unknown>, string][] = [
      [{ name: '' }, 'name'], [{ name: 'x'.repeat(501) }, 'name'], [{ description: 'x'.repeat(2001) }, 'description'],
      [{ startDate: '2026-13-01' }, 'startDate'], [{ startDate: 'tomorrow' }, 'startDate'],
      [{ startDate: '2027-02-01', endDate: '2027-01-31' }, 'endDate'],
      [{ raterGroups: [] }, 'raterGroups'], [{ raterGroups: ['PEER', 'PEER'] }, 'raterGroups'],
      [{ raterGroups: ['FRIEND'] }, 'raterGroups'], [{ raterGroups: 'PEER' }, 'raterGroups'],
      [{ minimum: 2 }, 'minimum'], [{ minimum: 11 }, 'minimum'], [{ minimum: 3.5 }, 'minimum'],
      [{ surveyVersionId: null }, 'surveyVersionId'], [{ surveyVersionId: 'x' }, 'surveyVersionId'],
      [{ colour: 'red' }, 'colour'],
    ];
    for (const [change, path] of bad) {
      const details = await refused(A.owner, 'create_cycle', { ws: A.id, body: JSON.stringify({ ...good, ...change }) }, 'VALIDATION_FAILED');
      assert.equal(details.fields[0].path, path);
    }
  });

  test('refuses a version that is unknown, another workspace\'s or withdrawn, a name taken, and a third open run', async () => {
    const W = await workspace('cycles-limits');
    const own = await publish(W);
    for (const id of [newId(), v.versionId]) {
      const details = await refused(W.owner, 'create_cycle', { ws: W.id, body: JSON.stringify(cycleBody(id)) }, 'CYCLE_SURVEY_VERSION_NOT_AVAILABLE');
      assert.deepEqual(details, { reason: 'NOT_FOUND' });
    }
    const withdrawn = await publish(W);
    await sql('update app.survey_versions set withdrawn_at = now(), withdrawn_by = $2 where id = $1', [withdrawn.versionId, W.owner.personId]);
    const gone = await refused(W.owner, 'create_cycle', { ws: W.id, body: JSON.stringify(cycleBody(withdrawn.versionId)) }, 'CYCLE_SURVEY_VERSION_NOT_AVAILABLE');
    assert.deepEqual(gone, { reason: 'VERSION_WITHDRAWN' });
    await create(W, cycleBody(own.versionId, { name: 'Taken' }));
    await refused(W.owner, 'create_cycle', { ws: W.id, body: JSON.stringify(cycleBody(own.versionId, { name: 'TAKEN' })) }, 'CYCLE_NAME_TAKEN');
    await create(W, cycleBody(own.versionId));
    const open = await refused(W.owner, 'create_cycle', { ws: W.id, body: JSON.stringify(cycleBody(own.versionId)) }, 'QUOTA_EXCEEDED');
    assert.deepEqual(open, { limit: 'openCycles', held: 2, most: 2 });
    await withPlan({ max_cycles: 2 }, async () => {
      const kept = await refused(W.owner, 'create_cycle', { ws: W.id, body: JSON.stringify(cycleBody(own.versionId)) }, 'QUOTA_EXCEEDED');
      assert.equal(kept.limit, 'cycles');
    });
    await assertCounted(W.id);
  });

  test('is for administrators; deleting is for super administrators', async () => {
    const W = await workspace('cycles-roles');
    const own = await publish(W);
    const hr = await member(W, 'HR_ADMIN');
    const staff = await member(W, 'STAFF');
    const made = await create(W, cycleBody(own.versionId, { name: 'By HR' }), hr);
    for (const name of ['cycle', 'cycle_ratees', 'cycle_readiness', 'cycle_completion', 'generation_inputs', 'cycle_template', 'close_cycle']) {
      await refused(staff, name, { ws: W.id, cycle_id: made.id }, 'FORBIDDEN');
    }
    await refused(staff, 'admin_home', { ws: W.id }, 'FORBIDDEN');
    await refused(hr, 'delete_cycle', { ws: W.id, cycle_id: made.id, confirm_name: 'By HR' }, 'FORBIDDEN');
    await refused(W.owner, 'delete_cycle', { ws: W.id, cycle_id: made.id, confirm_name: 'by hr' }, 'VALIDATION_FAILED');
    await refused(W.owner, 'delete_cycle', { ws: W.id, cycle_id: newId(), confirm_name: 'By HR' }, 'NOT_FOUND');
  });
});

describe('reviewees and assignments of a draft', () => {
  let s: Scene;
  let extra: any;
  before(async () => {
    s = await scene({ label: 'draft', until: 'DRAFT' });
    extra = await member(s.ws, 'STAFF', { managerId: s.ratee.personId });
  });
  const add = (rows: any[]) => ({ ws: s.ws.id, cycle_id: s.cycleId, assignment_rows: JSON.stringify(rows) });
  const row = (raterId: any, rateeId: any, raterGroupType: string) => ({ raterId, rateeId, raterGroupType });

  test('the scene: one reviewee, five assignments, counted', async () => {
    const detail = await ok(s.owner, 'cycle', { ws: s.ws.id, cycle_id: s.cycleId });
    assert.deepEqual([detail.rateeCount, detail.assignmentCount, detail.rateesWithoutAssignmentsCount], [1, 5, 0]);
    const ratees = await ok(s.owner, 'cycle_ratees', { ws: s.ws.id, cycle_id: s.cycleId });
    assert.equal(ratees.items[0].ratee.id, s.ratee.personId);
    assert.equal(ratees.items[0].manager.id, s.boss.personId);
    assert.deepEqual(ratees.items[0].groups.map((g: any) => [g.raterGroupType, g.assignedCount, g.cannotReachMinimum]), [['SELF', 1, false], ['MANAGER', 1, false], ['PEER', 3, false]]);
    const list = await ok(s.owner, 'cycle_assignments', { ws: s.ws.id, cycle_id: s.cycleId, filter: '{"raterGroupType":"PEER","pageSize":2}' });
    assert.deepEqual([list.total, list.items.length], [3, 2]);
    assert.deepEqual(Object.keys(list.items[0]).sort(), ['id', 'raterGroupType', 'ratee', 'rater', 'status'].sort());
    const inputs = await ok(s.owner, 'generation_inputs', { ws: s.ws.id, cycle_id: s.cycleId });
    assert.deepEqual(inputs.rateeIds, [s.ratee.personId]);
    assert.equal(inputs.assignments.length, 5);
    assert.equal(inputs.people.find((p: any) => p.id === s.ratee.personId).managerId, s.boss.personId);
    await assertCounted(s.ws.id);
  });

  test('each row of add_assignments is checked, and a refused call adds nothing', async () => {
    const R = s.ratee.personId;
    const [p0] = s.peers;
    const pending = await invite(s.ws, 'STAFF');
    const off = await invite(s.ws, 'STAFF');
    await ok(s.owner, 'deactivate_person', { ws: s.ws.id, person_id: off.id });
    const cases: [any[], string, (d: any) => void][] = [
      [[row(newId(), R, 'PEER')], 'CYCLE_PERSON_NOT_AVAILABLE', (d) => assert.equal(d.notFoundUserIds.length, 1)],
      [[row(off.id, R, 'PEER')], 'CYCLE_PERSON_NOT_AVAILABLE', (d) => assert.deepEqual(d.deactivatedUserIds, [off.id])],
      [[row(p0.personId, p0.personId, 'SELF')], 'ASSIGNMENT_RATEE_NOT_IN_CYCLE', () => undefined],
      [[row(pending.id, R, 'DIRECT_REPORT')], 'ASSIGNMENT_RATER_GROUP_NOT_IN_USE', () => undefined],
      [[row(pending.id, R, 'SELF')], 'ASSIGNMENT_SELF_RULE_BROKEN', () => undefined],
      [[row(R, R, 'PEER')], 'ASSIGNMENT_SELF_RULE_BROKEN', () => undefined],
      [[row(pending.id, R, 'MANAGER')], 'ASSIGNMENT_RELATIONSHIP_NOT_HELD', (d) => assert.equal(d.recordedRaterGroupType, null)],
      [[row(extra.personId, R, 'MANAGER')], 'ASSIGNMENT_RELATIONSHIP_NOT_HELD', (d) => assert.equal(d.recordedRaterGroupType, 'DIRECT_REPORT')],
      [[row(p0.personId, R, 'PEER')], 'ASSIGNMENT_ALREADY_EXISTS', (d) => assert.deepEqual([d.assignmentId, d.raterGroupType], [s.assignment.peer0, 'PEER'])],
      [[row(pending.id, R, 'PEER'), row(pending.id, R, 'PEER')], 'ASSIGNMENT_ALREADY_EXISTS', (d) => assert.equal(d.row, 1)],
    ];
    const before_ = await used(s.ws.id);
    for (const [rows, code, check] of cases) {
      check(await refused(s.owner, 'add_assignments', add(rows), code));
    }
    for (const rows of [[], [{ raterId: R }], [row('x', R, 'PEER')], [row(R, R, 'FRIEND')], [{ ...row(R, R, 'SELF'), note: 1 }]]) {
      await refused(s.owner, 'add_assignments', add(rows), 'VALIDATION_FAILED');
    }
    await refused(s.owner, 'add_assignments', { ...add([]), assignment_rows: 'nope' }, 'VALIDATION_FAILED');
    assert.equal(await used(s.ws.id), before_);
    assert.equal((await ok(s.owner, 'cycle', { ws: s.ws.id, cycle_id: s.cycleId })).assignmentCount, 5);
    // A pending person can be assigned: a run is set up before people accept.
    const one_ = await ok(s.owner, 'add_assignments', add([row(pending.id, R, 'PEER')]));
    assert.equal(one_.addedCount, 1);
    assert.equal((await lastAudit(s.ws.id)).action, 'ASSIGNMENT_ADDED');
    await ok(s.owner, 'remove_assignment', { ws: s.ws.id, cycle_id: s.cycleId, assignment_id: one_.assignmentIds[0] });
    assert.equal((await lastAudit(s.ws.id)).action, 'ASSIGNMENT_REMOVED');
    await refused(s.owner, 'remove_assignment', { ws: s.ws.id, cycle_id: s.cycleId, assignment_id: one_.assignmentIds[0] }, 'NOT_FOUND');
    await assertCounted(s.ws.id);
  });

  test('set_cycle_ratees sets the whole list: who leaves takes their assignments along', async () => {
    const W = await scene({ label: 'ratees', until: 'DRAFT' });
    const set = (people: any) => ({ ws: W.ws.id, cycle_id: W.cycleId, people: JSON.stringify(people) });
    const grown = await ok(W.owner, 'set_cycle_ratees', set([W.ratee.personId, W.boss.personId, W.boss.personId]));
    assert.deepEqual(grown, { addedCount: 1, removedCount: 0, removedAssignmentCount: 0, rateeCount: 2 });
    assert.deepEqual((await lastAudit(W.ws.id)).facts, { addedCount: 1, removedCount: 0, removedAssignmentCount: 0 });
    const unknown = await refused(W.owner, 'set_cycle_ratees', set([W.ratee.personId, newId(), A.owner.personId]), 'CYCLE_PERSON_NOT_AVAILABLE');
    assert.equal(unknown.notFoundUserIds.length, 2, 'a person of another workspace is as unknown as an invented one');
    for (const people of ['x', {}, [1], ['x']]) {
      await refused(W.owner, 'set_cycle_ratees', set(people), 'VALIDATION_FAILED');
    }
    await withPlan({ max_ratees: 1 }, async () => {
      const details = await refused(W.owner, 'set_cycle_ratees', set([W.ratee.personId, W.boss.personId]), 'QUOTA_EXCEEDED');
      assert.equal(details.limit, 'ratees');
    });
    const shrunk = await ok(W.owner, 'set_cycle_ratees', set([W.boss.personId]));
    assert.deepEqual(shrunk, { addedCount: 0, removedCount: 1, removedAssignmentCount: 5, rateeCount: 1 });
    assert.equal((await sql('select 1 from app.assignments where cycle_id = $1', [W.cycleId])).length, 0);
    assert.equal((await ok(W.owner, 'set_cycle_ratees', set([W.boss.personId]))).addedCount, 0);
    await assertCounted(W.ws.id);
  });

  test('the template can be rebound while a draft, to the standard or the workspace\'s own, never another\'s', async () => {
    const own = await publishedTemplate(s.ws, 'Own');
    const theirs = await publishedTemplate(A, 'Theirs');
    const bound = await ok(s.owner, 'bind_template', { ws: s.ws.id, cycle_id: s.cycleId, version_id: own.versionId });
    assert.equal(bound.template.id, own.id);
    assert.equal((await lastAudit(s.ws.id)).action, 'CYCLE_REPORT_TEMPLATE_CHANGED');
    const standard = await ok(s.owner, 'bind_template', { ws: s.ws.id, cycle_id: s.cycleId, version_id: STANDARD_VERSION_ID });
    assert.deepEqual([standard.template.isStandard, standard.bound.schemaVersion], [true, 1]);
    const other = await refused(s.owner, 'bind_template', { ws: s.ws.id, cycle_id: s.cycleId, version_id: theirs.versionId }, 'NOT_FOUND');
    const none = await refused(s.owner, 'bind_template', { ws: s.ws.id, cycle_id: s.cycleId, version_id: newId() }, 'NOT_FOUND');
    assert.deepEqual(other, none);
    const forced = await failure('update app.cycles set report_template_version_id = $2 where id = $1', [s.cycleId, theirs.versionId]);
    assert.equal(forced?.code, 'ORBCY', 'the table refuses it even if a function were wrong');
  });
});

describe('the checks of the tables', () => {
  test('an anonymous group never has a minimum under three; the named groups never have one', async () => {
    const s = await scene({ label: 'checks', until: 'DRAFT' });
    const group = (type: string, anonymous: boolean, minimum: number | null) => failure(
      `insert into app.cycle_rater_groups (cycle_id, group_type, workspace_id, is_anonymous, min_responses)
       values ($1, $2, $3, $4, $5)`, [s.cycleId, type, s.ws.id, anonymous, minimum],
    );
    assert.equal((await group('DIRECT_REPORT', true, 2))?.code, '23514');
    assert.equal((await group('DIRECT_REPORT', true, null))?.code, '23514');
    assert.equal((await group('DIRECT_REPORT', false, null))?.code, '23514');
    assert.equal((await failure(`update app.cycle_rater_groups set min_responses = 2 where cycle_id = $1 and group_type = 'PEER'`, [s.cycleId]))?.code, '23514');
    assert.equal((await failure(`update app.cycle_rater_groups set min_responses = 0 where cycle_id = $1 and group_type = 'PEER'`, [s.cycleId]))?.code, '23514');
    assert.equal((await failure(`update app.cycle_rater_groups set is_anonymous = true, min_responses = 3 where cycle_id = $1 and group_type = 'SELF'`, [s.cycleId]))?.code, '23514');
    assert.equal((await failure(`update app.cycle_rater_groups set min_responses = 3 where cycle_id = $1 and group_type = 'MANAGER'`, [s.cycleId]))?.code, '23514');
    assert.equal(await group('DIRECT_REPORT', true, 3), null);
  });

  test('assignments, answers and the stamps of a run', async () => {
    const s = await scene({ label: 'checks2', until: 'DRAFT' });
    const a = s.assignment.peer0;
    const bad: [string, unknown[], string][] = [
      [`update app.assignments set rater_group_type = 'SELF' where id = $1`, [a], '23514'],
      [`update app.assignments set status = 'IN_PROGRESS' where id = $1`, [a], '23514'],
      [`update app.assignments set status = 'SUBMITTED', answerer_sub = 'x' where id = $1`, [a], '23514'],
      [`update app.assignments set submitted_at = now(), answerer_sub = 'x' where id = $1`, [a], '23514'],
      [`insert into app.responses (assignment_id, question_id, workspace_id, numeric_value) values ($1, 'q', $2, 3)`, [a, s.ws.id], 'ORBRS'],
      [`update app.cycles set status = 'ACTIVE' where id = $1`, [s.cycleId], '23514'],
      [`update app.cycles set reserved_bytes = 5 where id = $1`, [s.cycleId], '23514'],
      [`update app.cycles set results_released = true where id = $1`, [s.cycleId], '23514'],
      [`update app.cycles set results_status = 'COMPUTED' where id = $1`, [s.cycleId], '23514'],
      [`update app.cycles set end_date = start_date - 1 where id = $1`, [s.cycleId], '23514'],
      [`insert into app.assignments (workspace_id, cycle_id, rater_id, ratee_id, rater_group_type) values ($1, $2, $3, $3, 'SELF')`, [s.ws.id, s.cycleId, s.boss.personId], '23503'],
      [`insert into app.assignments (workspace_id, cycle_id, rater_id, ratee_id, rater_group_type) values ($1, $2, $3, $4, 'PEER')`, [s.ws.id, s.cycleId, A.owner.personId, s.ratee.personId], '23503'],
    ];
    for (const [statement, params, code] of bad) {
      assert.equal((await failure(statement, params))?.code, code, statement);
    }
    // Opened and the notice seen, so that the checks of the answer itself are what refuses below.
    await sql(`update app.assignments set answerer_sub = 'sub-one', notice_seen_at = now() where id = $1`, [a]);
    assert.equal((await failure(`update app.assignments set answerer_sub = 'sub-two' where id = $1`, [a]))?.code, 'ORBAS');
    assert.equal((await failure(`update app.assignments set answerer_sub = null where id = $1`, [a]))?.code, 'ORBAS');
    for (const values of [`null, null, null`, `3, 'both', null`, `null, 'text', '["x"]'`]) {
      const refusedRow = await failure(
        `insert into app.responses (assignment_id, question_id, workspace_id, numeric_value, text_value, selected_option_ids) values ($1, 'q', $2, ${values})`, [a, s.ws.id],
      );
      assert.equal(refusedRow?.code, '23514', values);
    }
    assert.equal((await failure(`insert into app.responses (assignment_id, question_id, workspace_id, text_value) values ($1, 'q', $2, repeat('x', 5001))`, [a, s.ws.id]))?.code, '23514');
  });
});
