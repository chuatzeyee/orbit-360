// The agreement, the data protection officer and the period: what every
// member reads, what a super administrator changes, and what an organisation
// from before the agreement must do before it grows.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { failure, one, sql } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused } from './helpers/expect.ts';
import { cycleBody, publish, scene } from './helpers/domain.ts';
import { AGREEMENTS, from, OFFICER } from './helpers/singapore.ts';
import { invite, member, personBody, suite, workspace, type Workspace } from './helpers/world.ts';

suite();

const body = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({ officer: { name: 'People Office', email: 'people@orbit.test', phone: '6123 4567' }, retentionMonths: 12, ...extra });
const accept = (extra: Record<string, unknown> = {}) => JSON.stringify({ inSingapore: true, ...AGREEMENTS, ...extra });

/** Puts an organisation back to how one registered before the agreement stands: nothing accepted, nobody named. */
const asBefore = (ws: Workspace) => sql(
  `update app.workspace_data_protection set officer_name = null, officer_email = null, officer_phone = null,
     declared_singapore = false, terms_version = null, dpa_version = null, accepted_at = null,
     accepted_by = null, accepted_country = null where workspace_id = $1`, [ws.id],
);

describe('data_protection', () => {
  test('every member reads the officer, the period, the agreement and the operator\'s contact', async () => {
    const A = await workspace('reads-dp');
    const staff = await member(A, 'STAFF');
    const read = await ok(staff, 'data_protection', { ws: A.id });
    assert.deepEqual(Object.keys(read).sort(), ['agreement', 'deletionHeld', 'editCounter', 'needsAgreement', 'officer', 'operatorContact', 'retentionMonths']);
    assert.deepEqual(read.officer, { ...OFFICER, phone: null });
    assert.deepEqual([read.retentionMonths, read.needsAgreement, read.deletionHeld, read.editCounter], [24, false, false, 0]);
    assert.deepEqual([read.agreement.terms, read.agreement.dpa], ['sg-3', 'sg-3']);
    assert.match(read.agreement.acceptedAt, /^\d{4}-\d\d-\d\dT/);
    assert.deepEqual(read.operatorContact, { name: 'Orbit operator', email: 'operator@orbit.test' });
    assert.deepEqual(await ok(A.owner, 'data_protection', { ws: A.id }), read);
  });
});

describe('save_data_protection', () => {
  test('a super administrator names the officer and the period; the trail says that it changed and not to whom', async () => {
    const A = await workspace('saves-dp');
    const hr = await member(A, 'HR_ADMIN');
    await refused(hr, 'save_data_protection', { ws: A.id, body: body(), edit_counter: 0 }, 'FORBIDDEN');
    const saved = await ok(A.owner, 'save_data_protection', { ws: A.id, body: body(), edit_counter: 0 });
    assert.deepEqual(saved.officer, { name: 'People Office', email: 'people@orbit.test', phone: '6123 4567' });
    assert.deepEqual([saved.retentionMonths, saved.editCounter, saved.needsAgreement], [12, 1, false]);
    const row = await lastAudit(A.id);
    assert.deepEqual(
      [row.action, row.entity_type, row.entity_label, row.facts, row.actor_person_id],
      ['DATA_PROTECTION_CHANGED', 'WORKSPACE', null, { officerChanged: true, retentionMonthsBefore: 24, retentionMonthsAfter: 12 }, A.owner.personId],
    );
    const again = await ok(A.owner, 'save_data_protection', { ws: A.id, body: body({ retentionMonths: 36 }), edit_counter: 1 });
    assert.equal(again.editCounter, 2);
    assert.equal((await lastAudit(A.id)).facts.officerChanged, false);
    await assertCounted(A.id);
  });

  test('a stale counter is a conflict that says the counter now, and each wrong field is named', async () => {
    const A = await workspace('stale-dp');
    assert.deepEqual(await refused(A.owner, 'save_data_protection', { ws: A.id, body: body(), edit_counter: 3 }, 'CONFLICT'), { reason: 'STALE', editCounter: 0 });
    await refused(A.owner, 'save_data_protection', { ws: A.id, body: body(), edit_counter: null }, 'CONFLICT');
    const cases: [string, string][] = [
      ['{}', 'officer'],
      [JSON.stringify({ officer: OFFICER }), 'retentionMonths'],
      [body({ retentionMonths: 48 }), 'retentionMonths'],
      [body({ retentionMonths: null }), 'retentionMonths'],
      [body({ officer: null }), 'officer'],
      [body({ officer: { name: '', email: OFFICER.email } }), 'officer.name'],
      [body({ officer: { name: 'Office', email: 'nobody' } }), 'officer.email'],
      [body({ officer: { ...OFFICER, phone: '12' } }), 'officer.phone'],
      [body({ agreement: AGREEMENTS }), 'agreement'],
      [body({ editCounter: 9 }), 'editCounter'],
    ];
    for (const [text, path] of cases) {
      const details = await refused(A.owner, 'save_data_protection', { ws: A.id, body: text, edit_counter: 0 }, 'VALIDATION_FAILED');
      assert.equal(details.fields[0].path, path, text);
    }
    assert.equal((await ok(A.owner, 'data_protection', { ws: A.id })).editCounter, 0, 'nothing was saved');
  });

  test('the table holds an officer whole, a period from the list and an acceptance never without the declaration', async () => {
    const A = await workspace('checks-dp');
    const bad = async (set: string) => (await failure(`update app.workspace_data_protection set ${set} where workspace_id = $1`, [A.id]))?.code;
    assert.equal(await bad(`officer_email = null`), '23514');
    assert.equal(await bad(`officer_name = null, officer_email = null, officer_phone = '61234567'`), '23514');
    assert.equal(await bad(`retention_months = 18`), '23514');
    assert.equal(await bad(`declared_singapore = false`), '23514');
    assert.equal(await bad(`dpa_version = null`), '23514');
    assert.equal(await bad(`accepted_country = 'Singapore'`), '23514');
    assert.equal(await bad(`officer_name = E'Two\\nLines'`), '23514');
  });
});

describe('an organisation from before the agreement', () => {
  test('keeps what it has, and grows only after a super administrator accepts and names an officer', async () => {
    const s = await scene({ label: 'before-sg', until: 'DRAFT' });
    const hr = await member(s.ws, 'HR_ADMIN');
    await asBefore(s.ws);

    const session = await ok(s.owner, 'session');
    assert.equal(session.memberships[0].needsAgreement, true);
    const read = await ok(s.peers[0], 'data_protection', { ws: s.ws.id });
    assert.deepEqual([read.officer, read.agreement, read.needsAgreement], [null, null, true]);
    // What it has still reads.
    assert.equal((await ok(s.owner, 'cycle', { ws: s.ws.id, cycle_id: s.cycleId })).status, 'DRAFT');
    assert.equal((await ok(s.owner, 'people', { ws: s.ws.id })).total, 7);

    // Nobody is added and no run is created.
    await refused(s.owner, 'create_person', { ws: s.ws.id, body: JSON.stringify(personBody('STAFF')) }, 'AGREEMENT_REQUIRED');
    await refused(s.owner, 'add_people', { ws: s.ws.id, body: JSON.stringify({ people: [{ displayName: 'Late Joiner', email: 'late.joiner@orbit.test', role: 'STAFF' }] }) }, 'AGREEMENT_REQUIRED');
    await refused(s.owner, 'create_cycle', { ws: s.ws.id, body: JSON.stringify(cycleBody(s.survey.versionId)) }, 'AGREEMENT_REQUIRED');
    assert.equal((await failure(
      `insert into app.people (workspace_id, username, email, display_name, role) values ($1, 'past.the.function', 'past@orbit.test', 'Past', 'STAFF')`, [s.ws.id],
    ))?.code, 'ORBIT', 'the table refuses whatever function writes');
    assert.equal((await one('select count(*) as n from app.people where workspace_id = $1', [s.ws.id])).n, 7);

    // The draft it has does not start.
    const readiness = await ok(s.owner, 'cycle_readiness', { ws: s.ws.id, cycle_id: s.cycleId });
    assert.deepEqual([readiness.canActivate, readiness.blockers.missing], [false, ['OFFICER', 'AGREEMENT']]);
    const stop = await refused(s.owner, 'activate_cycle', { ws: s.ws.id, cycle_id: s.cycleId }, 'CYCLE_NOT_READY');
    assert.deepEqual(stop.readiness.blockers.missing, ['OFFICER', 'AGREEMENT']);

    // Only a super administrator accepts, only the current versions, only with the declaration.
    await refused(hr, 'accept_agreement', { ws: s.ws.id, body: accept() }, 'FORBIDDEN');
    await refused(s.peers[0], 'accept_agreement', { ws: s.ws.id, body: accept() }, 'FORBIDDEN');
    for (const [text, path] of [[accept({ inSingapore: false }), 'inSingapore'], [accept({ terms: 'sg-0' }), 'terms'], [accept({ dpa: null }), 'dpa'], ['{}', 'inSingapore'], [accept({ officer: OFFICER }), 'officer']]) {
      assert.equal((await refused(s.owner, 'accept_agreement', { ws: s.ws.id, body: text }, 'VALIDATION_FAILED')).fields[0].path, path);
    }
    assert.equal((await ok(s.owner, 'session')).memberships[0].needsAgreement, true);

    const accepted = await ok(s.owner, 'accept_agreement', { ws: s.ws.id, body: accept() }, from('SG'));
    assert.deepEqual([accepted.needsAgreement, accepted.agreement.terms, accepted.agreement.dpa, accepted.officer], [false, 'sg-3', 'sg-3', null]);
    const row = await one('select accepted_by, accepted_country, declared_singapore from app.workspace_data_protection where workspace_id = $1', [s.ws.id]);
    assert.deepEqual(row, { accepted_by: s.owner.personId, accepted_country: 'SG', declared_singapore: true });
    const audit = await lastAudit(s.ws.id);
    assert.deepEqual([audit.action, audit.facts], ['AGREEMENT_ACCEPTED', { terms: 'sg-3', dpa: 'sg-3', declaredSingapore: true, country: 'SG' }]);
    // A second acceptance of the same versions changes nothing.
    const again = await ok(s.owner, 'accept_agreement', { ws: s.ws.id, body: accept() }, from('MY'));
    assert.equal(again.agreement.acceptedAt, accepted.agreement.acceptedAt);
    assert.equal((await lastAudit(s.ws.id)).seq, audit.seq);

    // People can be added again; the run still waits for an officer.
    await invite(s.ws, 'STAFF');
    assert.deepEqual((await ok(s.owner, 'cycle_readiness', { ws: s.ws.id, cycle_id: s.cycleId })).blockers.missing, ['OFFICER']);
    await refused(s.owner, 'activate_cycle', { ws: s.ws.id, cycle_id: s.cycleId }, 'CYCLE_NOT_READY');
    await ok(s.owner, 'save_data_protection', { ws: s.ws.id, body: body(), edit_counter: 0 });
    const ready = await ok(s.owner, 'cycle_readiness', { ws: s.ws.id, cycle_id: s.cycleId });
    assert.deepEqual([ready.canActivate, ready.blockers.missing], [true, []]);
    assert.equal((await ok(s.owner, 'activate_cycle', { ws: s.ws.id, cycle_id: s.cycleId })).status, 'ACTIVE');
    await assertCounted(s.ws.id);
  });

  test('a new version of a text asks every organisation again', async () => {
    const A = await workspace('asked-again');
    try {
      await sql(`update app.agreement_versions set is_current = false where kind = 'dpa'`);
      await sql(`insert into app.agreement_versions (kind, version) values ('dpa', 'sg-4')`);
      assert.equal((await ok(A.owner, 'session')).memberships[0].needsAgreement, true);
      assert.equal((await call_status()).agreements.dpa, 'sg-4');
      await refused(A.owner, 'create_person', { ws: A.id, body: JSON.stringify(personBody('STAFF')) }, 'AGREEMENT_REQUIRED');
      assert.equal((await refused(A.owner, 'accept_agreement', { ws: A.id, body: accept() }, 'VALIDATION_FAILED')).fields[0].path, 'dpa');
      const accepted = await ok(A.owner, 'accept_agreement', { ws: A.id, body: accept({ dpa: 'sg-4' }) });
      assert.deepEqual([accepted.needsAgreement, accepted.agreement.dpa], [false, 'sg-4']);
      await invite(A, 'STAFF');
    } finally {
      await sql(`delete from app.workspace_data_protection where dpa_version = 'sg-4'`);
      await sql(`delete from app.agreement_versions where kind = 'dpa' and version = 'sg-4'`);
      await sql(`update app.agreement_versions set is_current = true where kind = 'dpa' and version = 'sg-3'`);
    }
  });

  test('the versions are the ones the contract names', () => {
    const source = readFileSync(new URL('../../libs/contract/src/contract/agreements.ts', import.meta.url), 'utf8');
    const block = /AGREEMENT_VERSIONS\s*=\s*\{([^}]*)\}/.exec(source)?.[1] ?? '';
    const named = Object.fromEntries([...block.matchAll(/(\w+):\s*'([^']+)'/g)].map((found) => [found[1], found[2]]));
    assert.deepEqual(named, { ...AGREEMENTS });
  });
});

const call_status = async () => (await (await import('./helpers/rest.ts')).call(null, 'platform_status', {}, { method: 'GET' })).body;

describe('telling an organisation', () => {
  test('notify_workspace puts a line before its administrators and nobody else', async () => {
    const A = await workspace('told');
    const B = await workspace('not-told');
    const hr = await member(A, 'HR_ADMIN');
    const manager = await member(A, 'MANAGER');
    const staff = await member(A, 'STAFF');
    await sql(`select app.notify_workspace($1, '  Write to the operator about 3 December.  ')`, [A.id]);
    const notice = async (who: any) => (await ok(who, 'session')).memberships[0].notice;
    assert.equal(await notice(A.owner), 'Write to the operator about 3 December.');
    assert.equal(await notice(hr), 'Write to the operator about 3 December.');
    assert.equal(await notice(manager), null);
    assert.equal(await notice(staff), null);
    assert.equal(await notice(B.owner), null);
    const record = await one(`select facts, entity_id from app.audit_logs where workspace_id is null and action = 'WORKSPACE_NOTICE_SET' order by at desc limit 1`);
    assert.deepEqual([record.facts, record.entity_id], [{ set: true }, A.id], 'that it was set, not its words');
    assert.match((await failure(`select app.notify_workspace($1, $2)`, [A.id, 'x'.repeat(301)]))!.message, /at most 300/);
    assert.match((await failure(`select app.notify_workspace(gen_random_uuid(), 'x')`))!.message, /no such organisation/);
    await sql(`select app.notify_workspace($1, null)`, [A.id]);
    assert.equal(await notice(A.owner), null);
  });

  test('breach_contacts gives the officer and the active super administrators of one organisation, or of all', async () => {
    const A = await workspace('contacts');
    const second = await member(A, 'SUPER_ADMIN');
    await invite(A, 'SUPER_ADMIN');
    const rows = await sql('select * from app.breach_contacts($1)', [A.id]);
    assert.equal(rows.length, 1);
    assert.deepEqual(
      [rows[0].slug, rows[0].name, rows[0].officer_name, rows[0].officer_email, rows[0].super_administrators],
      [A.slug, A.name, OFFICER.name, OFFICER.email, [A.owner.email, second.email].sort()],
    );
    const all = await sql('select workspace_id from app.breach_contacts()');
    assert.equal(all.length, (await one('select count(*) as n from app.workspaces')).n);
    await publish(A);
  });
});
