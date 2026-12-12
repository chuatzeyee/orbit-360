// Who switches the coach on, and when: the operator for the service and for
// an organisation, a super administrator for the organisation, and the run
// while it is a draft. And what reviewers are told before they write.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { failure, one, sql, withPlan } from './helpers/db.ts';
import { lastAudit, ok, refused, trail, assertCounted } from './helpers/expect.ts';
import { activate, cycleBody, scene, type Scene } from './helpers/domain.ts';
import { call } from './helpers/rest.ts';
import { member, workspace } from './helpers/world.ts';
import {
  coachOff, coachOn, coachScene, coachSuite, MODEL, PROOF, PROVIDER, PROVIDER_FACTS, SUPPORT, switchOn,
} from './helpers/coach.ts';
import { AGREEMENTS } from './helpers/singapore.ts';
import { promptHash } from '../functions/coach/prompt.ts';

coachSuite();

const config = () => one('select * from app.coach_config');

describe('the operator', () => {
  test('the migrations leave the coach off, with nothing set and the ceilings below the free allowance', async () => {
    await coachOff();
    const row = await config();
    assert.deepEqual(
      [row.enabled, row.provider, row.model, row.proof_hash, row.evaluated_prompt, row.open_to_all],
      [false, null, null, null, null, false],
    );
    assert.deepEqual(
      [row.service_tokens_per_day, row.service_requests_per_day, row.service_tokens_per_minute, row.org_tokens_per_day, row.person_turns_per_day, row.request_tokens_max],
      [160000, 400, 7600, 80000, 10, 7500],
    );
    assert.equal((await failure('insert into app.coach_config (id) values (false)'))?.code, '23514', 'one row');
    assert.equal((await failure('update app.coach_config set enabled = true'))?.code, '23514', 'never on by a bare update');
  });

  test('on is refused until a provider, a proof and a matching evaluation are all there, in any order', async () => {
    await coachOff();
    const hash = await promptHash();
    assert.match((await failure('select app.coach_enable(true)'))!.message, /provider first/);
    await sql('select app.coach_set_provider($1, $2, $3, $4, $5)', [
      PROVIDER, PROVIDER_FACTS.providerName, PROVIDER_FACTS.providerPlaces, PROVIDER_FACTS.retentionLine, MODEL,
    ]);
    assert.match((await failure('select app.coach_enable(true)'))!.message, /proof first/);
    await sql('select app.coach_set_proof($1)', [PROOF]);
    assert.match((await failure('select app.coach_enable(true)'))!.message, /suite has not passed/);
    await sql('select app.coach_set_evaluated($1, $2, $3)', [PROVIDER, 'another/model', hash]);
    assert.match((await failure('select app.coach_enable(true)'))!.message, /suite has not passed/);
    await sql('select app.coach_set_evaluated($1, $2, $3)', [PROVIDER, MODEL, hash]);
    await sql('select app.coach_enable(true)');
    const row = await config();
    assert.equal(row.enabled, true);
    // The proof is kept as a digest only.
    assert.equal(row.proof_hash.length, 32);
    assert.ok(!JSON.stringify(row).includes(PROOF));
    for (const bad of [
      `select app.coach_set_provider('openai', 'x', 'y', 'z', 'm')`, `select app.coach_set_provider('groq', '', 'y', 'z', 'm')`,
      `select app.coach_set_proof('short')`, `select app.coach_set_evaluated('groq', 'm', 'not-a-digest')`,
    ]) {
      assert.ok(await failure(bad), bad);
    }
  });

  test('another model, another provider or off: the coach is off at once, and stays off until evaluated again', async () => {
    await coachOn();
    await sql('select app.coach_set_provider($1, $2, $3, $4, $5)', [PROVIDER, 'Groq', 'somewhere', 'It keeps nothing', 'another/model']);
    assert.equal((await config()).enabled, false);
    await coachOn();
    await sql('select app.coach_set_evaluated($1, $2, $3)', ['cloudflare', MODEL, await promptHash()]);
    assert.equal((await config()).enabled, false);
    await coachOn();
    await sql('select app.coach_enable(false)');
    assert.equal((await config()).enabled, false);
    const events = await sql(`select action from app.audit_logs where workspace_id is null and action like 'PLATFORM_COACH%' order by at desc limit 3`);
    assert.deepEqual(events.map((row) => row.action).sort(), ['PLATFORM_COACH_EVALUATED', 'PLATFORM_COACH_PROVIDER_SET', 'PLATFORM_COACH_SET']);
    await coachOn();
  });

  test('the ceilings are the operator\'s to set; the one of 60 seconds can be lifted', async () => {
    await sql('select app.coach_set_ceilings(220000, 400, null, 110000, 10)');
    const row = await config();
    assert.deepEqual([row.service_tokens_per_day, row.service_tokens_per_minute, row.org_tokens_per_day, row.request_tokens_max], [220000, null, 110000, 7500]);
    assert.ok(await failure('select app.coach_set_ceilings(null, 400, null, 110000, 10)'));
    await coachOn();
  });
});

describe('the organisation', () => {
  let s: Scene;
  let hr: Awaited<ReturnType<typeof member>>;

  before(async () => {
    await coachOn();
    s = await scene({ label: 'coach-org', until: 'DRAFT' });
    hr = await member(s.ws, 'HR_ADMIN');
  });

  test('super administrators alone read and set it; before the operator allows the organisation there is nothing to switch', async () => {
    assert.deepEqual(await ok(s.owner, 'coach_settings', { ws: s.ws.id }), {
      available: false, allowed: false, on: false, supportContact: null,
      providerName: null, providerPlaces: null, retentionLine: null, editCounter: 0,
    });
    for (const who of [hr, s.boss, s.ratee]) {
      await refused(who, 'coach_settings', { ws: s.ws.id }, 'FORBIDDEN');
      await refused(who, 'save_coach_settings', { ws: s.ws.id, body: JSON.stringify({ on: false, supportContact: null }), edit_counter: 0 }, 'FORBIDDEN');
      await refused(who, 'coach_meter', { ws: s.ws.id }, 'FORBIDDEN');
    }
    await refused(s.owner, 'save_coach_settings', { ws: s.ws.id, body: JSON.stringify({ on: true, supportContact: SUPPORT }), edit_counter: 0 }, 'COACH_OFF');
    await refused(s.owner, 'set_cycle_coach', { ws: s.ws.id, cycle_id: s.cycleId, coach: true }, 'COACH_OFF');
  });

  test('allowed by the operator, it is switched on with a support contact, and the trail says who switched and nothing more', async () => {
    await sql('select app.coach_allow($1, true)', [s.ws.id]);
    assert.deepEqual([(await lastAudit(s.ws.id)).action, (await lastAudit(s.ws.id)).facts], ['COACH_ALLOWED', { allowed: true }]);
    const offered = await ok(s.owner, 'coach_settings', { ws: s.ws.id });
    assert.deepEqual(offered, { available: true, allowed: true, on: false, supportContact: null, ...PROVIDER_FACTS, editCounter: 0 });

    const save = (body: unknown, edit_counter: number) => ({ ws: s.ws.id, body: JSON.stringify(body), edit_counter });
    for (const [body, path] of [
      [{ on: true, supportContact: null }, 'supportContact'], [{ on: true, supportContact: '   ' }, 'supportContact'],
      [{ on: 'yes', supportContact: SUPPORT }, 'on'], [{ supportContact: SUPPORT }, 'on'],
      [{ on: true, supportContact: 'x'.repeat(201) }, 'supportContact'], [{ on: true, supportContact: 'two\nlines' }, 'supportContact'],
      [{ on: true, supportContact: SUPPORT, allowed: true }, 'allowed'],
    ] as const) {
      const details = await refused(s.owner, 'save_coach_settings', save(body, 0), 'VALIDATION_FAILED');
      assert.equal(details.fields[0].path, path);
    }
    assert.deepEqual(await refused(s.owner, 'save_coach_settings', save({ on: true, supportContact: SUPPORT }, 7), 'CONFLICT'), { reason: 'STALE', editCounter: 0 });

    const on = await ok(s.owner, 'save_coach_settings', save({ on: true, supportContact: `  ${SUPPORT} ` }, 0));
    assert.deepEqual(on, { available: true, allowed: true, on: true, supportContact: SUPPORT, ...PROVIDER_FACTS, editCounter: 1 });
    const audit = await lastAudit(s.ws.id);
    assert.deepEqual([audit.action, audit.entity_type, audit.facts, audit.actor_person_id], ['COACH_SWITCHED_ON', 'WORKSPACE', {}, s.owner.personId]);
    // A changed contact is not a switch: no row.
    await ok(s.owner, 'save_coach_settings', save({ on: true, supportContact: 'Samaritans of Singapore' }, 1));
    assert.equal((await lastAudit(s.ws.id)).seq, audit.seq);
    assert.equal((await failure(`update app.workspace_coach set support_contact = null where workspace_id = $1`, [s.ws.id]))?.code, '23514', 'never on without a contact');
    await assertCounted(s.ws.id);
  });

  test('a run takes the coach while it is a draft, by a super administrator and nobody else, and says so in its summary', async () => {
    const before_ = await ok(s.owner, 'cycle', { ws: s.ws.id, cycle_id: s.cycleId });
    assert.equal(before_.coach, false);
    // An HR administrator runs the cycle but does not choose where feedback is sent.
    for (const who of [hr, s.boss, s.ratee]) {
      await refused(who, 'set_cycle_coach', { ws: s.ws.id, cycle_id: s.cycleId, coach: true }, 'FORBIDDEN');
    }
    assert.equal((await one('select coach from app.cycles where id = $1', [s.cycleId])).coach, false);
    hr = s.owner;
    const set = await ok(hr, 'set_cycle_coach', { ws: s.ws.id, cycle_id: s.cycleId, coach: true });
    assert.equal(set.coach, true);
    const audit = await lastAudit(s.ws.id);
    assert.deepEqual([audit.action, audit.entity_type, audit.entity_id, audit.facts], ['CYCLE_COACH_SET', 'CYCLE', s.cycleId, { coach: true }]);
    // Saying the same again changes nothing and writes nothing.
    await ok(hr, 'set_cycle_coach', { ws: s.ws.id, cycle_id: s.cycleId, coach: true });
    assert.equal((await lastAudit(s.ws.id)).seq, audit.seq);
    const listed = await ok(s.owner, 'cycles', { ws: s.ws.id });
    assert.equal(listed.items.find((each: any) => each.id === s.cycleId).coach, true);
    await ok(hr, 'set_cycle_coach', { ws: s.ws.id, cycle_id: s.cycleId, coach: false });
    await ok(hr, 'set_cycle_coach', { ws: s.ws.id, cycle_id: s.cycleId, coach: true });
    await refused(hr, 'set_cycle_coach', { ws: s.ws.id, cycle_id: s.cycleId, coach: null }, 'VALIDATION_FAILED');
  });

  test('a new run may say it at once; a refusal of the flag makes no run', () => withPlan({ max_open_cycles: 10 }, async () => {
    const made = await ok(s.owner, 'create_cycle', { ws: s.ws.id, body: JSON.stringify(cycleBody(s.survey.versionId, { coach: true })) });
    assert.equal(made.coach, true);
    assert.equal((await one('select coach from app.cycles where id = $1', [made.id])).coach, true);
    assert.deepEqual((await trail(s.ws.id)).slice(-2).map((row) => row.action), ['CYCLE_CREATED', 'CYCLE_COACH_SET']);
    const plain = await ok(s.owner, 'create_cycle', { ws: s.ws.id, body: JSON.stringify(cycleBody(s.survey.versionId, { coach: false })) });
    assert.equal(plain.coach, false);
    const details = await refused(s.owner, 'create_cycle', { ws: s.ws.id, body: JSON.stringify(cycleBody(s.survey.versionId, { coach: 'yes' })) }, 'VALIDATION_FAILED');
    assert.equal(details.fields[0].path, 'coach');
    // An HR administrator may make a run, but not one with the coach: no run is made.
    const admin = await member(s.ws, 'HR_ADMIN');
    const runs = async () => (await one('select count(*)::int as n from app.cycles where workspace_id = $1', [s.ws.id])).n;
    const hadRuns = await runs();
    await refused(admin, 'create_cycle', { ws: s.ws.id, body: JSON.stringify(cycleBody(s.survey.versionId, { coach: true })) }, 'FORBIDDEN');
    assert.equal(await runs(), hadRuns);
    assert.equal((await ok(admin, 'create_cycle', { ws: s.ws.id, body: JSON.stringify(cycleBody(s.survey.versionId, { coach: false })) })).coach, false);

    const other = await scene({ label: 'coach-none', until: 'DRAFT' });
    const count = async () => (await one('select count(*)::int as n from app.cycles where workspace_id = $1', [other.ws.id])).n;
    const had = await count();
    const rows = (await trail(other.ws.id)).length;
    await refused(other.owner, 'create_cycle', { ws: other.ws.id, body: JSON.stringify(cycleBody(other.survey.versionId, { coach: true })) }, 'COACH_OFF');
    assert.equal(await count(), had);
    assert.equal((await trail(other.ws.id)).length, rows);
    await assertCounted(other.ws.id);
    await assertCounted(s.ws.id);
  }));

  test('once the run has started the choice is fixed, for every function and for the table itself', async () => {
    await activate(s);
    assert.deepEqual(await refused(hr, 'set_cycle_coach', { ws: s.ws.id, cycle_id: s.cycleId, coach: false }, 'CYCLE_NOT_DRAFT'), { status: 'ACTIVE' });
    assert.equal((await failure('update app.cycles set coach = false where id = $1', [s.cycleId]))?.code, 'ORBCC');
    const without = await scene({ label: 'coach-late' });
    await switchOn(without);
    await refused(without.owner, 'set_cycle_coach', { ws: without.ws.id, cycle_id: without.cycleId, coach: true }, 'CYCLE_NOT_DRAFT');
    assert.equal((await failure('update app.cycles set coach = true where id = $1', [without.cycleId]))?.code, 'ORBCC');
    // And never on in an organisation whose switch is off, whatever writes it.
    const off = await scene({ label: 'coach-org-off', until: 'DRAFT' });
    assert.equal((await failure('update app.cycles set coach = true where id = $1', [off.cycleId]))?.code, 'ORBCC');
  });

  test('reviewers and the reviewee are told in the notice, and on each review, where the answers may be sent', async () => {
    const notice = await ok(s.peers[0], 'cycle_notice', { ws: s.ws.id, cycle_id: s.cycleId });
    assert.deepEqual(notice.coach, PROVIDER_FACTS);
    assert.equal(notice.purpose, 'DEVELOPMENT');
    assert.deepEqual((await ok(s.ratee, 'cycle_notice', { ws: s.ws.id, cycle_id: s.cycleId })).coach, PROVIDER_FACTS);
    const review = await ok(s.peers[0], 'my_assignment', { ws: s.ws.id, assignment_id: s.assignment.peer0 });
    assert.deepEqual(review.coach, PROVIDER_FACTS);
    assert.equal(review.id, s.assignment.peer0);
    // A run without the flag says null, and a stranger to the run is still told nothing.
    const plain = await scene({ label: 'coach-plain' });
    assert.equal((await ok(plain.peers[0], 'cycle_notice', { ws: plain.ws.id, cycle_id: plain.cycleId })).coach, null);
    assert.equal((await ok(plain.peers[0], 'my_assignment', { ws: plain.ws.id, assignment_id: plain.assignment.peer0 })).coach, null);
    const stranger = await member(s.ws, 'STAFF');
    await refused(stranger, 'cycle_notice', { ws: s.ws.id, cycle_id: s.cycleId }, 'NOT_FOUND');
    await refused(stranger, 'my_assignment', { ws: s.ws.id, assignment_id: s.assignment.peer0 }, 'NOT_FOUND');
    assert.equal((await call(null, 'cycle_notice', { ws: s.ws.id, cycle_id: s.cycleId })).status, 401);
  });

  test('off takes effect at once for every run, and the operator can take the organisation\'s leave back', async () => {
    const live = await coachScene({ label: 'coach-live' });
    const status = () => ok(live.ratee, 'coach_status', { ws: live.ws.id, cycle_id: live.cycleId });
    assert.deepEqual(await status(), { offered: true, ...PROVIDER_FACTS, supportContact: SUPPORT });
    const settings = await ok(live.owner, 'coach_settings', { ws: live.ws.id });
    await ok(live.owner, 'save_coach_settings', { ws: live.ws.id, body: JSON.stringify({ on: false, supportContact: SUPPORT }), edit_counter: settings.editCounter });
    assert.equal((await lastAudit(live.ws.id)).action, 'COACH_SWITCHED_OFF');
    const none = { offered: false, providerName: null, providerPlaces: null, retentionLine: null, supportContact: null };
    assert.deepEqual(await status(), none);
    await ok(live.owner, 'save_coach_settings', { ws: live.ws.id, body: JSON.stringify({ on: true, supportContact: SUPPORT }), edit_counter: settings.editCounter + 1 });
    assert.equal((await status()).offered, true);
    await sql('select app.coach_allow($1, false)', [live.ws.id]);
    assert.deepEqual(await status(), none);
    assert.equal((await ok(live.owner, 'coach_settings', { ws: live.ws.id })).available, false);
    await sql('select app.coach_open_to_all(true)');
    assert.equal((await status()).offered, true);
    await sql('select app.coach_open_to_all(false)');
    await sql('select app.coach_allow($1, true)', [live.ws.id]);
    await sql('select app.coach_enable(false)');
    assert.deepEqual(await status(), none);
    await coachOn();
    assert.equal((await status()).offered, true);
    // Offered to the reader of a released report alone.
    for (const who of [live.owner, live.boss, live.peers[0]]) {
      assert.deepEqual(await ok(who, 'coach_status', { ws: live.ws.id, cycle_id: live.cycleId }), none);
    }
    const unreleased = await coachScene({ label: 'coach-held', release: false });
    assert.deepEqual(await ok(unreleased.ratee, 'coach_status', { ws: unreleased.ws.id, cycle_id: unreleased.cycleId }), none);
    const noFlag = await coachScene({ label: 'coach-unflagged', flag: false });
    assert.deepEqual(await ok(noFlag.ratee, 'coach_status', { ws: noFlag.ws.id, cycle_id: noFlag.cycleId }), none);
  });
});

describe('the provider a run\'s reviewers were told', () => {
  const none = { offered: false, providerName: null, providerPlaces: null, retentionLine: null, supportContact: null };

  test('is written on the run when it starts, and the notice keeps saying it whatever the operator names later', async () => {
    await coachOn();
    const told = await coachScene({ label: 'coach-told' });
    const row = await one('select coach, coach_told from app.cycles where id = $1', [told.cycleId]);
    assert.deepEqual(row.coach_told, { provider: PROVIDER, ...PROVIDER_FACTS });
    assert.equal((await failure(`update app.cycles set coach_told = coach_told || '{"provider":"cloudflare"}' where id = $1`, [told.cycleId]))?.code, 'ORBCC');
    const draft = await scene({ label: 'coach-told-draft', until: 'DRAFT' });
    await switchOn(draft);
    await ok(draft.owner, 'set_cycle_coach', { ws: draft.ws.id, cycle_id: draft.cycleId, coach: true });
    assert.equal((await one('select coach_told from app.cycles where id = $1', [draft.cycleId])).coach_told, null, 'a draft has told nobody');

    // The operator swaps to the other provider, evaluated and on.
    const hash = await promptHash();
    const other = ['Cloudflare', 'the United States and other countries where Cloudflare operates', 'Cloudflare keeps nothing'];
    await sql('select app.coach_set_provider($1, $2, $3, $4, $5)', ['cloudflare', ...other, '@cf/openai/gpt-oss-120b']);
    await sql('select app.coach_set_evaluated($1, $2, $3)', ['cloudflare', '@cf/openai/gpt-oss-120b', hash]);
    await sql('select app.coach_enable(true)');
    assert.equal((await config()).enabled, true);

    // The run that was told Groq: not offered, nothing reserved, and its notice still says Groq.
    assert.deepEqual(await ok(told.ratee, 'coach_status', { ws: told.ws.id, cycle_id: told.cycleId }), none);
    const reserved = await call(told.ratee, 'coach_reserve', {
      ws: told.ws.id, cycle_id: told.cycleId, proof: PROOF, provider: 'cloudflare', model: '@cf/openai/gpt-oss-120b', prompt_hash: hash, tokens: 100,
    });
    assert.deepEqual([reserved.status, reserved.body.code], [403, 'COACH_OFF']);
    await refused(told.ratee, 'coach_useful', { ws: told.ws.id, cycle_id: told.cycleId, useful: true }, 'COACH_OFF');
    assert.deepEqual((await ok(told.peers[0], 'cycle_notice', { ws: told.ws.id, cycle_id: told.cycleId })).coach, PROVIDER_FACTS);
    // The draft is told the new one, and a run that starts now is offered it.
    assert.equal((await ok(draft.owner, 'cycle_notice', { ws: draft.ws.id, cycle_id: draft.cycleId })).coach.providerName, 'Cloudflare');
    await activate(draft);
    assert.equal((await one('select coach_told from app.cycles where id = $1', [draft.cycleId])).coach_told.provider, 'cloudflare');

    // Back to what the first run was told: offered again. Another place or another sentence alone: not offered.
    await coachOn();
    assert.equal((await ok(told.ratee, 'coach_status', { ws: told.ws.id, cycle_id: told.cycleId })).offered, true);
    await coachOn({ provider_places: 'the United States, Canada and Saudi Arabia' });
    assert.deepEqual(await ok(told.ratee, 'coach_status', { ws: told.ws.id, cycle_id: told.cycleId }), none);
    await coachOn({ retention_line: 'Groq keeps them for a year' });
    assert.deepEqual(await ok(told.ratee, 'coach_status', { ws: told.ws.id, cycle_id: told.cycleId }), none);
    await coachOn();
  });

  test('a run that starts while the coach is off for the organisation starts without it, and never gains it', async () => {
    await coachOn();
    const late = await scene({ label: 'coach-off-at-start', until: 'DRAFT' });
    await switchOn(late);
    await ok(late.owner, 'set_cycle_coach', { ws: late.ws.id, cycle_id: late.cycleId, coach: true });
    const settings = await ok(late.owner, 'coach_settings', { ws: late.ws.id });
    await ok(late.owner, 'save_coach_settings', { ws: late.ws.id, body: JSON.stringify({ on: false, supportContact: SUPPORT }), edit_counter: settings.editCounter });
    await activate(late);
    assert.deepEqual(await one('select coach, coach_told from app.cycles where id = $1', [late.cycleId]), { coach: false, coach_told: null });
    assert.equal((await ok(late.peers[0], 'cycle_notice', { ws: late.ws.id, cycle_id: late.cycleId })).coach, null);
    assert.equal((await ok(late.owner, 'cycle', { ws: late.ws.id, cycle_id: late.cycleId })).coach, false);
    await ok(late.owner, 'save_coach_settings', { ws: late.ws.id, body: JSON.stringify({ on: true, supportContact: SUPPORT }), edit_counter: settings.editCounter + 1 });
    assert.equal((await failure('update app.cycles set coach = true where id = $1', [late.cycleId]))?.code, 'ORBCC');
  });
});

describe('the counters of an earlier day', () => {
  test('are deleted by the next call of anybody, not only by the next reader of the coach', async () => {
    await coachOn();
    const live = await coachScene({ label: 'coach-sweep' });
    const left = async () => (await one(
      `select (select count(*)::int from app.coach_day_salts) as salts,
              (select count(*)::int from app.coach_person_days) as people,
              (select count(*)::int from app.coach_reservations) as reservations,
              (select count(*)::int from app.coach_org_days) as org_days`,
    ));
    const age = async () => {
      await ok(live.ratee, 'coach_reserve', {
        ws: live.ws.id, cycle_id: live.cycleId, proof: PROOF, provider: PROVIDER, model: MODEL, prompt_hash: await promptHash(), tokens: 500,
      });
      assert.deepEqual(await left(), { salts: 1, people: 1, reservations: 1, org_days: 1 });
      // Three days pass and nobody reserves anything.
      await sql(`update app.coach_day_salts set day = day - 3`);
      await sql(`update app.coach_person_days set day = day - 3`);
      await sql(`update app.coach_org_days set day = day - 3`);
      await sql(`update app.coach_reservations set day = day - 3, made_at = made_at - interval '3 days'`);
    };
    const gone = { salts: 0, people: 0, reservations: 0, org_days: 0 };
    // Somebody who has nothing to do with the coach signs in.
    await age();
    await ok(live.peers[0], 'session');
    assert.deepEqual(await left(), gone, 'after a sign-in');
    // An administrator opens the dashboard.
    await age();
    await ok(live.owner, 'admin_home', { ws: live.ws.id });
    assert.deepEqual(await left(), gone, 'after the dashboard');
    // The reader looks whether the coach is offered, the administrator at the meter, a reader says it was useful.
    for (const look of [
      () => ok(live.ratee, 'coach_status', { ws: live.ws.id, cycle_id: live.cycleId }),
      () => ok(live.owner, 'coach_meter', { ws: live.ws.id }),
      () => ok(live.ratee, 'coach_useful', { ws: live.ws.id, cycle_id: live.cycleId, useful: true }),
    ]) {
      await age();
      await look();
      assert.deepEqual(await left(), gone);
    }
    // Today's are kept: the person's ceiling needs them until the day ends.
    await ok(live.ratee, 'coach_reserve', {
      ws: live.ws.id, cycle_id: live.cycleId, proof: PROOF, provider: PROVIDER, model: MODEL, prompt_hash: await promptHash(), tokens: 500,
    });
    await ok(live.peers[0], 'session');
    assert.deepEqual(await left(), { salts: 1, people: 1, reservations: 1, org_days: 1 });
  });
});

describe('the meter', () => {
  test('yesterday as a quarter of the ceiling, never today, never a count, and nothing where fewer than three could have used it', async () => {
    const one_ = await coachScene({ label: 'coach-meter' });
    const meter = () => ok(one_.owner, 'coach_meter', { ws: one_.ws.id });
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    assert.deepEqual(await meter(), { day: yesterday, band: null, serviceLimitReached: false });
    await sql(`insert into app.coach_org_days (workspace_id, day, tokens) values ($1, app.today(), 79000), ($1, app.today() - 1, 30000)`, [one_.ws.id]);
    await sql(`insert into app.coach_days (day, tokens, requests, limit_reached) values (app.today() - 1, 160000, 30, true)`);
    // One reader has a report: any band would say who.
    assert.deepEqual(await meter(), { day: yesterday, band: null, serviceLimitReached: true });
    await sql('delete from app.coach_days');

    // With three readers the band shows: 30,000 of 80,000 is the second quarter.
    const three = await coachScene({ label: 'coach-meter-3', moreReaders: 2 });
    const band = async () => (await ok(three.owner, 'coach_meter', { ws: three.ws.id })).band;
    assert.deepEqual(await ok(three.owner, 'coach_meter', { ws: three.ws.id }), { day: yesterday, band: 0, serviceLimitReached: false });
    await sql(`insert into app.coach_org_days (workspace_id, day, tokens) values ($1, app.today(), 79000), ($1, app.today() - 1, 30000)`, [three.ws.id]);
    assert.equal(await band(), 2);
    for (const [tokens, expected] of [[0, 0], [1, 1], [20000, 1], [20001, 2], [40001, 3], [60001, 4], [500000, 4]]) {
      await sql('update app.coach_org_days set tokens = $2 where workspace_id = $1 and day = app.today() - 1', [three.ws.id, tokens]);
      assert.equal(await band(), expected, `${tokens}`);
    }
    const text = JSON.stringify(await ok(three.owner, 'coach_meter', { ws: three.ws.id }));
    assert.ok(!text.includes('79000') && !/tokens|requests|turns/.test(text));

    // Reports released long ago hide nobody: once two of the three were
    // released more than 30 days back, a band would point at the third.
    await sql('alter table app.cycles disable trigger user');
    try {
      await sql(`update app.cycles set results_release_changed_at = now() - interval '31 days' where id = $1`, [three.cycleId]);
    } finally {
      await sql('alter table app.cycles enable trigger user');
    }
    assert.equal(await band(), null);
    await sql('alter table app.cycles disable trigger user');
    try {
      await sql(`update app.cycles set results_release_changed_at = now() - interval '29 days' where id = $1`, [three.cycleId]);
    } finally {
      await sql('alter table app.cycles enable trigger user');
    }
    assert.equal(await band(), 4);
  });
});

describe('the agreements', () => {
  test('sg-3 is current for both texts, and an organisation that accepted sg-2 is asked again', async () => {
    assert.deepEqual(AGREEMENTS, { terms: 'sg-3', dpa: 'sg-3' });
    assert.deepEqual(await sql('select kind, version, is_current from app.agreement_versions order by kind, version'), [
      { kind: 'dpa', version: 'sg-2', is_current: false }, { kind: 'dpa', version: 'sg-3', is_current: true },
      { kind: 'terms', version: 'sg-2', is_current: false }, { kind: 'terms', version: 'sg-3', is_current: true },
    ]);
    const A = await workspace('coach-asked');
    await sql(`update app.workspace_data_protection set terms_version = 'sg-2', dpa_version = 'sg-2' where workspace_id = $1`, [A.id]);
    assert.equal((await ok(A.owner, 'session')).memberships[0].needsAgreement, true);
    await refused(A.owner, 'accept_agreement', { ws: A.id, body: JSON.stringify({ inSingapore: true, terms: 'sg-2', dpa: 'sg-2' }) }, 'VALIDATION_FAILED');
    const accepted = await ok(A.owner, 'accept_agreement', { ws: A.id, body: JSON.stringify({ inSingapore: true, ...AGREEMENTS }) });
    assert.deepEqual([accepted.needsAgreement, accepted.agreement.terms, accepted.agreement.dpa], [false, 'sg-3', 'sg-3']);
  });
});
