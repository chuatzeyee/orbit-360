// Nothing is kept for ever: a closed run past its organisation's period is
// deleted with everything of it, requests long answered go, and people who
// are in nothing any more are emptied of their name and address. Deletion
// waits while a member's request stands. The clock is moved by writing the
// moment a run closed, as the owner of the database.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, sql, withSettings } from './helpers/db.ts';
import { assertCounted, ok, refused, trail } from './helpers/expect.ts';
import { account } from './helpers/personas.ts';
import { review, scene, type Scene } from './helpers/domain.ts';
import { OFFICER } from './helpers/singapore.ts';
import { invite, member, snapshot, suite } from './helpers/world.ts';

suite();

/** A run with two reviews submitted, closed, its results computed. */
async function closedRun(label: string): Promise<Scene> {
  const s = await scene({ label });
  await review(s, s.ratee, s.assignment.self, 'Self.');
  await review(s, s.boss, s.assignment.boss, 'Manager.');
  await ok(s.owner, 'close_cycle', { ws: s.ws.id, cycle_id: s.cycleId });
  return s;
}

/** Puts the close of a run a period ago, give or take some days. */
const closedAgo = (cycleId: string, months: number, days: number) => sql(
  `update app.cycles set closed_at = now() - make_interval(months => $2) - make_interval(days => $3) where id = $1`, [cycleId, months, days],
);
const retire = async (most: number | null = 50) => (await one('select app.retire_due($1) as r', [most])).r;
const rowsOf = async (s: Scene) => one(
  `select (select count(*) from app.cycles where id = $1) as cycles,
          (select count(*) from app.cycle_ratees where cycle_id = $1) as ratees,
          (select count(*) from app.cycle_rater_groups where cycle_id = $1) as groups,
          (select count(*) from app.assignments where cycle_id = $1) as assignments,
          (select count(*) from app.responses r where r.workspace_id = $2) as answers,
          (select count(*) from app.result_groups where cycle_id = $1) as result_groups,
          (select count(*) from app.result_cells where cycle_id = $1) as result_cells`,
  [s.cycleId, s.ws.id],
);
const gone = { cycles: 0, ratees: 0, groups: 0, assignments: 0, answers: 0, result_groups: 0, result_cells: 0 };

describe('retire_due', () => {
  test('a run one day short of the period stays; one day past it goes, with everything of it', async () => {
    const s = await closedRun('retire');
    const other = await closedRun('retire-not');
    const held = await rowsOf(s);
    assert.ok(held.answers >= 4 && held.result_groups >= 2 && held.result_cells >= 2 && held.assignments === 5, JSON.stringify(held));

    await closedAgo(s.cycleId, 24, -1);
    assert.deepEqual(await retire(), { cycles: 0, requests: 0, people: 0 });
    assert.deepEqual(await rowsOf(s), held, 'a day short of 24 months: untouched');
    assert.equal((await ok(s.owner, 'cycle', { ws: s.ws.id, cycle_id: s.cycleId })).deleteOn, (await one(`select (app.today() + 1)::text as day`)).day);

    const digest = await snapshot(other.ws.id);
    const name = (await one('select name from app.cycles where id = $1', [s.cycleId])).name;
    await closedAgo(s.cycleId, 24, 1);
    assert.deepEqual(await retire(), { cycles: 1, requests: 0, people: 0 });
    assert.deepEqual(await rowsOf(s), gone);
    await refused(s.ratee, 'report_cells', { ws: s.ws.id, cycle_id: s.cycleId, ratee_id: s.ratee.personId }, 'REPORT_NOT_FOUND');
    assert.deepEqual((await ok(s.ratee, 'my_data', { ws: s.ws.id })).answers, []);

    const row = (await trail(s.ws.id)).at(-1)!;
    assert.deepEqual(
      [row.action, row.entity_type, row.entity_id, row.entity_label, row.actor_person_id, row.actor_user_id],
      ['CYCLE_RETIRED', 'CYCLE', s.cycleId, name, null, null],
    );
    assert.deepEqual([row.facts.retentionMonths, row.facts.assignments], [24, 5]);
    assert.ok(row.facts.bytesGivenBack > 0);
    await assertCounted(s.ws.id);
    assert.equal(await snapshot(other.ws.id), digest, 'another organisation, whose run is not due, is as it was');
    assert.deepEqual(await retire(), { cycles: 0, requests: 0, people: 0 }, 'and a second sweep finds nothing');
  });

  test('the period is the organisation\'s own: six months for one is not six months for another', async () => {
    const short = await closedRun('retire-six');
    const long = await closedRun('retire-twentyfour');
    await ok(short.owner, 'save_data_protection', { ws: short.ws.id, body: JSON.stringify({ officer: OFFICER, retentionMonths: 6 }), edit_counter: 0 });
    await closedAgo(short.cycleId, 7, 0);
    await closedAgo(long.cycleId, 7, 0);
    assert.equal((await retire()).cycles, 1);
    assert.deepEqual([(await rowsOf(short)).cycles, (await rowsOf(long)).cycles], [0, 1]);
  });

  test('a run in progress or in draft is never deleted, however old', async () => {
    const active = await scene({ label: 'retire-active' });
    const draft = await scene({ label: 'retire-draft', until: 'DRAFT' });
    await sql(`update app.cycles set created_at = now() - interval '10 years', start_date = current_date - 3650, end_date = current_date - 3600 where id = any($1)`, [[active.cycleId, draft.cycleId]]);
    await sql(`update app.cycles set activated_at = now() - interval '10 years' where id = $1`, [active.cycleId]);
    assert.equal((await retire()).cycles, 0);
    assert.deepEqual([(await rowsOf(active)).cycles, (await rowsOf(draft)).cycles], [1, 1]);
    const watch = (await one('select app.retention_watch() as w')).w;
    assert.ok(watch.neverClosed.some((row: any) => row.cycleId === active.cycleId && row.slug === active.ws.slug), 'the operator is shown the run nobody closed');
    assert.ok(!JSON.stringify(watch).includes(active.ws.name), 'by address, not by name');
  });

  test('it is bounded: at most the number asked for, never more than 50', async () => {
    const runs = [await closedRun('bound-a'), await closedRun('bound-b'), await closedRun('bound-c')];
    for (const [at, s] of runs.entries()) {
      await closedAgo(s.cycleId, 24, 10 - at);
    }
    const watch = (await one('select app.retention_watch() as w')).w;
    assert.deepEqual(watch.due.map((row: any) => row.cycleId), runs.map((s) => s.cycleId), 'the watch lists what is due, the oldest first');
    assert.deepEqual(await retire(0), { cycles: 0, requests: 0, people: 0 });
    assert.deepEqual(await retire(-5), { cycles: 0, requests: 0, people: 0 });
    assert.equal((await retire(2)).cycles, 2);
    assert.deepEqual(await Promise.all(runs.map(async (s) => (await rowsOf(s)).cycles)), [0, 0, 1], 'the oldest two');
    assert.equal((await retire(null)).cycles, 1, 'three unless said');
    assert.equal((await one(`select least(greatest(coalesce(100000, 3), 0), 50) as most`)).most, 50);
  });

  test('a request that stands holds the organisation\'s deletions: while open, and for 30 days after a refusal', async () => {
    const s = await closedRun('retire-held');
    const free = await closedRun('retire-free');
    await closedAgo(s.cycleId, 25, 0);
    await closedAgo(free.cycleId, 25, 0);
    const made = await ok(s.ratee, 'request_data', { ws: s.ws.id, body: '{"kind":"ACCESS","text":"Before it is deleted."}' });
    assert.equal((await retire()).cycles, 1);
    assert.deepEqual([(await rowsOf(s)).cycles, (await rowsOf(free)).cycles], [1, 0], 'only the organisation with the request is held');
    const watch = (await one('select app.retention_watch() as w')).w;
    assert.ok(watch.held.includes(s.ws.slug));
    assert.deepEqual(watch.due.filter((row: any) => row.cycleId === s.cycleId).map((row: any) => row.held), [true]);

    await ok(s.owner, 'close_data_request', { ws: s.ws.id, id: made.id, body: '{"outcome":"REFUSED","note":"Not yours to see."}' });
    assert.equal((await retire()).cycles, 0, 'refused today: held for 30 days');
    await sql('update app.data_requests set keep_until = app.today() where id = $1', [made.id]);
    assert.equal((await retire()).cycles, 0, 'the last day of the hold');
    await sql('update app.data_requests set keep_until = app.today() - 1 where id = $1', [made.id]);
    assert.equal((await retire()).cycles, 1);
    assert.equal((await rowsOf(s)).cycles, 0);
    await assertCounted(s.ws.id);
  });

  test('a request answered longer ago than the period goes too, and its bytes are given back', async () => {
    const s = await scene({ label: 'retire-requests', until: 'DRAFT' });
    const old = await ok(s.peers[0], 'request_data', { ws: s.ws.id, body: '{"kind":"ACCESS","text":"Long ago."}' });
    const recent = await ok(s.peers[1], 'request_data', { ws: s.ws.id, body: '{"kind":"ACCESS","text":"Lately."}' });
    for (const each of [old, recent]) {
      await ok(s.owner, 'close_data_request', { ws: s.ws.id, id: each.id, body: '{"outcome":"DONE"}' });
    }
    await sql(`update app.data_requests set made_at = now() - interval '26 months', closed_at = now() - interval '25 months' where id = $1`, [old.id]);
    assert.deepEqual(await retire(), { cycles: 0, requests: 1, people: 0 });
    assert.deepEqual((await sql('select id from app.data_requests where workspace_id = $1', [s.ws.id])).map((row) => row.id), [recent.id]);
    await assertCounted(s.ws.id);
  });
});

describe('people who are in nothing any more', () => {
  test('deactivated for longer than the period, or invited 180 days ago and never joined: the row is emptied, and only then', async () => {
    const s = await scene({ label: 'forget' });
    const leftLong = await member(s.ws, 'STAFF', { jobTitle: 'Analyst', managerId: s.boss.personId });
    const leftLately = await member(s.ws, 'STAFF');
    const neverJoined = await invite(s.ws, 'STAFF');
    const invitedLately = await invite(s.ws, 'STAFF');
    const asked = await member(s.ws, 'STAFF');
    const decliner = await account({ email: neverJoined.email });
    await ok(decliner, 'decline_invitation', { invitation_id: neverJoined.id });
    await ok(asked, 'request_data', { ws: s.ws.id, body: '{"kind":"ACCESS","text":"Before I go."}' });
    for (const who of [leftLong, leftLately, asked, s.peers[0]]) {
      await ok(s.owner, 'deactivate_person', { ws: s.ws.id, person_id: who.personId });
    }
    const request = await one('select id from app.data_requests where workspace_id = $1', [s.ws.id]);
    await ok(s.owner, 'close_data_request', { ws: s.ws.id, id: request.id, body: '{"outcome":"DONE"}' });
    // Long ago: 25 months for those who left, 181 days for the invitation.
    await sql(`update app.people set updated_at = now() - interval '25 months' where id = any($1)`, [[leftLong.personId, asked.personId, s.peers[0].personId]]);
    await sql(`update app.people set created_at = now() - interval '181 days', updated_at = now() - interval '181 days' where id = $1`, [neverJoined.id]);
    await sql(`update app.people set created_at = now() - interval '179 days', updated_at = now() - interval '179 days' where id = $1`, [invitedLately.id]);

    assert.deepEqual(await retire(), { cycles: 0, requests: 0, people: 2 });
    const person = async (id: string) => one(
      `select username, email, display_name, job_title, manager_id, user_id, google_sub, is_active, forgotten_at is not null as forgotten
       from app.people where id = $1`, [id],
    );
    const bare = leftLong.personId!.replaceAll('-', '');
    assert.deepEqual(await person(leftLong.personId!), {
      username: `removed-${bare}`, email: `removed-${bare}@removed.invalid`, display_name: 'Former member',
      job_title: null, manager_id: null, user_id: null, google_sub: null, is_active: false, forgotten: true,
    });
    const invitation = await person(neverJoined.id);
    assert.deepEqual([invitation.display_name, invitation.is_active, invitation.forgotten], ['Former member', false, true]);
    assert.equal((await one('select count(*) as n from app.declined_invitations where person_id = $1', [neverJoined.id])).n, 0);
    assert.deepEqual((await ok(decliner, 'session')).invitations, [], 'the invitation is no longer offered');

    // Kept: left lately; invited lately; in a run (a reviewer of it); has a request on record.
    for (const id of [leftLately.personId!, invitedLately.id, s.peers[0].personId!, asked.personId!, s.ratee.personId!, s.owner.personId!]) {
      assert.equal((await person(id)).forgotten, false, id);
    }
    const rows = (await trail(s.ws.id)).filter((row) => row.action === 'PERSON_FORGOTTEN');
    assert.deepEqual(rows.map((row) => [row.entity_id, row.entity_label, row.actor_person_id, row.actor_user_id, row.facts.reason]).sort(), [
      [leftLong.personId, null, null, null, 'DEACTIVATED'], [neverJoined.id, null, null, null, 'NEVER_JOINED'],
    ].sort());
    assert.ok(!JSON.stringify(rows).includes(leftLong.email));
    // The account that held the forgotten person is parted from it, and its address is free to be added again.
    assert.deepEqual((await ok(leftLong, 'session')).memberships, []);
    await invite(s.ws, 'STAFF', { email: leftLong.email });
    assert.deepEqual(await retire(), { cycles: 0, requests: 0, people: 0 }, 'nobody is forgotten twice');
    await assertCounted(s.ws.id);
  });
});

describe('what sets the sweep off', () => {
  test('anybody signing in, at most once an hour, with no actor recorded; never while read-only', async () => {
    const s = await closedRun('swept');
    const stranger = await account({ label: 'passer-by' });
    await closedAgo(s.cycleId, 25, 0);

    // The harness keeps the sweep a day away, so that other tests delete nothing.
    await ok(stranger, 'session');
    assert.equal((await rowsOf(s)).cycles, 1);

    await withSettings({ retention_swept_at: null, read_only: true }, async () => {
      await ok(stranger, 'session');
      assert.equal((await rowsOf(s)).cycles, 1, 'read-only: nothing is deleted');
    });

    await sql(`update app.platform_settings set retention_swept_at = now() - interval '59 minutes'`);
    await ok(stranger, 'session');
    assert.equal((await rowsOf(s)).cycles, 1, 'swept less than an hour ago');

    try {
      await sql(`update app.platform_settings set retention_swept_at = now() - interval '61 minutes'`);
      const session = await ok(stranger, 'session');
      assert.deepEqual(session.memberships, [], 'the call that set it off answers as it always does');
      assert.equal((await rowsOf(s)).cycles, 0);
      const row = (await trail(s.ws.id)).at(-1)!;
      assert.deepEqual([row.action, row.actor_person_id, row.actor_user_id], ['CYCLE_RETIRED', null, null], 'not the passer-by');
      const swept = (await one('select retention_swept_at from app.platform_settings')).retention_swept_at;
      assert.ok(Date.now() - new Date(swept).getTime() < 60000);
      await assertCounted(s.ws.id);
    } finally {
      await sql(`update app.platform_settings set retention_swept_at = now() + interval '1 day'`);
    }
  });

  test('an administrator opening the dashboard sets it off too', async () => {
    const s = await closedRun('swept-home');
    await closedAgo(s.cycleId, 25, 0);
    try {
      await sql(`update app.platform_settings set retention_swept_at = null`);
      const home = await ok(s.owner, 'admin_home', { ws: s.ws.id });
      assert.equal((await rowsOf(s)).cycles, 0);
      assert.ok(Array.isArray(home.cycles));
      assert.deepEqual((await ok(s.owner, 'admin_home', { ws: s.ws.id })).cycles, [], 'gone from the next reading');
    } finally {
      await sql(`update app.platform_settings set retention_swept_at = now() + interval '1 day'`);
    }
  });

  test('a sweep that fails is written down and does not fail the call that set it off', async () => {
    const stranger = await account({ label: 'unlucky' });
    const faults = (await one('select count(*) as n from app.faults')).n;
    try {
      await sql(`alter function app.retire_due(integer) rename to retire_due_kept`);
      await sql(`create function app.retire_due(most int default 3) returns jsonb language plpgsql set search_path = '' as $$ begin raise exception 'the sweep broke'; end $$`);
      await sql(`revoke all on function app.retire_due(integer) from public, anon, authenticated`);
      await sql(`update app.platform_settings set retention_swept_at = null`);
      assert.equal((await ok(stranger, 'session')).email, stranger.email);
      const fault = await one('select function_name, message from app.faults order by at desc limit 1');
      assert.deepEqual(fault, { function_name: 'retire_due', message: 'the sweep broke' });
      assert.equal((await one('select count(*) as n from app.faults')).n, faults + 1);
    } finally {
      await sql(`drop function app.retire_due(integer)`);
      await sql(`alter function app.retire_due_kept(integer) rename to retire_due`);
      await sql(`delete from app.faults where function_name = 'retire_due'`);
      await sql(`update app.platform_settings set retention_swept_at = now() + interval '1 day'`);
    }
  });
});
