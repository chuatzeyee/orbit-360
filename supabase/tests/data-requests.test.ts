// A person's own data: asking the organisation for access or a correction,
// the administrators answering, and the copy a member takes of what Orbit
// holds about them.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { failure, one, sql, withPlan, withSettings, resetRates } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused, stopped } from './helpers/expect.ts';
import { review, scene, type Scene } from './helpers/domain.ts';
import { newId } from './helpers/tokens.ts';
import { member, suite, workspace } from './helpers/world.ts';

suite();

const ask = (ws: string, text = 'Please send me what you hold about me.', kind = 'ACCESS') =>
  ({ ws, body: JSON.stringify({ kind, text }) });
const today = async (offset = 0) => (await one(`select (app.today() + $1::int)::text as day`, [offset])).day;

describe('request_data', () => {
  test('a member asks; the request carries the day an answer is due, 30 days on', async () => {
    const A = await workspace('asks');
    const staff = await member(A, 'STAFF');
    const made = await ok(staff, 'request_data', ask(A.id, '  My job title is wrong.\nIt should say Analyst.  ', 'CORRECTION'));
    assert.deepEqual(Object.keys(made).sort(), ['closedAt', 'dueOn', 'id', 'keepUntil', 'kind', 'madeAt', 'outcomeNote', 'status', 'text']);
    assert.deepEqual(
      [made.kind, made.text, made.status, made.dueOn, made.closedAt, made.outcomeNote, made.keepUntil],
      ['CORRECTION', 'My job title is wrong.\nIt should say Analyst.', 'OPEN', await today(30), null, null, null],
    );
    const audit = await lastAudit(A.id);
    assert.deepEqual(
      [audit.action, audit.entity_type, audit.entity_id, audit.entity_label, audit.facts, audit.actor_person_id],
      ['DATA_REQUEST_MADE', 'DATA_REQUEST', made.id, 'CORRECTION', { kind: 'CORRECTION', dueOn: made.dueOn }, staff.personId],
    );
    assert.ok(!JSON.stringify(audit).includes('Analyst'), 'the trail does not repeat what was asked');
    assert.deepEqual((await ok(staff, 'my_data_requests', { ws: A.id })).items, [made]);
    assert.equal((await one('select requester_sub from app.data_requests where id = $1', [made.id])).requester_sub, staff.sub);
    await assertCounted(A.id);
  });

  test('what is wrong with a request is said by its field', async () => {
    const A = await workspace('asks-badly');
    const cases: [string, string][] = [
      ['{}', 'kind'],
      [JSON.stringify({ kind: 'ERASURE', text: 'x' }), 'kind'],
      [JSON.stringify({ kind: null, text: 'x' }), 'kind'],
      [JSON.stringify({ kind: 'ACCESS' }), 'text'],
      [JSON.stringify({ kind: 'ACCESS', text: ' \n\t ' }), 'text'],
      [JSON.stringify({ kind: 'ACCESS', text: 'x'.repeat(1001) }), 'text'],
      [JSON.stringify({ kind: 'ACCESS', text: 'bell\u0007' }), 'text'],
      [JSON.stringify({ kind: 'ACCESS', text: ['x'] }), 'text'],
      [JSON.stringify({ kind: 'ACCESS', text: 'x', personId: newId() }), 'personId'],
      [JSON.stringify({ kind: 'ACCESS', text: 'x', status: 'DONE' }), 'status'],
    ];
    for (const [body, path] of cases) {
      assert.equal((await refused(A.owner, 'request_data', { ws: A.id, body }, 'VALIDATION_FAILED')).fields[0].path, path, body.slice(0, 60));
    }
    await ok(A.owner, 'request_data', { ws: A.id, body: JSON.stringify({ kind: 'ACCESS', text: 'é'.repeat(1000) }) });
    assert.equal((await one('select count(*) as n from app.data_requests where workspace_id = $1', [A.id])).n, 1);
  });

  test('at most 3 open and 10 in 30 days, for each person', async () => {
    const A = await workspace('asks-often');
    const staff = await member(A, 'STAFF');
    const ids: string[] = [];
    for (let n = 0; n < 3; n += 1) {
      ids.push((await ok(staff, 'request_data', ask(A.id, `Request ${n}`))).id);
    }
    assert.deepEqual(await refused(staff, 'request_data', ask(A.id), 'QUOTA_EXCEEDED'), { limit: 'openDataRequests', held: 3, most: 3 });
    await ok(A.owner, 'request_data', ask(A.id, 'Another person is not held back by it.'));
    for (let n = 3; n < 10; n += 1) {
      await ok(A.owner, 'close_data_request', { ws: A.id, id: ids.shift(), body: '{"outcome":"DONE"}' });
      ids.push((await ok(staff, 'request_data', ask(A.id, `Request ${n}`))).id);
    }
    await ok(A.owner, 'close_data_request', { ws: A.id, id: ids.shift(), body: '{"outcome":"DONE"}' });
    assert.deepEqual(await refused(staff, 'request_data', ask(A.id), 'QUOTA_EXCEEDED'), { limit: 'dataRequests30Days', held: 10, most: 10 });
    // Thirty days on, the first are no longer counted.
    await sql(`update app.data_requests set made_at = made_at - interval '31 days' where workspace_id = $1 and person_id = $2 and status <> 'OPEN'`, [A.id, staff.personId]);
    await ok(staff, 'request_data', ask(A.id));
    await assertCounted(A.id);
  });

  test('a full organisation can still be asked: the request is never refused for storage', async () => {
    const A = await workspace('asks-full');
    await sql('update app.workspace_usage set used_bytes = 9000000 where workspace_id = $1', [A.id]);
    const made = await ok(A.owner, 'request_data', ask(A.id));
    await ok(A.owner, 'close_data_request', { ws: A.id, id: made.id, body: JSON.stringify({ outcome: 'REFUSED', note: 'x'.repeat(1000) }) });
    // Back to what the tables hold, so that no later test finds an organisation over its budget.
    await sql('select app.recount($1)', [A.id]);
    await assertCounted(A.id);
  });
});

describe('data_requests and close_data_request', () => {
  let s: Scene;
  let hr: any;
  before(async () => {
    s = await scene({ label: 'answers-asks', until: 'DRAFT' });
    hr = await member(s.ws, 'HR_ADMIN');
  });

  test('administrators see every request with who asked; a member sees their own and nobody else\'s', async () => {
    const first = await ok(s.peers[0], 'request_data', ask(s.ws.id, 'From the first peer.'));
    const second = await ok(s.peers[1], 'request_data', ask(s.ws.id, 'From the second peer.', 'CORRECTION'));
    await sql(`update app.data_requests set due_on = app.today() - 1 where id = $1`, [second.id]);
    const list = await ok(hr, 'data_requests', { ws: s.ws.id });
    assert.equal(list.total, 2);
    assert.deepEqual(list.items.map((item: any) => [item.id, item.person.id, item.overdue, item.closedBy]), [
      [second.id, s.peers[1].personId, true, null],
      [first.id, s.peers[0].personId, false, null],
    ], 'the soonest due on top');
    assert.equal(list.items[1].person.displayName, (await one('select display_name from app.people where id = $1', [s.peers[0].personId])).display_name);
    assert.deepEqual((await ok(s.peers[0], 'my_data_requests', { ws: s.ws.id })).items.map((item: any) => item.id), [first.id]);
    assert.deepEqual((await ok(s.ratee, 'my_data_requests', { ws: s.ws.id })).items, []);
    for (const who of [s.peers[0], s.boss]) {
      await refused(who, 'data_requests', { ws: s.ws.id }, 'FORBIDDEN');
      await refused(who, 'close_data_request', { ws: s.ws.id, id: second.id, body: '{"outcome":"DONE"}' }, 'FORBIDDEN');
    }
    const home = await ok(hr, 'admin_home', { ws: s.ws.id });
    assert.deepEqual([home.openDataRequests, home.overdueDataRequests], [2, 1]);
    assert.equal((await refused(hr, 'data_requests', { ws: s.ws.id, filter: '{"status":"DONE"}' }, 'VALIDATION_FAILED')).fields[0].path, 'status');
    assert.equal((await ok(hr, 'data_requests', { ws: s.ws.id, filter: '{"status":"CLOSED"}' })).total, 0);
    assert.equal((await ok(hr, 'data_requests', { ws: s.ws.id, filter: '{"status":"OPEN","pageSize":1}' })).items.length, 1);
  });

  test('closing: done, partly or refused; a refusal needs its reason and holds deletion for 30 days; once only', async () => {
    const open = (await ok(hr, 'data_requests', { ws: s.ws.id, filter: '{"status":"OPEN"}' })).items;
    const [overdue, other] = open;
    const none = await refused(hr, 'close_data_request', { ws: s.ws.id, id: newId(), body: '{"outcome":"DONE"}' }, 'NOT_FOUND');
    assert.equal(none, null);
    for (const [body, path] of [['{}', 'outcome'], ['{"outcome":"IGNORED"}', 'outcome'], ['{"outcome":"REFUSED"}', 'note'], ['{"outcome":"PARTLY","note":"  "}', 'note'],
      [JSON.stringify({ outcome: 'DONE', note: 'x'.repeat(1001) }), 'note'], ['{"outcome":"DONE","note":7}', 'note'], ['{"outcome":"DONE","keepUntil":"2000-01-01"}', 'keepUntil']]) {
      assert.equal((await refused(hr, 'close_data_request', { ws: s.ws.id, id: overdue.id, body }, 'VALIDATION_FAILED')).fields[0].path, path, body);
    }
    assert.equal((await ok(s.owner, 'data_protection', { ws: s.ws.id })).deletionHeld, true, 'an open request holds deletion');

    const done = await ok(hr, 'close_data_request', { ws: s.ws.id, id: overdue.id, body: '{"outcome":"DONE"}' });
    assert.deepEqual([done.status, done.outcomeNote, done.keepUntil, done.overdue, done.closedBy.id], ['DONE', null, null, false, hr.personId]);
    assert.deepEqual(await refused(hr, 'close_data_request', { ws: s.ws.id, id: overdue.id, body: '{"outcome":"REFUSED","note":"Changed my mind."}' }, 'CONFLICT'), { status: 'DONE' });

    const refusedOne = await ok(s.owner, 'close_data_request', {
      ws: s.ws.id, id: other.id, body: JSON.stringify({ outcome: 'REFUSED', note: 'It would name the people who reviewed you.' }),
    });
    assert.deepEqual([refusedOne.status, refusedOne.outcomeNote, refusedOne.keepUntil], ['REFUSED', 'It would name the people who reviewed you.', await today(30)]);
    const audit = await lastAudit(s.ws.id);
    assert.deepEqual([audit.action, audit.entity_id, audit.facts], ['DATA_REQUEST_CLOSED', other.id, { outcome: 'REFUSED', keepUntil: refusedOne.keepUntil }]);
    assert.ok(!JSON.stringify(audit).includes('reviewed you'));
    // The person reads the answer; deletion is held though nothing is open.
    const mine = (await ok(s.peers[0], 'my_data_requests', { ws: s.ws.id })).items[0];
    assert.deepEqual([mine.status, mine.outcomeNote, mine.keepUntil], ['REFUSED', 'It would name the people who reviewed you.', refusedOne.keepUntil]);
    assert.ok(!('person' in mine) && !('closedBy' in mine));
    assert.equal((await ok(hr, 'admin_home', { ws: s.ws.id })).openDataRequests, 0);
    assert.equal((await ok(s.owner, 'data_protection', { ws: s.ws.id })).deletionHeld, true);
    await sql('update app.data_requests set keep_until = app.today() - 1 where id = $1', [other.id]);
    assert.equal((await ok(s.owner, 'data_protection', { ws: s.ws.id })).deletionHeld, false);
    await assertCounted(s.ws.id);
  });

  test('a partial refusal holds deletion too, and the export carries the requests', async () => {
    const made = await ok(s.ratee, 'request_data', ask(s.ws.id, 'Everything, please.'));
    const partly = await ok(hr, 'close_data_request', { ws: s.ws.id, id: made.id, body: '{"outcome":"PARTLY","note":"All but the names."}' });
    assert.deepEqual([partly.status, partly.keepUntil], ['PARTLY', await today(30)]);
    const exported = await ok(s.owner, 'export_workspace', { ws: s.ws.id });
    assert.equal(exported.dataRequests.length, 3);
    assert.deepEqual(exported.dataRequests.at(-1), {
      id: made.id, kind: 'ACCESS', text: 'Everything, please.', madeAt: partly.madeAt, dueOn: partly.dueOn, status: 'PARTLY',
      closedAt: partly.closedAt, outcomeNote: 'All but the names.', keepUntil: partly.keepUntil, personId: s.ratee.personId, closedBy: hr.personId,
    });
    assert.deepEqual(Object.keys(exported.dataProtection).sort(), ['agreement', 'deletionHeld', 'editCounter', 'needsAgreement', 'officer', 'retentionMonths']);
    assert.equal(exported.cycles[0].purpose, 'DEVELOPMENT');
    assert.equal(exported.cycles[0].deleteOn, null);
  });

  test('the table holds a request to its states', async () => {
    const id = (await one('select id from app.data_requests where workspace_id = $1 limit 1', [s.ws.id])).id;
    const bad = async (set: string) => (await failure(`update app.data_requests set ${set} where id = $1`, [id]))?.code;
    assert.equal(await bad(`status = 'OPEN'`), '23514');
    assert.equal(await bad(`status = 'REFUSED', note = null`), '23514');
    assert.equal(await bad(`status = 'DONE', keep_until = app.today()`), '23514');
    assert.equal(await bad(`kind = 'ERASURE'`), '23514');
    assert.equal(await bad(`body = ''`), '23514');
    assert.equal(await bad(`closed_by = null`), '23514');
  });
});

describe('my_data', () => {
  let s: Scene;
  before(async () => {
    s = await scene({ label: 'my-data', peers: 3 });
    await review(s, s.ratee, s.assignment.self, 'What I think of myself.');
    await review(s, s.boss, s.assignment.boss, 'What the manager thinks.');
    await review(s, s.peers[0], s.assignment.peer0, 'First peer in confidence.');
    await review(s, s.peers[1], s.assignment.peer1, 'Second peer in confidence.');
    await review(s, s.peers[2], s.assignment.peer2, 'Third peer, saved only.', false);
  });

  test('a reviewer takes their own words and nobody else\'s', async () => {
    const mine = await ok(s.peers[0], 'my_data', { ws: s.ws.id });
    assert.deepEqual(Object.keys(mine).sort(), ['answers', 'exportedAt', 'format', 'formatVersion', 'organisation', 'person', 'reports', 'requests', 'uses']);
    assert.deepEqual([mine.format, mine.formatVersion, mine.organisation], ['orbit-my-data', 1, { name: s.ws.name, slug: s.ws.slug }]);
    assert.deepEqual(
      [mine.person.id, mine.person.email, mine.person.role, mine.person.isActive, mine.person.manager],
      [s.peers[0].personId, s.peers[0].email, 'STAFF', true, null],
    );
    assert.equal(mine.answers.length, 1);
    assert.deepEqual(
      [mine.answers[0].assignmentId, mine.answers[0].ratee.id, mine.answers[0].raterGroupType, mine.answers[0].status],
      [s.assignment.peer0, s.ratee.personId, 'PEER', 'SUBMITTED'],
    );
    assert.deepEqual(mine.answers[0].answers.map((a: any) => a.textValue ?? a.numericValue).sort(), [4, 'First peer in confidence.'].sort());
    assert.deepEqual(mine.reports, []);
    assert.deepEqual(mine.uses, [{
      cycle: { id: s.cycleId, name: mine.uses[0].cycle.name, status: 'ACTIVE' }, purpose: 'DEVELOPMENT',
      asReviewer: true, asReviewee: false, noticeSeenAt: mine.uses[0].noticeSeenAt,
    }]);
    const text = JSON.stringify(mine);
    for (const words of ['Second peer', 'Third peer', 'manager thinks', 'think of myself']) {
      assert.ok(!text.includes(words), words);
    }
    // What was saved and not submitted is the writer's own too.
    const saved = await ok(s.peers[2], 'my_data', { ws: s.ws.id });
    assert.deepEqual([saved.answers[0].status, saved.answers[0].answers.length], ['IN_PROGRESS', 2]);
  });

  test('the reviewee takes the released report exactly as they read it, and no reviewer is named to them', async () => {
    assert.deepEqual((await ok(s.ratee, 'my_data', { ws: s.ws.id })).reports, [], 'nothing while the run is in progress');
    await ok(s.owner, 'close_cycle', { ws: s.ws.id, cycle_id: s.cycleId });
    assert.deepEqual((await ok(s.ratee, 'my_data', { ws: s.ws.id })).reports, [], 'nothing until it is released');
    await ok(s.owner, 'release_results', { ws: s.ws.id, cycle_id: s.cycleId });
    const mine = await ok(s.ratee, 'my_data', { ws: s.ws.id });
    const read = await ok(s.ratee, 'report_cells', { ws: s.ws.id, cycle_id: s.cycleId, ratee_id: s.ratee.personId });
    assert.equal(mine.reports.length, 1);
    assert.deepEqual(mine.reports[0].report, read, 'the report is what report_cells answers, and nothing more');
    // Two peers submitted, under the minimum of three: their group is withheld, and so no word of theirs exists to give.
    const text = JSON.stringify(mine);
    for (const peer of s.peers) {
      const { display_name: name } = await one('select display_name from app.people where id = $1', [peer.personId]);
      assert.ok(!text.includes(peer.personId!) && !text.includes(peer.email) && !text.includes(`"${name}"`), 'a peer is named');
    }
    assert.ok(!text.includes('in confidence') && !text.includes('saved only'));
    assert.ok(text.includes('What I think of myself.') && text.includes('What the manager thinks.'), 'self and manager are identified groups');
    // Their own answers are the self review alone.
    assert.deepEqual(mine.answers.map((a: any) => a.raterGroupType), ['SELF']);
    await ok(s.owner, 'release_results', { ws: s.ws.id, cycle_id: s.cycleId, released: false });
    assert.deepEqual((await ok(s.ratee, 'my_data', { ws: s.ws.id })).reports, [], 'and it goes when the release is withdrawn');
    await ok(s.owner, 'release_results', { ws: s.ws.id, cycle_id: s.cycleId });
  });

  test('it is counted as an export, answers while Orbit is read-only, and writes nothing', async () => {
    assert.deepEqual(await one(`select kind, max_body_bytes from app.function_kinds where name = 'my_data'`), { kind: 'export', max_body_bytes: 8000 });
    const before_ = await one('select audit_seq, used_bytes from app.workspace_usage where workspace_id = $1', [s.ws.id]);
    await withSettings({ read_only: true }, async () => {
      assert.equal((await ok(s.peers[1], 'my_data', { ws: s.ws.id })).person.id, s.peers[1].personId);
    });
    assert.deepEqual(await one('select audit_seq, used_bytes from app.workspace_usage where workspace_id = $1', [s.ws.id]), before_);
    await resetRates();
    await withPlan({ exports_per_day: 2 }, async () => {
      await ok(s.peers[1], 'my_data', { ws: s.ws.id });
      await ok(s.peers[1], 'my_data', { ws: s.ws.id });
      const over = await stopped(s.peers[1], 'my_data', { ws: s.ws.id }, 429);
      assert.equal(over.body.details, '{"limit":"exportsPerDay"}');
    });
    await resetRates();
  });
});
