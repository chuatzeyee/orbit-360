// What the review of the Singapore work found, held by tests: a refusal
// holds a deletion made by hand as well; the hold is of the runs the person
// who asked is in, not of the whole organisation; a run keeps the period it
// was started with; a person forgotten is taken out of the trail too; and
// the stricter country setting does not shut out the people it must not.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, sql, withSettings } from './helpers/db.ts';
import { ok, refused, stopped, trail, assertCounted } from './helpers/expect.ts';
import { account } from './helpers/personas.ts';
import { activate, cycleBody, review, scene, type Scene } from './helpers/domain.ts';
import { from, OFFICER } from './helpers/singapore.ts';
import { member, suite, workspace } from './helpers/world.ts';

suite();

const at = (s: Scene) => ({ ws: s.ws.id, cycle_id: s.cycleId });
const retire = async () => (await one('select app.retire_due(50) as r')).r;
const closedAgo = (cycleId: string, months: number) => sql(
  `update app.cycles set closed_at = now() - make_interval(months => $2) where id = $1`, [cycleId, months],
);
const nameOf = async (cycleId: string) => (await one('select name from app.cycles where id = $1', [cycleId])).name;

/** A second run in the scene's organisation, about one peer alone, started and closed. */
async function secondRun(s: Scene): Promise<Scene> {
  const cycle = await ok(s.owner, 'create_cycle', { ws: s.ws.id, body: JSON.stringify(cycleBody(s.survey.versionId, { raterGroups: ['SELF'] })) });
  const alone = s.peers[0];
  await ok(s.owner, 'set_cycle_ratees', { ws: s.ws.id, cycle_id: cycle.id, people: JSON.stringify([alone.personId]) });
  const added = await ok(s.owner, 'add_assignments', {
    ws: s.ws.id, cycle_id: cycle.id,
    assignment_rows: JSON.stringify([{ raterId: alone.personId, rateeId: alone.personId, raterGroupType: 'SELF' }]),
  });
  const other: Scene = { ...s, cycleId: cycle.id, assignment: { self: added.assignmentIds[0] } };
  await activate(other);
  await review(other, alone, other.assignment.self, 'Self.');
  await ok(s.owner, 'close_cycle', at(other));
  return other;
}

describe('a request that stands holds deletion by hand', () => {
  test('a run the person is in is not deleted while the request is open, or for 30 days after a refusal', async () => {
    const s = await scene({ label: 'held-by-hand', until: 'CLOSED' });
    const made = await ok(s.ratee, 'request_data', { ws: s.ws.id, body: '{"kind":"ACCESS","text":"What is held about me."}' });
    const args = { ...at(s), confirm_name: await nameOf(s.cycleId) };
    assert.deepEqual(await refused(s.owner, 'delete_cycle', args, 'CONFLICT'), { reason: 'DELETION_HELD', until: null });
    await ok(s.owner, 'close_data_request', { ws: s.ws.id, id: made.id, body: '{"outcome":"REFUSED","note":"Not yours to see."}' });
    const until = (await one(`select (app.today() + 30)::text as day`)).day;
    assert.deepEqual(await refused(s.owner, 'delete_cycle', args, 'CONFLICT'), { reason: 'DELETION_HELD', until });
    assert.deepEqual(
      await refused(s.owner, 'delete_workspace', { ws: s.ws.id, confirm_name: s.ws.name }, 'CONFLICT'),
      { reason: 'DELETION_HELD', until },
    );
    assert.equal((await one('select count(*) as n from app.cycles where id = $1', [s.cycleId])).n, 1);
    await sql('update app.data_requests set keep_until = app.today() - 1 where id = $1', [made.id]);
    await ok(s.owner, 'delete_cycle', args);
    await assertCounted(s.ws.id);
    assert.deepEqual(await ok(s.owner, 'delete_workspace', { ws: s.ws.id, confirm_name: s.ws.name }), { deleted: true });
  });

  test('an open request holds the organisation itself, and an organisation with none goes as before', async () => {
    const s = await scene({ label: 'held-org', until: 'DRAFT' });
    await ok(s.peers[0], 'request_data', { ws: s.ws.id, body: '{"kind":"CORRECTION","text":"My title is wrong."}' });
    assert.deepEqual(
      await refused(s.owner, 'delete_workspace', { ws: s.ws.id, confirm_name: s.ws.name }, 'CONFLICT'),
      { reason: 'DELETION_HELD', until: null },
    );
    const free = await workspace('free-to-go');
    assert.deepEqual(await ok(free.owner, 'delete_workspace', { ws: free.id, confirm_name: free.name }), { deleted: true });
  });
});

describe('the hold is of the runs the person who asked is in', () => {
  test('another run of the same organisation is deleted when it is due, and by hand', async () => {
    const s = await scene({ label: 'hold-scope', until: 'CLOSED' });
    const other = await secondRun(s);
    const third = await secondRun(s);
    await ok(s.ratee, 'request_data', { ws: s.ws.id, body: '{"kind":"ACCESS","text":"My report."}' });
    await closedAgo(s.cycleId, 25);
    await closedAgo(other.cycleId, 25);
    assert.equal((await retire()).cycles, 1);
    assert.deepEqual(
      (await sql('select id from app.cycles where workspace_id = $1 order by id', [s.ws.id])).map((row) => row.id),
      [s.cycleId, third.cycleId].sort(),
      'the run the person is in stays; the one they are not in goes',
    );
    await ok(s.owner, 'delete_cycle', { ...at(third), confirm_name: await nameOf(third.cycleId) });
    const watch = (await one('select app.retention_watch() as w')).w;
    assert.deepEqual(watch.due.filter((row: any) => row.cycleId === s.cycleId).map((row: any) => row.held), [true]);
    assert.equal((await ok(s.owner, 'data_protection', { ws: s.ws.id })).deletionHeld, true);
  });

  test('a reviewer who asks holds the run they answered in', async () => {
    const s = await scene({ label: 'hold-reviewer', until: 'CLOSED' });
    await ok(s.peers[1], 'request_data', { ws: s.ws.id, body: '{"kind":"ACCESS","text":"What I wrote."}' });
    await closedAgo(s.cycleId, 25);
    assert.equal((await retire()).cycles, 0);
  });
});

describe('a run keeps the period it started with', () => {
  test('raising the organisation\'s period later does not lengthen it; shortening shortens', async () => {
    const s = await scene({ label: 'period-fixed' });
    const data = async () => ok(s.owner, 'data_protection', { ws: s.ws.id });
    const save = async (months: number) => ok(s.owner, 'save_data_protection', {
      ws: s.ws.id, body: JSON.stringify({ officer: OFFICER, retentionMonths: months }), edit_counter: (await data()).editCounter,
    });
    assert.equal((await ok(s.ratee, 'cycle_notice', at(s))).retentionMonths, 24);
    await save(36);
    assert.equal((await ok(s.ratee, 'cycle_notice', at(s))).retentionMonths, 24, 'what the notice said stands');
    const closed = await ok(s.owner, 'close_cycle', at(s));
    const expected = async (months: number) => (await one(
      `select ((closed_at + make_interval(months => $2)) at time zone 'UTC')::date::text as day from app.cycles where id = $1`, [s.cycleId, months],
    )).day;
    assert.equal(closed.deleteOn, await expected(24));
    await closedAgo(s.cycleId, 25);
    assert.equal((await retire()).cycles, 1, 'deleted at 24 months although the organisation now says 36');
    const retired = (await trail(s.ws.id)).find((row) => row.action === 'CYCLE_RETIRED');
    assert.equal(retired?.facts.retentionMonths, 24);

    const later = await scene({ label: 'period-shorter' });
    await ok(later.owner, 'save_data_protection', {
      ws: later.ws.id, body: JSON.stringify({ officer: OFFICER, retentionMonths: 6 }), edit_counter: 0,
    });
    assert.equal((await ok(later.ratee, 'cycle_notice', at(later))).retentionMonths, 6);
  });

  test('the period of a started run is not written again, and a draft takes the period of the day it starts', async () => {
    const s = await scene({ label: 'period-draft', until: 'DRAFT' });
    assert.equal((await one('select retention_months as m from app.cycles where id = $1', [s.cycleId])).m, null);
    await ok(s.owner, 'save_data_protection', {
      ws: s.ws.id, body: JSON.stringify({ officer: OFFICER, retentionMonths: 12 }), edit_counter: 0,
    });
    await activate(s);
    assert.equal((await one('select retention_months as m from app.cycles where id = $1', [s.cycleId])).m, 12);
    await assert.rejects(sql('update app.cycles set retention_months = 36 where id = $1', [s.cycleId]), /fixed once it has started/);
  });
});

describe('a person forgotten is taken out of the trail', () => {
  test('no row of the organisation\'s trail still holds the name, the username or the address', async () => {
    const s = await scene({ label: 'forget-trail', until: 'DRAFT' });
    const gone = await member(s.ws, 'STAFF', { jobTitle: 'Analyst' });
    const stays = await member(s.ws, 'STAFF');
    const before = await one('select username, email, display_name from app.people where id = $1', [gone.personId]);
    const kept = await one('select email from app.people where id = $1', [stays.personId]);
    await ok(s.owner, 'deactivate_person', { ws: s.ws.id, person_id: gone.personId });
    await sql(`update app.people set updated_at = now() - interval '25 months' where id = $1`, [gone.personId]);
    const rowsBefore = (await trail(s.ws.id)).length;
    assert.ok(JSON.stringify(await trail(s.ws.id)).includes(before.email), 'the trail named the person before');
    assert.equal((await retire()).people, 1);
    const text = JSON.stringify(await trail(s.ws.id));
    for (const word of [before.email, before.username, before.display_name]) {
      assert.ok(!text.includes(word), `the trail still holds ${word}`);
    }
    assert.ok(text.includes(kept.email), 'another person\'s rows are untouched');
    assert.equal((await trail(s.ws.id)).length, rowsBefore + 1, 'no row is removed: one is added');
    await assertCounted(s.ws.id);
    // The trail is still closed to everything else.
    await assert.rejects(sql(`update app.audit_logs set entity_label = 'x' where workspace_id = $1`, [s.ws.id]), /never changed/);
    await assert.rejects(sql(`delete from app.audit_logs where workspace_id = $1`, [s.ws.id]), /never changed/);
  });
});

describe('the notices a person has yet to see', () => {
  test('a reviewee who reviews nobody is told from the day the run starts, not when results are released', async () => {
    const s = await scene({ label: 'notices-mine', noticeSeen: false });
    // The reviewee's self review is taken away: she answers nothing in this run.
    const quiet = await scene({ label: 'notices-quiet', until: 'DRAFT' });
    await ok(quiet.owner, 'remove_assignment', { ws: quiet.ws.id, cycle_id: quiet.cycleId, assignment_id: quiet.assignment.self });
    assert.deepEqual((await ok(quiet.ratee, 'my_notices', { ws: quiet.ws.id })).items, [], 'nothing of a draft');
    await activate(quiet, false);
    assert.deepEqual((await ok(quiet.ratee, 'my_assignments', { ws: quiet.ws.id })).items, []);
    const name = await nameOf(quiet.cycleId);
    assert.deepEqual((await ok(quiet.ratee, 'my_notices', { ws: quiet.ws.id })).items, [{ cycleId: quiet.cycleId, cycleName: name, asReviewee: true }]);
    assert.deepEqual((await ok(quiet.peers[0], 'my_notices', { ws: quiet.ws.id })).items, [{ cycleId: quiet.cycleId, cycleName: name, asReviewee: false }], 'a reviewer too');
    assert.deepEqual((await ok(quiet.owner, 'my_notices', { ws: quiet.ws.id })).items, [], 'nobody who is not in the run');
    await ok(quiet.ratee, 'acknowledge_notice', at(quiet));
    assert.deepEqual((await ok(quiet.ratee, 'my_notices', { ws: quiet.ws.id })).items, []);
    assert.equal((await ok(quiet.peers[0], 'my_notices', { ws: quiet.ws.id })).items.length, 1, 'one person seeing it is not another');
    // Another organisation's member, and nobody without a token.
    await refused(s.ratee, 'my_notices', { ws: quiet.ws.id }, 'NOT_FOUND');
    assert.equal((await stopped(null, 'my_notices', { ws: quiet.ws.id }, 401)).status, 401);
  });
});

describe('abroad_use sg does not shut out whom it must not', () => {
  test('an account on the operator\'s list passes, and so do the calls a person uses for their rights', async () => {
    const s = await scene({ label: 'abroad-rights', noticeSeen: false });
    const listed = await member(s.ws, 'STAFF');
    await sql('insert into app.preview_addresses (email) select lower(email) from app.people where id = $1 on conflict do nothing', [listed.personId]);
    await withSettings({ abroad_use: 'sg' }, async () => {
      const abroad = from('MY');
      assert.equal((await ok(listed, 'me', { ws: s.ws.id }, abroad)).id, listed.personId);
      assert.equal((await ok(listed, 'me', { ws: s.ws.id })).id, listed.personId, 'and with no country given');
      assert.equal((await stopped(s.ratee, 'me', { ws: s.ws.id }, 403, abroad)).body.message, 'OUTSIDE_SINGAPORE');
      assert.equal((await ok(s.ratee, 'data_protection', { ws: s.ws.id }, abroad)).officer.email, OFFICER.email);
      assert.equal((await ok(s.ratee, 'my_notices', { ws: s.ws.id }, abroad)).items.length, 1);
      assert.equal((await ok(s.ratee, 'cycle_notice', at(s), abroad)).asReviewee, true);
      assert.equal(typeof (await ok(s.ratee, 'acknowledge_notice', at(s), abroad)).seenAt, 'string');
      const made = await ok(s.ratee, 'request_data', { ws: s.ws.id, body: '{"kind":"ACCESS","text":"From abroad."}' }, abroad);
      assert.deepEqual((await ok(s.ratee, 'my_data_requests', { ws: s.ws.id }, abroad)).items.map((item: any) => item.id), [made.id]);
      // Answering, and everything of an administrator, stays stopped.
      for (const [who, name, args] of [
        [s.ratee, 'my_assignments', { ws: s.ws.id }], [s.owner, 'people', { ws: s.ws.id }],
        [s.owner, 'data_requests', { ws: s.ws.id }], [s.owner, 'export_workspace', { ws: s.ws.id }],
      ] as const) {
        assert.equal((await stopped(who, name, args, 403, abroad)).body.message, 'OUTSIDE_SINGAPORE', name);
      }
    });
    await sql('delete from app.preview_addresses where email = (select lower(email) from app.people where id = $1)', [listed.personId]);
  });

  test('the operator cannot switch it on before the gate has been seen to name Singapore', async () => {
    await sql('delete from app.geo_seen');
    try {
      await assert.rejects(sql(`select app.set_abroad_use('sg')`), /has not yet seen a request from SG/);
      assert.equal((await one('select abroad_use from app.platform_settings')).abroad_use, 'any');
      await sql(`insert into app.geo_seen (day, country, calls) values (app.today() - 8, 'SG', 5)`);
      await assert.rejects(sql(`select app.set_abroad_use('sg')`), /has not yet seen a request from SG/);
      await sql(`insert into app.geo_seen (day, country, calls) values (app.today(), 'SG', 1)`);
      await sql(`select app.set_abroad_use('sg')`);
      assert.equal((await one('select abroad_use from app.platform_settings')).abroad_use, 'sg');
    } finally {
      await sql(`select app.set_abroad_use('any')`);
      await sql('delete from app.geo_seen');
    }
    await account();
  });
});
