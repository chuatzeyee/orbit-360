// Attack: the Singapore rule and what was built with it. Register from abroad
// by lying about the country, write somebody else's acceptance, read or close
// another organisation's requests, take another person's words with my_data,
// say for somebody else that they saw a notice, or make the deletion delete
// what is not due.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, sql, withSettings } from '../helpers/db.ts';
import { faultCount, ok, refused, stopped } from '../helpers/expect.ts';
import { account } from '../helpers/personas.ts';
import { call } from '../helpers/rest.ts';
import { review, scene, type Scene } from '../helpers/domain.ts';
import { declaration, declared, from, OFFICER } from '../helpers/singapore.ts';
import { newId } from '../helpers/tokens.ts';
import { argsFor, functions, member, slug, snapshot, suite, world, type World } from '../helpers/world.ts';

suite();

let w: World;
before(async () => {
  w = await world();
});

const NEW = [
  'accept_agreement', 'acknowledge_notice', 'close_data_request', 'cycle_notice', 'my_notices', 'data_protection', 'data_requests',
  'my_data', 'my_data_requests', 'request_data', 'save_data_protection', 'set_cycle_purpose',
];
const OPERATOR = [
  'set_operator_contact', 'set_geo', 'set_abroad_use', 'geo_watch', 'retire_due', 'retention_watch',
  'breach_contacts', 'notify_workspace', 'sweep_if_due', 'note_country', 'request_country', 'country_refusal',
];
const workspaces = async () => (await one('select count(*) as n from app.workspaces')).n;

describe('saying a country that is not the one the gateway gave', () => {
  test('registration mode: no header but the gateway\'s, no argument and no line of the declaration moves the country', async () => {
    const who = await account({ label: 'abroad' });
    const count = await workspaces();
    const faults = await faultCount();
    await withSettings({ geo_mode: 'registration' }, async () => {
      const args = () => ({ name: 'Abroad', slug: slug('abroad') });
      // Other headers that say Singapore, beside a gateway header that says otherwise or nothing.
      for (const headers of [
        { 'cf-ipcountry': 'MY', 'x-country': 'SG', 'x-forwarded-for': '8.8.8.8', 'x-vercel-ip-country': 'SG', 'cloudfront-viewer-country': 'SG' },
        { 'cf-ipcountry': 'MY', 'x-cf-ipcountry': 'SG', 'cf-ipcountry-override': 'SG', 'x-real-ip': '1.1.1.1', forwarded: 'for=1.1.1.1' },
      ]) {
        await refused(who, 'create_workspace', args(), 'OUTSIDE_SINGAPORE', { headers });
      }
      await refused(who, 'create_workspace', args(), 'COUNTRY_UNKNOWN', { headers: { 'x-country': 'SG', 'cf_ipcountry': 'SG', 'x-cf-ipcountry': 'SG' } });
      // Values of the gateway's header that are not Singapore, however they are dressed.
      for (const value of ['SGP', 'S', 'SG;MY', 'SG MY', ' SG', 'SG ', 'S G', 'Singapore', '702', 'ＳＧ', 'ЅG', "SG'--", 'SG%00', '*', 'XX', 'T1', 'MY,SG']) {
        const answer = await call(who, 'create_workspace', args(), { headers: { 'cf-ipcountry': encodeURI(value) === value ? value : encodeURIComponent(value) } });
        assert.ok(['OUTSIDE_SINGAPORE', 'COUNTRY_UNKNOWN'].includes(answer.body?.code), `${value}: HTTP ${answer.status} ${JSON.stringify(answer.body)}`);
        assert.equal(answer.status, 403, value);
      }
      // The declaration says where the organisation is; it does not say where the request is from.
      // It takes no line about that at all, and one that passes is still refused for the country.
      for (const extra of [{ country: 'SG' }, { acceptedCountry: 'SG' }, { 'cf-ipcountry': 'SG' }]) {
        await refused(who, 'create_workspace', { ...args(), declaration: declaration(extra) }, 'VALIDATION_FAILED', from('MY'));
      }
      await refused(who, 'create_workspace', args(), 'OUTSIDE_SINGAPORE', from('MY'));
      // An argument the function does not have is a function that does not exist.
      for (const extra of [{ country: 'SG' }, { geo: 'SG' }, { 'cf-ipcountry': 'SG' }]) {
        await stopped(who, 'create_workspace', { ...args(), declaration: declaration(), ...extra }, 404, from('MY'));
      }
    });
    assert.equal(await workspaces(), count, 'nothing was registered');
    assert.equal(await faultCount(), faults);
  });

  test('the limit, stated: with no gateway in front, as in this harness, the header is whatever the client wrote', async () => {
    // On the hosted project the gateway is believed to write this header over the client's.
    // That was not observed; until it is, the operator leaves geo_mode at observe. See the README.
    const who = await account({ label: 'forger' });
    await withSettings({ geo_mode: 'registration' }, async () => {
      const made = await ok(who, 'create_workspace', { name: 'Forged', slug: slug('forged') }, from('SG'));
      assert.equal((await one('select accepted_country from app.workspace_data_protection where workspace_id = $1', [made.id])).accepted_country, 'SG');
    });
  });

  test('abroad_use sg: the gate stops every way of sending a call from outside, and the method does not matter', async () => {
    await withSettings({ abroad_use: 'sg' }, async () => {
      for (const options of [
        { headers: { 'cf-ipcountry': 'MY', 'x-country': 'SG' } }, { headers: { 'cf-ipcountry': 'MY' }, method: 'GET', path: `/rpc/me?ws=${w.A.id}` },
        { headers: { 'cf-ipcountry': 'SGP' } }, { headers: { 'x-forwarded-for': '1.1.1.1' } },
      ]) {
        const answer = await call(w.staffA, 'me', { ws: w.A.id }, options);
        // A GET is refused as a method before the country is looked at; either way nothing is answered.
        assert.ok(['OUTSIDE_SINGAPORE', 'COUNTRY_UNKNOWN', 'METHOD_NOT_ALLOWED'].includes(answer.body.message), JSON.stringify(answer.body));
        assert.equal(answer.status, answer.body.message === 'METHOD_NOT_ALLOWED' ? 405 : 403);
      }
      // The functions that stay open abroad give nothing they do not give at home.
      await refused(w.staffA, 'my_data', { ws: w.B.id }, 'NOT_FOUND', from('MY'));
      await refused(w.superB, 'leave_workspace', { ws: w.A.id }, 'NOT_FOUND', from('MY'));
    });
  });
});

describe('the doors', () => {
  test('nobody without a token reaches any of the twelve new functions', async () => {
    const all = functions().map((rpc) => rpc.name);
    assert.deepEqual(NEW.filter((name) => !all.includes(name)), []);
    for (const rpc of functions().filter((each) => NEW.includes(each.name))) {
      const answer = await call(null, rpc.name, argsFor(rpc, { ws: w.A.id, cycle_id: newId(), id: newId(), body: '{}', filter: '{}', edit_counter: 0, purpose: 'BOTH' }));
      assert.equal(answer.status, 401, `${rpc.name}: ${JSON.stringify(answer.body)}`);
    }
  });

  test('what the operator runs has no door at all, and no table of it is granted to anyone', async () => {
    for (const name of OPERATOR) {
      for (const who of [null, w.stranger, w.superA]) {
        const answer = await call(who, name, {});
        assert.ok([401, 404].includes(answer.status), `${name}: HTTP ${answer.status}`);
      }
      const open = await sql(
        `select p.oid::regprocedure::text as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname in ('app', 'gate') and p.proname = $1
           and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))`, [name],
      );
      assert.deepEqual(open, [], name);
    }
    assert.equal((await one(`select count(*) as n from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = any($1)`, [OPERATOR])).n, OPERATOR.length);
    const granted = await sql(
      `select table_schema, table_name, grantee, privilege_type from information_schema.role_table_grants
       where table_schema in ('app', 'gate') and grantee in ('anon', 'authenticated', 'PUBLIC')`,
    );
    assert.deepEqual(granted, []);
    for (const table of ['workspace_data_protection', 'agreement_versions', 'data_requests', 'geo_seen']) {
      const row = await one(`select relrowsecurity as rls, (select count(*) from pg_policy where polrelid = c.oid) as policies from pg_class c where c.oid = $1::regclass`, [`app.${table}`]);
      assert.deepEqual(row, { rls: true, policies: 0 }, table);
      for (const who of [null, w.superA]) {
        const answer = await call(who, table, {}, { method: 'GET', path: `/${table}` });
        assert.ok([401, 404].includes(answer.status), `${table}: HTTP ${answer.status}`);
      }
    }
  });
});

describe('an acceptance that is not one\'s own to write', () => {
  test('when, by whom and from where are the server\'s: a declaration that states them changes nothing', async () => {
    const who = await account({ label: 'backdater' });
    const count = await workspaces();
    for (const extra of [
      { acceptedAt: '2020-01-01T00:00:00Z' }, { accepted_at: '2020-01-01T00:00:00Z' }, { acceptedBy: w.superB.personId },
      { acceptedCountry: 'SG' }, { declaredSingapore: true }, { operatorNotice: 'Pay here' }, { editCounter: 99 },
    ]) {
      const details = await refused(who, 'create_workspace', { name: 'Backdated', slug: slug('backdated'), declaration: declaration(extra) }, 'VALIDATION_FAILED', from('ID'));
      assert.equal(details.fields[0].path, 'declaration');
    }
    assert.equal(await workspaces(), count);
    const made = await ok(who, 'create_workspace', { name: 'Backdated', slug: slug('backdated') }, from('ID'));
    const row = await one(
      `select accepted_country, accepted_at > now() - interval '1 minute' as lately, operator_notice, edit_counter,
              (select user_id from app.people where id = accepted_by) as by_user
       from app.workspace_data_protection where workspace_id = $1`, [made.id],
    );
    assert.deepEqual(row, { accepted_country: 'ID', lately: true, operator_notice: null, edit_counter: 0, by_user: who.userId });
  });

  test('a declaration that is not the text of one object, or is true only loosely, registers nothing', async () => {
    const who = await account({ label: 'loose' });
    const count = await workspaces();
    const faults = await faultCount();
    for (const value of [
      [declared()], 'true', '[]', '"sg-2"', `[${declaration()}]`, `${declaration()} x`, `{"inSingapore":true`,
      declaration({ inSingapore: 'true' }), declaration({ inSingapore: 1 }), declaration({ inSingapore: [true] }), declaration({ inSingapore: null }),
      declaration({ terms: ['sg-2'] }), declaration({ dpa: 'SG-2' }), declaration({ terms: 'sg-2 ' }), declaration({ terms: 'sg-3' }),
      declaration({ officer: 'dpo@orbit.test' }), declaration({ officer: [OFFICER] }), declaration({ officer: { ...OFFICER, email: 'a@orbit.test\nbcc: x@orbit.test' } }),
      declaration({ officer: { ...OFFICER, name: '<script>alert(1)</script>\u0007' } }),
      declaration({ retentionMonths: '24' }), declaration({ retentionMonths: 0 }), declaration({ retentionMonths: -24 }),
      declaration({ retentionMonths: 24.5 }), declaration({ retentionMonths: 1e9 }), declaration({ retentionMonths: [24] }),
    ]) {
      const answer = await call(who, 'create_workspace', { name: 'Loose', slug: slug('loose'), declaration: value });
      assert.ok(answer.status >= 400 && answer.status < 500, `${JSON.stringify(value).slice(0, 80)}: HTTP ${answer.status} ${JSON.stringify(answer.body)}`);
    }
    assert.equal(await workspaces(), count);
    assert.equal(await faultCount(), faults);
  });

  test('only a super administrator accepts or names the officer, in their own organisation, and never a version that is not current', async () => {
    const digest = await snapshot(w.A.id);
    const accept = JSON.stringify({ inSingapore: true, terms: 'sg-2', dpa: 'sg-2' });
    const save = JSON.stringify({ officer: { name: 'Mine Now', email: 'mine@orbit.test' }, retentionMonths: 6 });
    for (const who of [w.hrA, w.managerA, w.staffA]) {
      await refused(who, 'accept_agreement', { ws: w.A.id, body: accept }, 'FORBIDDEN');
      await refused(who, 'save_data_protection', { ws: w.A.id, body: save, edit_counter: 0 }, 'FORBIDDEN');
    }
    for (const who of [w.superB, w.stranger, w.invited, w.hrSecond]) {
      await refused(who, 'accept_agreement', { ws: w.A.id, body: accept }, 'NOT_FOUND');
      await refused(who, 'save_data_protection', { ws: w.A.id, body: save, edit_counter: 0 }, 'NOT_FOUND');
      await refused(who, 'data_protection', { ws: w.A.id }, 'NOT_FOUND');
    }
    for (const body of [
      { inSingapore: true, terms: 'sg-0', dpa: 'sg-2' }, { inSingapore: true, terms: 'sg-2', dpa: 'sg-9' },
      { inSingapore: false, terms: 'sg-2', dpa: 'sg-2' }, { inSingapore: 'yes', terms: 'sg-2', dpa: 'sg-2' }, { terms: 'sg-2', dpa: 'sg-2' },
    ]) {
      await refused(w.superA, 'accept_agreement', { ws: w.A.id, body: JSON.stringify(body) }, 'VALIDATION_FAILED');
    }
    // A period short enough to delete everything tomorrow is the super administrator's to choose, and nobody else's: 6 is the least.
    for (const retentionMonths of [0, 1, 5, -6, 6.5, '6', null]) {
      await refused(w.superA, 'save_data_protection', { ws: w.A.id, body: JSON.stringify({ officer: OFFICER, retentionMonths }), edit_counter: 0 }, 'VALIDATION_FAILED');
    }
    assert.equal(await snapshot(w.A.id), digest);
  });
});

describe('requests and notices across the wall', () => {
  let a: Scene;
  let b: Scene;
  let requestB: string;
  before(async () => {
    a = await scene({ label: 'wall-a', noticeSeen: false });
    b = await scene({ label: 'wall-b', noticeSeen: false });
    requestB = (await ok(b.ratee, 'request_data', { ws: b.ws.id, body: '{"kind":"ACCESS","text":"Mine, in B."}' })).id;
  });

  test('a request of another organisation cannot be closed, listed or told from none; nor one\'s own by the one who made it', async () => {
    const digest = await snapshot(b.ws.id);
    const body = '{"outcome":"DONE"}';
    const real = await call(a.owner, 'close_data_request', { ws: a.ws.id, id: requestB, body });
    const none = await call(a.owner, 'close_data_request', { ws: a.ws.id, id: newId(), body });
    assert.equal(real.body.code, 'NOT_FOUND');
    assert.deepEqual(real.body, none.body);
    await refused(a.owner, 'close_data_request', { ws: b.ws.id, id: requestB, body }, 'NOT_FOUND');
    assert.deepEqual(await ok(a.owner, 'data_requests', { ws: a.ws.id, filter: '{}' }), { items: [], total: 0 });
    assert.ok(!JSON.stringify(await ok(a.owner, 'export_workspace', { ws: a.ws.id })).includes(requestB));
    await refused(b.ratee, 'close_data_request', { ws: b.ws.id, id: requestB, body }, 'FORBIDDEN');
    await refused(b.boss, 'data_requests', { ws: b.ws.id, filter: '{}' }, 'FORBIDDEN');
    assert.deepEqual((await ok(b.peers[0], 'my_data_requests', { ws: b.ws.id })).items, [], 'a colleague sees nothing of it');
    assert.equal(await snapshot(b.ws.id), digest);
  });

  test('a filter or a body that is hostile is refused as a shape or stored as the text it is', async () => {
    const faults = await faultCount();
    for (const filter of [`{"status":"OPEN' or '1'='1"}`, '{"status":["OPEN"]}', '{"pageSize":100000}', '{"page":-1}', '{"person_id":"x"}', '[]', 'null']) {
      const answer = await call(b.owner, 'data_requests', { ws: b.ws.id, filter });
      assert.ok(answer.status === 400 || (answer.status === 200 && answer.body.items.length <= 1), `${filter}: HTTP ${answer.status}`);
    }
    const hostile = `<img src=x onerror=alert(1)>'; drop table app.data_requests; -- {{7*7}}`;
    const made = await ok(a.peers[0], 'request_data', { ws: a.ws.id, body: JSON.stringify({ kind: 'CORRECTION', text: hostile }) });
    assert.equal(made.text, hostile);
    assert.equal((await ok(a.owner, 'data_requests', { ws: a.ws.id, filter: '{}' })).items[0].text, hostile);
    for (const body of [
      { kind: 'ACCESS', text: 'x', personId: a.ratee.personId }, { kind: 'ACCESS', text: 'x', status: 'DONE' },
      { kind: 'access', text: 'x' }, { kind: 'ACCESS', text: 'x'.repeat(1001) }, { kind: 'ACCESS', text: 'bell\u0007' }, { kind: 'ACCESS', text: ' \n ' },
    ]) {
      await refused(a.peers[1], 'request_data', { ws: a.ws.id, body: JSON.stringify(body) }, 'VALIDATION_FAILED');
    }
    await ok(a.owner, 'close_data_request', { ws: a.ws.id, id: made.id, body: '{"outcome":"DONE"}' });
    assert.equal(await faultCount(), faults);
    assert.equal((await one(`select to_regclass('app.data_requests') is not null as there`)).there, true);
  });

  test('nobody says for another that they saw the notice, reads the notice of a run they are not in, or answers around it', async () => {
    const outsider = await member(a.ws, 'STAFF');
    // Another organisation's run named inside one's own, and one's own run from outside.
    for (const name of ['cycle_notice', 'acknowledge_notice']) {
      await refused(a.ratee, name, { ws: a.ws.id, cycle_id: b.cycleId }, 'NOT_FOUND');
      await refused(a.owner, name, { ws: a.ws.id, cycle_id: b.cycleId }, 'NOT_FOUND');
      await refused(b.ratee, name, { ws: a.ws.id, cycle_id: a.cycleId }, 'NOT_FOUND');
      await refused(outsider, name, { ws: a.ws.id, cycle_id: a.cycleId }, 'NOT_FOUND');
      // There is no argument with which to name somebody else.
      await stopped(a.boss, name, { ws: a.ws.id, cycle_id: a.cycleId, person_id: a.ratee.personId }, 404);
      await stopped(a.boss, name, { ws: a.ws.id, cycle_id: a.cycleId, assignment_id: a.assignment.self }, 404);
    }
    // An administrator reads the notice and cannot acknowledge it for the people of the run.
    await ok(a.owner, 'cycle_notice', { ws: a.ws.id, cycle_id: a.cycleId });
    await refused(a.owner, 'acknowledge_notice', { ws: a.ws.id, cycle_id: a.cycleId }, 'NOT_FOUND');
    await ok(a.boss, 'acknowledge_notice', { ws: a.ws.id, cycle_id: a.cycleId });
    const seen = await sql(
      `select rater_id from app.assignments where cycle_id = $1 and notice_seen_at is not null`, [a.cycleId],
    );
    assert.deepEqual(seen.map((row) => row.rater_id), [a.boss.personId], 'only the caller\'s own row');
    assert.equal((await one('select count(*) as n from app.cycle_ratees where cycle_id = $1 and notice_seen_at is not null', [a.cycleId])).n, 0);
    // The reviewee has not seen it, and there is no argument with which to say otherwise.
    const answers = { ws: a.ws.id, assignment_id: a.assignment.self, answers: '[]', save_counter: 0 };
    await refused(a.ratee, 'save_answers', answers, 'NOTICE_NOT_SEEN');
    await stopped(a.ratee, 'save_answers', { ...answers, notice_seen: true }, 404);
    assert.equal((await one('select count(*) as n from app.responses where workspace_id = $1', [a.ws.id])).n, 0);
    // The purpose told to them cannot be changed under them.
    await refused(a.owner, 'set_cycle_purpose', { ws: a.ws.id, cycle_id: a.cycleId, purpose: 'APPRAISAL' }, 'CYCLE_NOT_DRAFT');
    await refused(a.owner, 'set_cycle_purpose', { ws: a.ws.id, cycle_id: b.cycleId, purpose: 'APPRAISAL' }, 'NOT_FOUND');
  });
});

describe('my_data is the caller\'s and nobody else\'s', () => {
  test('a manager, an administrator, an owner and a later holder of the same entry get no word a reviewer wrote', async () => {
    const s = await scene({ label: 'mine-only' });
    const words = ['Self in private.', 'Manager in private.', 'Peer nought in confidence.', 'Peer one in confidence.'];
    await review(s, s.ratee, s.assignment.self, words[0]);
    await review(s, s.boss, s.assignment.boss, words[1]);
    await review(s, s.peers[0], s.assignment.peer0, words[2]);
    await review(s, s.peers[1], s.assignment.peer1, words[3]);
    const hr = await member(s.ws, 'HR_ADMIN');
    await ok(s.peers[0], 'request_data', { ws: s.ws.id, body: '{"kind":"ACCESS","text":"A private matter."}' });

    for (const [who, own] of [[hr, []], [s.ws.owner, []], [s.boss, [words[1]]], [s.ratee, [words[0]]], [s.peers[2], []]] as const) {
      const text = JSON.stringify(await ok(who, 'my_data', { ws: s.ws.id }));
      for (const each of words) {
        assert.equal(text.includes(each), (own as readonly string[]).includes(each), `${who.email}: ${each}`);
      }
      assert.ok(!text.includes('A private matter.'));
    }
    // There is no argument with which to ask for somebody else's.
    await stopped(hr, 'my_data', { ws: s.ws.id, person_id: s.peers[0].personId }, 404);
    await stopped(s.ws.owner, 'my_data_requests', { ws: s.ws.id, person_id: s.peers[0].personId }, 404);

    // The entry of the first peer passes to another Google account with the same address.
    await ok(s.ws.owner, 'unlink_person', { ws: s.ws.id, person_id: s.peers[0].personId });
    const later = await account({ label: 'later', email: s.peers[0].email });
    await ok(later, 'accept_invitation', { invitation_id: s.peers[0].personId });
    const taken = await ok(later, 'my_data', { ws: s.ws.id });
    assert.equal(taken.person.id, s.peers[0].personId);
    assert.deepEqual([taken.answers, taken.reports, taken.requests], [[], [], []], 'the entry, and none of what the earlier account wrote or asked');
    assert.deepEqual((await ok(later, 'my_data_requests', { ws: s.ws.id })).items, []);

    // The same for a report: released to the reviewee, then the entry changes hands.
    await ok(s.ws.owner, 'close_cycle', { ws: s.ws.id, cycle_id: s.cycleId });
    await ok(s.ws.owner, 'release_results', { ws: s.ws.id, cycle_id: s.cycleId });
    assert.equal((await ok(s.ratee, 'my_data', { ws: s.ws.id })).reports.length, 1);
    await ok(s.ws.owner, 'unlink_person', { ws: s.ws.id, person_id: s.ratee.personId });
    const heir = await account({ label: 'heir', email: s.ratee.email });
    await ok(heir, 'accept_invitation', { invitation_id: s.ratee.personId });
    const inherited = await ok(heir, 'my_data', { ws: s.ws.id });
    assert.deepEqual([inherited.answers, inherited.reports], [[], []]);
  });
});

describe('the deletion deletes what is due and nothing else', () => {
  test('no member sets it off against a run that is not due, and a member\'s call never carries a date', async () => {
    const s = await scene({ label: 'not-due', until: 'CLOSED' });
    const rows = await one('select count(*) as n from app.assignments where cycle_id = $1', [s.cycleId]);
    try {
      await sql('update app.platform_settings set retention_swept_at = null');
      for (const who of [s.ws.owner, s.peers[0], w.stranger]) {
        await ok(who, 'session');
      }
      await ok(s.ws.owner, 'admin_home', { ws: s.ws.id });
      // Neither call has an argument for a date, a period or a count.
      await stopped(s.ws.owner, 'session', { most: 50 }, 404);
      await stopped(s.ws.owner, 'admin_home', { ws: s.ws.id, today: '2099-01-01' }, 404);
      await stopped(s.ws.owner, 'close_cycle', { ws: s.ws.id, cycle_id: s.cycleId, closed_at: '2000-01-01' }, 404);
    } finally {
      await sql(`update app.platform_settings set retention_swept_at = now() + interval '1 day'`);
    }
    assert.deepEqual(await one('select count(*) as n from app.assignments where cycle_id = $1', [s.cycleId]), rows);
    assert.equal((await one('select count(*) as n from app.cycles where id = $1', [s.cycleId])).n, 1);
  });
});
