// The ceilings of the coach: the whole service in a day and in any 60
// seconds, an organisation in a day, a person in a day. Read and written in
// one transaction under one lock, so that calls that race are counted one
// after another. The counters hold numbers and nothing that names a person
// once the day has passed.
import { before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { one, sql } from './helpers/db.ts';
import { ok, refused } from './helpers/expect.ts';
import type { Scene } from './helpers/domain.ts';
import { call } from './helpers/rest.ts';
import { coachOn, coachScene, coachSuite, counters, emptyCounters, MODEL, PROOF, PROVIDER } from './helpers/coach.ts';
import { promptHash } from '../functions/coach/prompt.ts';

coachSuite();

let s: Scene;
let other: Scene;
let hash: string;

const reserve = (t: Scene, tokens: number, extra: Record<string, unknown> = {}) => ({
  ws: t.ws.id, cycle_id: t.cycleId, proof: PROOF, provider: PROVIDER, model: MODEL, prompt_hash: hash, tokens, ...extra,
});

before(async () => {
  hash = await promptHash();
  s = await coachScene({ label: 'coach-budget' });
  other = await coachScene({ label: 'coach-budget-b' });
});

beforeEach(async () => {
  await coachOn();
});

describe('a reservation', () => {
  test('takes its tokens out of the day, the organisation and the person, and is lowered once to what was used', async () => {
    const made = await ok(s.ratee, 'coach_reserve', reserve(s, 6400));
    assert.match(made.reservation, /^[0-9a-f-]{36}$/);
    assert.deepEqual(Object.keys(made), ['reservation']);
    assert.deepEqual(await counters(), { tokens: 6400, requests: 1, reservations: 1, turns: 1 });
    assert.equal((await one('select tokens from app.coach_org_days where workspace_id = $1', [s.ws.id])).tokens, 6400);

    assert.deepEqual(await ok(s.ratee, 'coach_settle', { reservation: made.reservation, proof: PROOF, tokens: 5100 }), { settled: true });
    assert.equal((await counters()).tokens, 5100);
    assert.equal((await one('select tokens from app.coach_org_days where workspace_id = $1', [s.ws.id])).tokens, 5100);
    // Once: a second settling, lower still, changes nothing.
    assert.deepEqual(await ok(s.ratee, 'coach_settle', { reservation: made.reservation, proof: PROOF, tokens: 0 }), { settled: false });
    assert.equal((await counters()).tokens, 5100);
    assert.deepEqual((await counters()).requests, 1, 'a settled request is still a request');
  });

  test('is raised by settling where the provider counted more than was reserved, and one that is never settled stays spent', async () => {
    const made = await ok(s.ratee, 'coach_reserve', reserve(s, 3000));
    await ok(s.ratee, 'coach_settle', { reservation: made.reservation, proof: PROOF, tokens: 9000 });
    // The minute is full of what the provider counted: nobody else fits in it.
    await refused(other.ratee, 'coach_reserve', reserve(other, 100), 'COACH_BUSY');
    await sql('update app.coach_config set service_tokens_per_minute = null');
    // The ceilings count what was drawn from the provider's allowance, not what was guessed.
    assert.equal((await counters()).tokens, 9000);
    assert.equal((await one('select tokens from app.coach_org_days where workspace_id = $1', [s.ws.id])).tokens, 9000);
    assert.equal((await one('select tokens from app.coach_reservations where id = $1', [made.reservation])).tokens, 9000, 'and the minute counts it too');
    await ok(s.ratee, 'coach_reserve', reserve(s, 1000));
    assert.equal((await counters()).tokens, 10000);
    // One answer cannot empty the day: at most four times the largest request.
    const wild = await ok(s.ratee, 'coach_reserve', reserve(s, 100));
    await ok(s.ratee, 'coach_settle', { reservation: wild.reservation, proof: PROOF, tokens: 2000000000 });
    assert.equal((await counters()).tokens, 10000 + 30000);
  });

  test('a provider account that is not on the free plan switches the coach off for the whole service, once, and the trail says why', async () => {
    const made = await ok(s.ratee, 'coach_reserve', reserve(s, 3000));
    // Without the proof nobody can say so.
    const forged = await call(s.ratee, 'coach_settle', { reservation: made.reservation, proof: 'f'.repeat(64), tokens: 10, not_free: true });
    assert.equal(forged.status, 403);
    assert.equal((await one('select enabled from app.coach_config')).enabled, true);
    assert.deepEqual(
      await ok(s.ratee, 'coach_settle', { reservation: made.reservation, proof: PROOF, tokens: 3100, not_free: true }),
      { settled: true },
    );
    assert.equal((await one('select enabled from app.coach_config')).enabled, false);
    assert.equal((await counters()).tokens, 3100, 'what was drawn is still counted');
    const [event] = await sql(`select action, facts from app.audit_logs where workspace_id is null order by at desc, seq desc limit 1`);
    assert.deepEqual([event.action, event.facts], ['PLATFORM_COACH_SET', { enabled: false, reason: 'PROVIDER_NOT_FREE' }]);
    for (const who of [s.ratee, other.ratee]) {
      const answer = await call(who, 'coach_reserve', reserve(who === s.ratee ? s : other, 100));
      assert.deepEqual([answer.status, answer.body.code], [403, 'COACH_OFF']);
      assert.equal((await ok(who, 'coach_status', { ws: (who === s.ratee ? s : other).ws.id, cycle_id: (who === s.ratee ? s : other).cycleId })).offered, false);
    }
  });

  test('needs the function\'s proof, what the suite passed on, and a size the coach sends', async () => {
    const off = { code: 'COACH_OFF', message: 'The coach is not available.', details: null, hint: 'The coach is not available.' };
    for (const patch of [
      { proof: 'f'.repeat(64) }, { proof: '' }, { proof: null }, { proof: PROOF.toUpperCase() }, { proof: `${PROOF} ` },
      { provider: 'cloudflare' }, { model: 'another/model' }, { prompt_hash: 'a'.repeat(64) }, { prompt_hash: null },
    ]) {
      const answer = await call(s.ratee, 'coach_reserve', reserve(s, 100, patch));
      assert.deepEqual([answer.status, answer.body], [403, off], JSON.stringify(patch));
    }
    for (const tokens of [0, -5, 7501, 100000, null]) {
      await refused(s.ratee, 'coach_reserve', reserve(s, tokens as number), 'VALIDATION_FAILED');
    }
    assert.deepEqual(await counters(), { tokens: 0, requests: 0, reservations: 0, turns: 0 });
    const made = await ok(s.ratee, 'coach_reserve', reserve(s, 500));
    for (const proof of ['f'.repeat(64), '', null]) {
      const answer = await call(s.ratee, 'coach_settle', { reservation: made.reservation, proof, tokens: 0 });
      assert.deepEqual([answer.status, answer.body], [403, off]);
    }
    await refused(s.ratee, 'coach_settle', { reservation: made.reservation, proof: PROOF, tokens: -1 }, 'VALIDATION_FAILED');
    assert.equal((await counters()).tokens, 500);
  });

  test('is the caller\'s own: another person, with the proof, settles nothing of it', async () => {
    const made = await ok(s.ratee, 'coach_reserve', reserve(s, 2000));
    for (const who of [s.owner, s.boss, other.ratee]) {
      assert.deepEqual(await ok(who, 'coach_settle', { reservation: made.reservation, proof: PROOF, tokens: 0 }), { settled: false });
    }
    assert.equal((await counters()).tokens, 2000);
    assert.equal((await call(null, 'coach_settle', { reservation: made.reservation, proof: PROOF, tokens: 0 })).status, 401);
  });

  test('is for a reader of a released report of their own in a run that has the coach: nobody else, with the proof, reserves', async () => {
    for (const who of [s.owner, s.boss, s.peers[0], other.ratee, other.owner]) {
      const answer = await call(who, 'coach_reserve', reserve(s, 100));
      assert.ok([403, 404].includes(answer.status));
      assert.ok(['COACH_OFF', 'NOT_FOUND'].includes(answer.body.code), answer.body.code);
    }
    assert.equal((await call(null, 'coach_reserve', reserve(s, 100))).status, 401);
    assert.deepEqual(await counters(), { tokens: 0, requests: 0, reservations: 0, turns: 0 });
  });
});

describe('the ceilings', () => {
  test('a person: ten turns a day, then their own refusal; another person is not held by it', async () => {
    await coachOn({ service_tokens_per_minute: null });
    for (let turn = 0; turn < 10; turn += 1) {
      await ok(s.ratee, 'coach_reserve', reserve(s, 100));
    }
    assert.equal(await refused(s.ratee, 'coach_reserve', reserve(s, 100), 'COACH_LIMIT_PERSON'), null);
    assert.deepEqual(await counters(), { tokens: 1000, requests: 10, reservations: 10, turns: 10 });
    await ok(other.ratee, 'coach_reserve', reserve(other, 100));
    // A second call for the same turn is not a turn; one that names somebody else's reservation is.
    const mine = (await one('select id from app.coach_reservations where workspace_id = $1 limit 1', [s.ws.id])).id;
    const theirs = (await one('select id from app.coach_reservations where workspace_id = $1 limit 1', [other.ws.id])).id;
    await ok(s.ratee, 'coach_reserve', reserve(s, 100, { retry_of: mine }));
    await refused(s.ratee, 'coach_reserve', reserve(s, 100, { retry_of: theirs }), 'COACH_LIMIT_PERSON');
    assert.equal((await counters()).turns, 11);
  });

  test('an organisation: its tokens for the day, then its own refusal; another organisation goes on', async () => {
    await coachOn({ service_tokens_per_minute: null, org_tokens_per_day: 10000 });
    await ok(s.ratee, 'coach_reserve', reserve(s, 7000));
    await refused(s.ratee, 'coach_reserve', reserve(s, 3001), 'COACH_LIMIT_ORGANISATION');
    await ok(s.ratee, 'coach_reserve', reserve(s, 3000));
    await refused(s.ratee, 'coach_reserve', reserve(s, 1), 'COACH_LIMIT_ORGANISATION');
    await ok(other.ratee, 'coach_reserve', reserve(other, 7000));
    assert.equal((await one('select limit_reached from app.coach_days')).limit_reached, false);
  });

  test('the service: tokens and requests for the day, then the same refusal for everyone, and the day remembers it was reached', async () => {
    await coachOn({ service_tokens_per_minute: null, service_tokens_per_day: 12000 });
    await ok(s.ratee, 'coach_reserve', reserve(s, 7000));
    assert.equal((await one('select limit_reached from app.coach_days')).limit_reached, false);
    await refused(other.ratee, 'coach_reserve', reserve(other, 5001), 'COACH_LIMIT_SERVICE');
    assert.equal((await one('select limit_reached from app.coach_days')).limit_reached, true);
    await ok(other.ratee, 'coach_reserve', reserve(other, 5000));
    await refused(s.ratee, 'coach_reserve', reserve(s, 1), 'COACH_LIMIT_SERVICE');
    assert.deepEqual(await counters(), { tokens: 12000, requests: 2, reservations: 2, turns: 2 });

    await coachOn({ service_tokens_per_minute: null, service_requests_per_day: 2 });
    await ok(s.ratee, 'coach_reserve', reserve(s, 10));
    await ok(other.ratee, 'coach_reserve', reserve(other, 10));
    await refused(s.ratee, 'coach_reserve', reserve(s, 10), 'COACH_LIMIT_SERVICE');
  });

  test('any 60 seconds: the service is busy, and the wait it says is always the same, never how long is left of somebody else\'s minute', async () => {
    await ok(s.ratee, 'coach_reserve', reserve(s, 6400));
    const wait = await refused(other.ratee, 'coach_reserve', reserve(other, 6400), 'COACH_BUSY');
    assert.deepEqual(wait, { retryAfterSeconds: 60 });
    await ok(other.ratee, 'coach_reserve', reserve(other, 1200));
    await refused(s.ratee, 'coach_reserve', reserve(s, 1), 'COACH_BUSY');
    // Forty seconds on, another organisation's reader is told the same sixty: nothing of when the other call was made.
    await sql(`update app.coach_reservations set made_at = made_at - interval '40 seconds'`);
    const later = await refused(other.ratee, 'coach_reserve', reserve(other, 6400), 'COACH_BUSY');
    assert.deepEqual(later, { retryAfterSeconds: 60 });
    // A minute on, it fits. What was settled lower counts as lower.
    await sql(`update app.coach_reservations set made_at = made_at - interval '21 seconds'`);
    const made = await ok(s.ratee, 'coach_reserve', reserve(s, 6400));
    await refused(other.ratee, 'coach_reserve', reserve(other, 2000), 'COACH_BUSY');
    await ok(s.ratee, 'coach_settle', { reservation: made.reservation, proof: PROOF, tokens: 5000 });
    await ok(other.ratee, 'coach_reserve', reserve(other, 2000));
    assert.equal((await one('select limit_reached from app.coach_days')).limit_reached, false, 'busy is not the day\'s limit');
  });

  test('a refusal says nothing of the budgets: no figure of what is left, the same words whoever asks', async () => {
    await coachOn({ service_tokens_per_minute: null, service_tokens_per_day: 100 });
    const a = await call(s.ratee, 'coach_reserve', reserve(s, 101));
    const b = await call(other.ratee, 'coach_reserve', reserve(other, 7000));
    assert.deepEqual(a.body, b.body);
    assert.deepEqual(a.body, { code: 'COACH_LIMIT_SERVICE', message: 'The coach has reached today\'s limit.', details: null, hint: 'The coach has reached today\'s limit.' });
    assert.equal(a.status, 429);
  });
});

describe('calls that race', () => {
  test('twenty at once for a day that has room for seven: seven are given, and the day is never passed', async () => {
    await coachOn({ service_tokens_per_minute: null, service_tokens_per_day: 7000, person_turns_per_day: 1000 });
    const answers = await Promise.all(
      Array.from({ length: 20 }, (_, n) => call(n % 2 === 0 ? s.ratee : other.ratee, 'coach_reserve', reserve(n % 2 === 0 ? s : other, 1000))),
    );
    assert.equal(answers.filter((answer) => answer.status === 200).length, 7);
    assert.ok(answers.filter((answer) => answer.status !== 200).every((answer) => answer.body.code === 'COACH_LIMIT_SERVICE'));
    assert.deepEqual(await counters(), { tokens: 7000, requests: 7, reservations: 7, turns: 7 });
  });

  test('twenty at once from one person with ten turns a day: ten are given', async () => {
    await coachOn({ service_tokens_per_minute: null });
    const answers = await Promise.all(Array.from({ length: 20 }, () => call(s.ratee, 'coach_reserve', reserve(s, 50))));
    assert.equal(answers.filter((answer) => answer.status === 200).length, 10);
    assert.ok(answers.filter((answer) => answer.status !== 200).every((answer) => answer.body.code === 'COACH_LIMIT_PERSON'));
    assert.equal((await counters()).turns, 10);
  });

  test('twenty at once inside one minute: what is given never passes the ceiling of 60 seconds', async () => {
    const answers = await Promise.all(
      Array.from({ length: 20 }, (_, n) => call(n % 2 === 0 ? s.ratee : other.ratee, 'coach_reserve', reserve(n % 2 === 0 ? s : other, 2000))),
    );
    assert.equal(answers.filter((answer) => answer.status === 200).length, 3);
    assert.ok(answers.filter((answer) => answer.status !== 200).every((answer) => answer.body.code === 'COACH_BUSY'));
    assert.equal((await counters()).tokens, 6000);
  });

  test('a reservation settled twice at once is given back once', async () => {
    await coachOn({ service_tokens_per_minute: null });
    const made = await ok(s.ratee, 'coach_reserve', reserve(s, 5000));
    const answers = await Promise.all(
      Array.from({ length: 8 }, () => call(s.ratee, 'coach_settle', { reservation: made.reservation, proof: PROOF, tokens: 1000 })),
    );
    assert.equal(answers.filter((answer) => answer.body.settled === true).length, 1);
    assert.equal((await counters()).tokens, 1000);
  });
});

describe('what the counters hold', () => {
  test('a person is counted under a digest salted for the day, not by any identifier', async () => {
    await ok(s.ratee, 'coach_reserve', reserve(s, 100));
    const text = JSON.stringify([
      await sql('select * from app.coach_person_days'), await sql('select * from app.coach_reservations'),
      await sql('select * from app.coach_days'), await sql('select * from app.coach_org_days'),
    ]);
    for (const value of [s.ratee.personId!, s.ratee.userId, s.ratee.sub, s.ratee.email, s.cycleId]) {
      assert.ok(!text.includes(value));
    }
    const [row] = await sql('select person_key from app.coach_person_days');
    const [salt] = await sql('select salt from app.coach_day_salts');
    assert.deepEqual(row.person_key, createHash('sha256').update(Buffer.concat([salt.salt, Buffer.from(s.ratee.sub)])).digest());
    assert.notDeepEqual(row.person_key, createHash('sha256').update(s.ratee.sub).digest(), 'not the bare subject');
  });

  test('when the day has passed its salt and its people are deleted on the next write; the day\'s totals stay for the meter', async () => {
    await ok(s.ratee, 'coach_reserve', reserve(s, 100));
    await sql(`update app.coach_day_salts set day = day - 1`);
    await sql(`update app.coach_person_days set day = day - 1`);
    await sql(`update app.coach_days set day = day - 1`);
    await sql(`update app.coach_org_days set day = day - 1`);
    await sql(`update app.coach_reservations set day = day - 1, made_at = made_at - interval '1 day'`);
    await ok(other.ratee, 'coach_reserve', reserve(other, 200));
    assert.deepEqual(await sql('select day = app.today() as today from app.coach_day_salts'), [{ today: true }]);
    assert.deepEqual(await sql('select day = app.today() as today, turns from app.coach_person_days'), [{ today: true, turns: 1 }]);
    assert.equal((await sql('select 1 from app.coach_reservations')).length, 1);
    assert.deepEqual(
      await sql('select day = app.today() as today, tokens::int, requests from app.coach_days order by day'),
      [{ today: false, tokens: 100, requests: 1 }, { today: true, tokens: 200, requests: 1 }],
    );
    assert.equal((await sql('select 1 from app.coach_org_days')).length, 2);
    // Older than the meter reads: gone too.
    await sql(`update app.coach_org_days set day = day - 3 where day < app.today()`);
    await sql(`update app.coach_days set day = day - 31 where day < app.today()`);
    await coachOnKeep();
    await ok(s.ratee, 'coach_reserve', reserve(s, 100));
    assert.equal((await sql('select 1 from app.coach_org_days where day < app.today()')).length, 0);
    assert.equal((await sql('select 1 from app.coach_days where day < app.today()')).length, 0);
  });

  test('useful or not is one more yes or one more no for the day, from a reader the coach is offered to', async () => {
    assert.deepEqual(await ok(s.ratee, 'coach_useful', { ws: s.ws.id, cycle_id: s.cycleId, useful: true }), { counted: true });
    await ok(s.ratee, 'coach_useful', { ws: s.ws.id, cycle_id: s.cycleId, useful: false });
    await ok(other.ratee, 'coach_useful', { ws: other.ws.id, cycle_id: other.cycleId, useful: true });
    assert.deepEqual(await sql('select useful_yes, useful_no, tokens::int, requests from app.coach_days'), [{ useful_yes: 2, useful_no: 1, tokens: 0, requests: 0 }]);
    for (const who of [s.owner, s.boss, s.peers[0]]) {
      await refused(who, 'coach_useful', { ws: s.ws.id, cycle_id: s.cycleId, useful: true }, 'COACH_OFF');
    }
    await refused(other.ratee, 'coach_useful', { ws: s.ws.id, cycle_id: s.cycleId, useful: true }, 'NOT_FOUND');
    await refused(s.ratee, 'coach_useful', { ws: s.ws.id, cycle_id: s.cycleId, useful: null }, 'VALIDATION_FAILED');
    assert.deepEqual(await sql('select day = app.today() as today, tokens::int, requests, limit_reached, useful_yes, useful_no from app.coach_usage()'), [
      { today: true, tokens: 0, requests: 0, limit_reached: false, useful_yes: 2, useful_no: 1 },
    ]);
  });
});

/** Lifts the ceiling of 60 seconds without emptying the counters. */
async function coachOnKeep(): Promise<void> {
  await sql('update app.coach_config set service_tokens_per_minute = null');
}
