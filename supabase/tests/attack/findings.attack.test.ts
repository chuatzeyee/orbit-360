// Attacks that were found against the finished database by going at it through
// the Data API, each kept here as a permanent case. Every test first sets up
// what the attacker set up and then makes the attacker's own calls.
//
//   1  a released report read by a later holder of the reviewee's or the
//      manager's person (a different Google account);
//   2  a body of any size sent in chunks beside a small declared length;
//   3  calls the Data API rejects by itself, which the gate cannot count;
//   4  a policy link with invisible or direction-changing characters;
//   5  the size of a withheld group's answers read from the storage counter;
//   6  a comment of white space that passed the save, and the count of
//      excluded answers taken over withheld groups;
//   7  two overlapping runs whose anonymous groups differ by one reviewer;
//   8  who learns how many of a withheld group submitted.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { connect } from 'node:net';
import { failure, installProbe, one, removeProbes, resetRates, sql, withRealRates } from '../helpers/db.ts';
import { assertCounted, ok, refused } from '../helpers/expect.ts';
import { call, REST } from '../helpers/rest.ts';
import {
  activate, answer, cycleBody, draftBody, publish, review, scene, type Scene,
} from '../helpers/domain.ts';
import { account, address, type Persona } from '../helpers/personas.ts';
import { invite, member, suite, workspace } from '../helpers/world.ts';

suite();

const at = (s: Scene) => ({ ws: s.ws.id, cycle_id: s.cycleId });
const report = (s: Scene, rateeId = s.ratee.personId!) => ({ ...at(s), ratee_id: rateeId });

const SELF_WORDS = 'What I wrote about myself, for my eyes and my manager.';
const BOSS_WORDS = 'What the manager wrote, under the manager\'s name.';
const PEER_WORDS = 'What a peer wrote, shown only among three.';

/** Self, manager and three peers answer; the run is closed and released. */
async function released(label: string): Promise<Scene> {
  const s = await scene({ label });
  await review(s, s.ratee, s.assignment.self, SELF_WORDS);
  await review(s, s.boss, s.assignment.boss, BOSS_WORDS);
  for (const [n, peer] of s.peers.entries()) {
    await review(s, peer, s.assignment[`peer${n}`], `${PEER_WORDS} ${n}`);
  }
  await ok(s.owner, 'close_cycle', at(s));
  await ok(s.owner, 'release_results', at(s));
  return s;
}

/** The administrator's move: unlink, change the address, and a different Google account accepts. */
async function successorOf(s: Scene, victim: Persona): Promise<Persona> {
  await ok(s.owner, 'unlink_person', { ws: s.ws.id, person_id: victim.personId });
  const person = await ok(s.owner, 'person', { ws: s.ws.id, person_id: victim.personId });
  const email = address('successor');
  await ok(s.owner, 'update_person', {
    ws: s.ws.id, person_id: victim.personId, body: JSON.stringify({ expectedUpdatedAt: person.updatedAt, email }),
  });
  const successor = await account({ label: 'successor', email });
  await ok(successor, 'accept_invitation', { invitation_id: victim.personId });
  successor.personId = victim.personId;
  return successor;
}

/** The successor is a member like any other, and reads no report and no word of one. */
async function readsNoReport(s: Scene, who: Persona): Promise<void> {
  assert.equal((await ok(who, 'me', { ws: s.ws.id })).id, who.personId, 'the successor is the person now');
  const mine = await ok(who, 'reports_mine', { ws: s.ws.id });
  const team = await ok(who, 'reports_team', { ws: s.ws.id });
  assert.deepEqual([mine.items, team.items], [[], []]);
  const out = await call(who, 'report_cells', report(s));
  assert.equal(out.status, 404, JSON.stringify(out.body).slice(0, 300));
  assert.equal(out.body.code, 'REPORT_NOT_FOUND');
  for (const words of [SELF_WORDS, BOSS_WORDS, PEER_WORDS]) {
    assert.ok(!JSON.stringify([mine, team, out.body]).includes(words));
  }
}

describe('1. a released report belongs to the Google account, not to the person row', () => {
  test('unlink-readdress-reaccept-reads-no-report: the reviewee\'s successor', async () => {
    const s = await released('report-ratee');
    assert.equal((await ok(s.ratee, 'reports_mine', { ws: s.ws.id })).items.length, 1);
    assert.ok(JSON.stringify(await ok(s.ratee, 'report_cells', report(s))).includes(SELF_WORDS));
    const successor = await successorOf(s, s.ratee);
    await readsNoReport(s, successor);
    // Administrators read every report, as before and as the README says.
    assert.ok(JSON.stringify(await ok(s.owner, 'report_cells', report(s))).includes(SELF_WORDS));
  });

  test('unlink-readdress-reaccept-reads-no-report: the manager\'s successor', async () => {
    const s = await released('report-boss');
    const team = await ok(s.boss, 'reports_team', { ws: s.ws.id });
    assert.equal(team.items[0].ratees[0].id, s.ratee.personId);
    assert.ok(JSON.stringify(await ok(s.boss, 'report_cells', report(s))).includes(BOSS_WORDS));
    const successor = await successorOf(s, s.boss);
    await readsNoReport(s, successor);
  });

  test('same-subject-returns-and-reads-again', async () => {
    const s = await released('report-return');
    await ok(s.owner, 'unlink_person', { ws: s.ws.id, person_id: s.ratee.personId });
    await refused(s.ratee, 'report_cells', report(s), 'NOT_FOUND');
    await ok(s.ratee, 'accept_invitation', { invitation_id: s.ratee.personId });
    assert.equal((await ok(s.ratee, 'reports_mine', { ws: s.ws.id })).items.length, 1);
    assert.ok(JSON.stringify(await ok(s.ratee, 'report_cells', report(s))).includes(SELF_WORDS));
  });

  test('a reviewee replaced while the run was in progress: the successor never reads the earlier holder\'s self-review', async () => {
    const s = await scene({ label: 'report-midrun' });
    await review(s, s.ratee, s.assignment.self, SELF_WORDS);
    await review(s, s.boss, s.assignment.boss, BOSS_WORDS);
    const successor = await successorOf(s, s.ratee);
    await ok(s.owner, 'close_cycle', at(s));
    await ok(s.owner, 'release_results', at(s));
    await readsNoReport(s, successor);
  });

  test('a reviewee nobody held from the start of the run to its release: the first account to accept reads, a second does not', async () => {
    const s = await scene({ label: 'report-pending', until: 'DRAFT' });
    const pending = await invite(s.ws, 'STAFF', { managerId: s.boss.personId });
    await ok(s.owner, 'set_cycle_ratees', {
      ...at(s), people: JSON.stringify([s.ratee.personId, pending.id]),
    });
    await ok(s.owner, 'add_assignments', {
      ...at(s),
      assignment_rows: JSON.stringify([
        { raterId: s.boss.personId, rateeId: pending.id, raterGroupType: 'MANAGER' },
      ]),
    });
    await activate(s);
    const mine = (await ok(s.boss, 'my_assignments', { ws: s.ws.id })).items
      .find((item: any) => item.ratee.id === pending.id);
    await review(s, s.boss, mine.id, BOSS_WORDS);
    await ok(s.owner, 'close_cycle', at(s));
    await ok(s.owner, 'release_results', at(s));

    const first = await account({ label: 'first', email: pending.email });
    await ok(first, 'accept_invitation', { invitation_id: pending.id });
    first.personId = pending.id;
    assert.equal((await ok(first, 'reports_mine', { ws: s.ws.id })).items.length, 1);
    assert.ok(JSON.stringify(await ok(first, 'report_cells', report(s, pending.id))).includes(BOSS_WORDS));

    const second = await successorOf(s, first);
    assert.deepEqual((await ok(second, 'reports_mine', { ws: s.ws.id })).items, []);
    await refused(second, 'report_cells', report(s, pending.id), 'REPORT_NOT_FOUND');
  });

  test('direct-update-of-report-holder-refused: the recorded subjects never change once set', async () => {
    const s = await released('report-direct');
    const row = await one(
      'select ratee_sub, manager_sub from app.cycle_ratees where cycle_id = $1', [s.cycleId],
    );
    assert.deepEqual([row.ratee_sub, row.manager_sub], [s.ratee.sub, s.boss.sub]);
    for (const column of ['ratee_sub', 'manager_sub']) {
      for (const value of ['someone-else', null]) {
        const error = await failure(
          `update app.cycle_ratees set ${column} = $2 where cycle_id = $1`, [s.cycleId, value],
        );
        assert.equal(error?.code, 'ORBRH', `${column} = ${value}`);
      }
    }
  });

  test('no function hands a recorded subject out', async () => {
    const s = await released('report-subjects');
    for (const name of ['cycle_ratees', 'cycle_report_ratees', 'export_workspace', 'cycle_export_rows']) {
      const out = JSON.stringify(await ok(s.owner, name, name === 'export_workspace' ? { ws: s.ws.id } : at(s)));
      assert.ok(!out.includes(s.ratee.sub) && !out.includes(s.boss.sub), name);
    }
  });
});

interface RawAnswer { status: number; text: string }

/** One request written byte for byte: what a client that follows no rule can send. */
function rawRequest(head: string[], body: string): Promise<RawAnswer> {
  const url = new URL(REST);
  return new Promise((resolve, reject) => {
    const socket = connect(Number(url.port), url.hostname);
    let text = '';
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => {
      text += chunk;
    });
    socket.on('error', reject);
    socket.on('close', () => resolve({ status: Number(text.split(' ')[1] ?? 0), text }));
    socket.on('connect', () => {
      socket.write(`${[...head, `Host: ${url.host}`, 'Connection: close'].join('\r\n')}\r\n\r\n`);
      socket.write(body);
    });
  });
}

const chunked = (text: string): string => `${Buffer.byteLength(text).toString(16)}\r\n${text}\r\n0\r\n\r\n`;

describe('2. a body sent in chunks does not pass the size check', () => {
  before(async () => {
    await installProbe('zz_chunk', `pad text default ''`, `
      insert into harness.entered (name) values ('zz_chunk');
      return jsonb_build_object('bytes', octet_length(pad));`);
  });
  after(async () => {
    await removeProbes();
  });
  const entered = async () =>
    (await one(`select count(*) as n from harness.entered where name = 'zz_chunk'`)).n;

  test('a small declared length beside a chunked body of any size: refused before the function', async () => {
    const persona = await account();
    const start = await entered();
    const head = [
      'POST /rpc/zz_chunk HTTP/1.1', `Authorization: Bearer ${persona.token}`,
      'Content-Type: application/json',
    ];
    // The honest call, to show that the probe answers.
    const small = JSON.stringify({ pad: 'x' });
    const fine = await rawRequest([...head, `Content-Length: ${Buffer.byteLength(small)}`], small);
    assert.equal(fine.status, 200, fine.text.slice(0, 300));
    assert.equal(await entered(), start + 1);

    const large = JSON.stringify({ pad: 'x'.repeat(200000) });
    for (const lengthHeader of ['Content-Length: 10', `Content-Length: ${Buffer.byteLength(small)}`]) {
      for (const coding of ['Transfer-Encoding: chunked', 'transfer-encoding: Chunked']) {
        const out = await rawRequest([...head, lengthHeader, coding], chunked(large));
        assert.ok(out.status >= 400 && out.status < 500, `${lengthHeader} + ${coding}: ${out.text.slice(0, 300)}`);
        assert.ok(!out.text.includes('"bytes"'), 'the function did not answer');
      }
    }
    // Chunks alone, with a body under the bound: refused as well, there is no length to check.
    const alone = await rawRequest([...head, 'Transfer-Encoding: chunked'], chunked(small));
    assert.equal(alone.status, 411, alone.text.slice(0, 300));
    assert.equal(await entered(), start + 1, 'the function was entered once, by the honest call');
  });
});

describe('3. calls the Data API rejects by itself', () => {
  test('are not counted (the stated residue), enter no function, and are held to the size bound wherever the gate runs', async () => {
    const A = await workspace('uncounted');
    const stranger = await account({ label: 'uncounted' });
    await withRealRates(async () => {
      await resetRates();
      const calls = async () =>
        (await one('select coalesce(sum(calls), 0)::int as n from app.rate_minutes where user_id = $1', [stranger.userId])).n;
      for (let n = 0; n < 5; n += 1) {
        await refused(stranger, 'me', { ws: A.id }, 'NOT_FOUND');
      }
      assert.equal(await calls(), 5, 'a refusal of a function is counted');

      // Rejected by the Data API or by Postgres before any function body runs:
      // the transaction is undone, or was never opened, and the count with it.
      // This is the residue the design states (4.8 a). It is pinned here so
      // that a change of it is noticed.
      const rejected: [Record<string, unknown> | null, string | undefined, number[]][] = [
        [{ ws: A.id, extra: 1 }, undefined, [404]],
        [{ ws: 'not-a-uuid' }, undefined, [400]],
        [null, '{"ws":', [400]],
      ];
      for (const [args, rawBody, statuses] of rejected) {
        for (let n = 0; n < 10; n += 1) {
          const out = await call(stranger, 'me', args ?? {}, rawBody === undefined ? {} : { rawBody });
          assert.ok(statuses.includes(out.status), `HTTP ${out.status} ${JSON.stringify(out.body)}`);
          assert.ok(!('data' in (out.body ?? {})) && out.body?.code !== 'NOT_FOUND', 'no function answered');
        }
      }
      assert.equal(await calls(), 5);

      // What bounds them: wherever a transaction is opened the gate runs
      // first, so a call of the wrong type is still held to the size bound,
      // in chunks or not.
      const big = await call(stranger, 'me', {}, { rawBody: `{"ws":"not-a-uuid"}${' '.repeat(9000)}` });
      assert.equal(big.status, 413);
      const out = await rawRequest([
        'POST /rpc/me HTTP/1.1', `Authorization: Bearer ${stranger.token}`,
        'Content-Type: application/json', 'Content-Length: 10', 'Transfer-Encoding: chunked',
      ], chunked(`{"ws":"not-a-uuid"}${' '.repeat(100000)}`));
      assert.equal(out.status, 411, out.text.slice(0, 300));
    });
    await resetRates();
  });
});

describe('4. a policy link is written in visible ASCII', () => {
  const paragraph = (text: string, marks: unknown[]) => ({ type: 'paragraph', content: [{ type: 'text', text, marks }] });
  const policyWith = (href: string) => ({
    type: 'doc', content: [paragraph('our policy', [{ type: 'link', attrs: { href } }])],
  });
  const save = async (A: { id: string; name: string; owner: Persona }, href: string) => {
    const now = await ok(A.owner, 'site_settings', { ws: A.id });
    return call(A.owner, 'save_site_settings', {
      ws: A.id, edit_counter: now.editCounter,
      body: JSON.stringify({
        companyName: A.name, logo: null, copyrightLine: '',
        privacyPolicy: policyWith(href), termsOfUse: { type: 'doc', content: [] },
      }),
    });
  };

  test('direction overrides, invisible characters and spaces of every kind are refused', async () => {
    const A = await workspace('links');
    const hostile = [
      'https://‮evil.test', 'http://a b.test', 'https://example.org/​path',
      'https://example.org/⁦a⁩', 'https://example.org/﻿', 'https://exam­ple.org',
      'https://example.org/ ', 'https://example.org/　', 'https://example.org/؜',
      'https://example.org/\u{e0001}', 'https://exаmple.org', 'mailto:a‮b@example.org',
      'https://example.org/\u007f', 'https://example.org/\u0085',
    ];
    for (const href of hostile) {
      const out = await save(A, href);
      assert.equal(out.body?.code, 'SITE_POLICY_NOT_ACCEPTED', `${JSON.stringify(href)}: HTTP ${out.status}`);
      assert.equal(out.body.details.reason, 'LINK');
    }
    for (const href of [
      'https://example.org/privacy?x=1&y=%E2%80%AE#part', 'http://xn--bcher-kva.example/',
      'mailto:privacy@example.org', 'HTTPS://EXAMPLE.ORG/~a_b-c.d',
    ]) {
      const out = await save(A, href);
      assert.equal(out.status, 200, `${href}: ${JSON.stringify(out.body).slice(0, 200)}`);
    }
  });
});

interface Peer { comment?: string; options?: number; rating?: number; submit?: boolean }

/** A run whose self and manager reviews are fixed and whose peers answer as told; closed, with the bytes close added. */
async function closeDelta(label: string, peers: Peer[]): Promise<{ s: Scene; delta: number }> {
  const s = await scene({ label, peers: peers.length });
  await review(s, s.ratee, s.assignment.self, 'Mine.');
  await review(s, s.boss, s.assignment.boss, 'From the manager.');
  for (const [n, peer] of peers.entries()) {
    const id = s.assignment[`peer${n}`];
    const opened = await ok(s.peers[n], 'my_assignment', { ws: s.ws.id, assignment_id: id });
    const answers = [
      ...(peer.rating === undefined ? [] : [answer(s.survey.q.Listens, peer.rating)]),
      ...(peer.comment === undefined ? [] : [answer(s.survey.q['One thing'], peer.comment)]),
      ...(peer.options ? [answer(s.survey.q.Strengths, s.survey.q.Strengths.options.slice(0, peer.options).map((o: any) => o.id))] : []),
    ];
    if (answers.length > 0) {
      await ok(s.peers[n], 'save_answers', {
        ws: s.ws.id, assignment_id: id, save_counter: opened.saveCounter, answers: JSON.stringify(answers),
      });
    }
    if (peer.submit !== false) {
      await ok(s.peers[n], 'submit_assignment', { ws: s.ws.id, assignment_id: id });
    }
  }
  const used = async () => (await ok(s.owner, 'admin_home', { ws: s.ws.id })).storage.usedBytes;
  const start = await used();
  await ok(s.owner, 'close_cycle', at(s));
  const delta = (await used()) - start;
  await assertCounted(s.ws.id);
  return { s, delta };
}

describe('5. the storage counter says nothing of what a withheld group wrote', () => {
  test('a withheld group: the bytes added by close do not move with the length of its comment, its ticks or how many questions it answered', async () => {
    const quiet = { submit: false };
    const variants: Peer[] = [
      { rating: 4, comment: 'short' },
      { rating: 4, comment: 'x'.repeat(69) },
      { rating: 4, comment: 'x'.repeat(69), options: 2 },
      { rating: 4, comment: 'y'.repeat(700), options: 3 },
      { rating: 4 },
    ];
    const deltas: number[] = [];
    for (const [n, variant] of variants.entries()) {
      const { s, delta } = await closeDelta(`bytes-w${n}`, [variant, quiet, quiet]);
      const groups = (await ok(s.owner, 'report_cells', report(s))).results.groups;
      assert.equal(groups.find((g: any) => g.raterGroupType === 'PEER').outcome, 'WITHHELD');
      deltas.push(delta);
    }
    assert.deepEqual(deltas, deltas.map(() => deltas[0]), `the same for every variant: ${deltas.join(', ')}`);
  });

  test('a withheld question inside a shown group: the bytes do not move with what the two who answered it wrote', async () => {
    const deltas: number[] = [];
    for (const [n, words] of [['a', 'b'], ['a'.repeat(300), 'b'.repeat(41)], ['a'.repeat(300), undefined]].entries()) {
      const { s, delta } = await closeDelta(`bytes-d${n}`, [
        { rating: 2, comment: words[0] }, { rating: 3, comment: words[1] }, { rating: 4 }, { rating: 5 },
      ]);
      const cells = (await ok(s.owner, 'report_cells', report(s))).results.cells;
      const cell = cells.find((c: any) => c.raterGroupType === 'PEER' && c.questionId === s.survey.q['One thing'].id);
      assert.equal(cell.withheld, true);
      deltas.push(delta);
    }
    assert.deepEqual(deltas, deltas.map(() => deltas[0]), `the same for every variant: ${deltas.join(', ')}`);
  });

  test('deleting the run gives back exactly what it took, and the counter still equals the recount', async () => {
    const { s } = await closeDelta('bytes-delete', [{ rating: 4, comment: 'x'.repeat(50) }, { submit: false }, { submit: false }]);
    const name = (await ok(s.owner, 'cycle', at(s))).name;
    await ok(s.owner, 'delete_cycle', { ...at(s), confirm_name: name });
    await assertCounted(s.ws.id);
    // A recomputation changes nothing of the count either.
    const again = await closeDelta('bytes-again', [{ rating: 4, comment: 'x'.repeat(50) }, { submit: false }, { submit: false }]);
    const before_ = (await ok(again.s.owner, 'admin_home', { ws: again.s.ws.id })).storage.usedBytes;
    await ok(again.s.owner, 'recompute_results', at(again.s));
    const after_ = (await ok(again.s.owner, 'admin_home', { ws: again.s.ws.id })).storage.usedBytes;
    const audit = await one(
      `select 400 + octet_length(facts::text) as bytes from app.audit_logs
       where workspace_id = $1 order by seq desc limit 1`, [again.s.ws.id],
    );
    assert.ok(after_ - before_ <= audit.bytes, 'only the audit row of the recomputation was added');
    await assertCounted(again.s.ws.id);
  });
});

describe('6. white space is no comment, and exclusions are counted in shown groups only', () => {
  test('a comment of white space of any kind is not stored', async () => {
    const s = await scene({ label: 'blank' });
    const id = s.assignment.peer0;
    for (const blank of [' 　', '﻿', '  ', ' \t\n      ']) {
      const opened = await ok(s.peers[0], 'my_assignment', { ws: s.ws.id, assignment_id: id });
      const saved = await ok(s.peers[0], 'save_answers', {
        ws: s.ws.id, assignment_id: id, save_counter: opened.saveCounter,
        answers: JSON.stringify([answer(s.survey.q.Listens, 4), answer(s.survey.q['One thing'], blank)]),
      });
      assert.equal(saved.answeredCount, 1, JSON.stringify(blank));
      assert.equal((await one(
        'select count(*)::int as n from app.responses where assignment_id = $1 and text_value is not null', [id],
      )).n, 0);
    }
    // The two judges of white space agree on every character of the class.
    const judged = await one(
      `select bool_and(app.trim(c) = '') as trimmed, bool_or(app.says_something(c)) as says,
              app.trim(E'\\u00a0 words \\u3000') as kept
       from unnest(string_to_array($1, ',')) c`,
      [[' ', '\t', '\n', '\r', '\f', '\v', '\u00a0', '\u1680', '\u2000', '\u2005', '\u200a', '\u2028', '\u2029', '\u202f', '\u205f', '\u3000', '\ufeff'].join(',')],
    );
    assert.deepEqual(judged, { trimmed: true, says: false, kept: 'words' });
    await ok(s.peers[0], 'submit_assignment', { ws: s.ws.id, assignment_id: id });
    await ok(s.owner, 'close_cycle', at(s));
    assert.equal((await ok(s.owner, 'cycle_reports', at(s))).excludedAnswerCount, 0);
  });

  test('a stored row that is not an answer, in a withheld group, is in no count an administrator reads', async () => {
    const s = await scene({ label: 'excluded' });
    await review(s, s.ratee, s.assignment.self, 'Mine.');
    await review(s, s.peers[0], s.assignment.peer0, 'One peer of three.');
    // Written past the functions, as an earlier version of the save let through.
    const notAnAnswer = (assignment: string) => sql(
      `insert into app.responses (assignment_id, question_id, workspace_id, text_value)
       values ($1, $2, $3, $4)
       on conflict (assignment_id, question_id) do update set text_value = excluded.text_value`,
      [assignment, s.survey.q['One thing'].id, s.ws.id, ' 　'],
    );
    await notAnAnswer(s.assignment.peer0);
    await ok(s.owner, 'close_cycle', at(s));
    assert.equal((await ok(s.owner, 'cycle_reports', at(s))).excludedAnswerCount, 0);
    const exported = await ok(s.owner, 'export_workspace', { ws: s.ws.id });
    assert.ok(JSON.stringify(exported).includes('"resultsExcludedAnswerCount": 0')
      || JSON.stringify(exported).includes('"resultsExcludedAnswerCount":0'));
    await assertCounted(s.ws.id);

    // In a shown group it is counted, as the engine counts it.
    const shown = await scene({ label: 'excluded-shown' });
    await review(shown, shown.ratee, shown.assignment.self, 'Mine.');
    await sql(
      `update app.responses set text_value = $2 where assignment_id = $1 and text_value is not null`,
      [shown.assignment.self, ' 　'],
    );
    await ok(shown.owner, 'close_cycle', at(shown));
    assert.equal((await ok(shown.owner, 'cycle_reports', at(shown))).excludedAnswerCount, 1);
  });
});

describe('7. two overlapping runs whose anonymous groups differ by fewer than the minimum', () => {
  test('readiness names the reviewee, the group and the other run', async () => {
    const ws = await workspace('overlap');
    const boss = await member(ws, 'MANAGER');
    const ratee = await member(ws, 'STAFF', { managerId: boss.personId });
    const peers: Persona[] = [];
    for (let n = 0; n < 7; n += 1) {
      peers.push(await member(ws, 'STAFF'));
    }
    const survey = await publish(ws, draftBody());
    const run = async (those: Persona[], start = true): Promise<string> => {
      const cycle = await ok(ws.owner, 'create_cycle', {
        ws: ws.id, body: JSON.stringify(cycleBody(survey.versionId)),
      });
      const here = { ws: ws.id, cycle_id: cycle.id };
      await ok(ws.owner, 'set_cycle_ratees', { ...here, people: JSON.stringify([ratee.personId]) });
      await ok(ws.owner, 'add_assignments', {
        ...here,
        assignment_rows: JSON.stringify(those.map((peer) => ({
          raterId: peer.personId, rateeId: ratee.personId, raterGroupType: 'PEER',
        }))),
      });
      if (start) {
        await ok(ws.owner, 'activate_cycle', here);
      }
      return cycle.id;
    };
    const overlaps = async (cycleId: string) =>
      (await ok(ws.owner, 'cycle_readiness', { ws: ws.id, cycle_id: cycleId })).warnings.overlappingGroups;

    const a = await run(peers.slice(0, 3));
    const aName = (await ok(ws.owner, 'cycle', { ws: ws.id, cycle_id: a })).name;
    // One reviewer more: the difference of the two results is that one person.
    const b = await run(peers.slice(0, 4), false);
    const [found, ...more] = await overlaps(b);
    assert.deepEqual(more, []);
    assert.deepEqual(
      [found.ratee.id, found.raterGroupType, found.cycle, found.reviewersNotShared, found.minimum],
      [ratee.personId, 'PEER', { id: a, name: aName }, 1, 3],
    );
    // The warning does not stop the run: the administrator decides, knowingly.
    assert.equal((await ok(ws.owner, 'cycle_readiness', { ws: ws.id, cycle_id: b })).canActivate, true);
    await ok(ws.owner, 'delete_cycle', {
      ws: ws.id, cycle_id: b, confirm_name: (await ok(ws.owner, 'cycle', { ws: ws.id, cycle_id: b })).name,
    });

    // Two reviewers apart (one swapped for another): still fewer than three.
    const c = await run([peers[0], peers[1], peers[4]], false);
    assert.equal((await overlaps(c))[0].reviewersNotShared, 2);
    await ok(ws.owner, 'delete_cycle', {
      ws: ws.id, cycle_id: c, confirm_name: (await ok(ws.owner, 'cycle', { ws: ws.id, cycle_id: c })).name,
    });

    // The same reviewers, or three or more apart: nothing to take a difference of.
    const same = await run(peers.slice(0, 3), false);
    assert.deepEqual(await overlaps(same), []);
    await ok(ws.owner, 'delete_cycle', {
      ws: ws.id, cycle_id: same, confirm_name: (await ok(ws.owner, 'cycle', { ws: ws.id, cycle_id: same })).name,
    });
    const apart = await run(peers.slice(0, 6), false);
    assert.deepEqual(await overlaps(apart), []);
    // A draft warns of nothing in another draft: only a run that has started counts.
    assert.deepEqual(await overlaps(a), []);
  });
});

describe('8. the count of a withheld group', () => {
  test('is in no report and in nothing a reviewee, a manager or a reviewer can call; administrators see who submitted, as the README says', async () => {
    const s = await scene({ label: 'withheld-count', peers: 4 });
    await review(s, s.ratee, s.assignment.self, 'Mine.');
    await review(s, s.boss, s.assignment.boss, 'From the manager.');
    await review(s, s.peers[0], s.assignment.peer0, 'First of two.');
    await review(s, s.peers[1], s.assignment.peer1, 'Second of two.');
    await ok(s.owner, 'close_cycle', at(s));
    await ok(s.owner, 'release_results', at(s));

    for (const who of [s.ratee, s.boss, s.owner]) {
      const cells = await ok(who, 'report_cells', report(s));
      const peer = cells.results.groups.find((g: any) => g.raterGroupType === 'PEER');
      assert.deepEqual([peer.outcome, peer.responseCount], ['WITHHELD', null]);
      assert.ok(!cells.results.cells.some((c: any) => c.raterGroupType === 'PEER'));
    }
    for (const who of [s.ratee, s.boss, s.peers[0], s.peers[3]]) {
      for (const name of ['cycle_completion', 'cycle_report_ratees', 'cycle_assignments', 'cycle_export_rows', 'admin_home']) {
        await refused(who, name, name === 'admin_home' ? { ws: s.ws.id } : at(s), 'FORBIDDEN');
      }
      await refused(who, 'export_workspace', { ws: s.ws.id }, 'FORBIDDEN');
      const lists = JSON.stringify([
        await ok(who, 'reports_mine', { ws: s.ws.id }), await ok(who, 'reports_team', { ws: s.ws.id }),
        await ok(who, 'my_assignments', { ws: s.ws.id }),
      ]);
      assert.ok(!/submittedCount|assignedCount/.test(lists));
    }
    // What an administrator does see, stated and not denied: who submitted.
    const completion = await ok(s.owner, 'cycle_completion', at(s));
    assert.ok(JSON.stringify(completion).includes('PEER'));
  });
});
