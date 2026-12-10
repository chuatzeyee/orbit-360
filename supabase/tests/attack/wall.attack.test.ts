// The anonymity wall, attacked. Two closed and released runs:
//
//   W  three peers were assigned, two submitted and one only saved: the peer
//      group is under the minimum of three and is withheld whole.
//   D  four peers submitted a rating, and two of them a comment: the group is
//      shown with its count of four, and the comment cell is withheld.
//
// Every peer's comment carries a marker. The attacks are: read a withheld
// word or a withheld number through any function as any person; make the
// group smaller after the fact and read the difference; reach the tables or
// the computation without the door; and tell a report one may not read from
// one that does not exist.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { asAuthenticator, one, sql } from '../helpers/db.ts';
import { ok, refused } from '../helpers/expect.ts';
import { call, raw } from '../helpers/rest.ts';
import { answer, review, scene, type Scene } from '../helpers/domain.ts';
import type { Persona } from '../helpers/personas.ts';
import { storedResults } from '../helpers/results.ts';
import { newId } from '../helpers/tokens.ts';
import { argsFor, functions, member, suite, workspace, type Rpc } from '../helpers/world.ts';

suite();

let W: Scene;
let D: Scene;
let hrW: Persona;
let outsider: Persona;
const marker = (run: string, n: number) => `WALL-${run}-${n}-words`;

const at = (s: Scene) => ({ ws: s.ws.id, cycle_id: s.cycleId });
const report = (s: Scene) => ({ ...at(s), ratee_id: s.ratee.personId! });

/** Every function that reads, and the ones that hand results out, with real identifiers of the run. */
const sweep = async (s: Scene, who: Persona, own: string | null): Promise<Map<string, string>> => {
  const out = new Map<string, string>();
  const chosen = functions().filter((rpc: Rpc) =>
    rpc.kind === 'read' || ['recompute_results', 'release_results', 'cycle_export_rows', 'export_workspace'].includes(rpc.name));
  for (const rpc of chosen) {
    if (!rpc.args.some((arg) => arg.name === 'ws')) {
      continue;
    }
    const answer_ = await call(who, rpc.name, argsFor(rpc, {
      ws: s.ws.id, cycle_id: s.cycleId, ratee_id: s.ratee.personId, person_id: s.ratee.personId,
      survey_id: s.survey.surveyId, version_id: s.survey.versionId,
      assignment_id: own ?? s.assignment.peer0, released: true,
    }));
    assert.ok(answer_.status < 500, `${rpc.name}: HTTP ${answer_.status} ${JSON.stringify(answer_.body)}`);
    out.set(rpc.name, JSON.stringify(answer_.body));
  }
  return out;
};

before(async () => {
  W = await scene({ label: 'wall-w' });
  hrW = await member(W.ws, 'HR_ADMIN');
  outsider = (await workspace('wall-out')).owner;
  await review(W, W.ratee, W.assignment.self, 'Mine.');
  await review(W, W.boss, W.assignment.boss, 'From the manager.');
  await review(W, W.peers[0], W.assignment.peer0, marker('W', 0));
  await review(W, W.peers[1], W.assignment.peer1, marker('W', 1));
  await review(W, W.peers[2], W.assignment.peer2, marker('W', 2), false);

  D = await scene({ label: 'wall-d', peers: 4 });
  await review(D, D.ratee, D.assignment.self, 'Mine.');
  await review(D, D.boss, D.assignment.boss, 'From the manager.');
  for (const [n, peer] of D.peers.entries()) {
    const id = D.assignment[`peer${n}`];
    const opened = await ok(peer, 'my_assignment', { ws: D.ws.id, assignment_id: id });
    await ok(peer, 'save_answers', {
      ws: D.ws.id, assignment_id: id, save_counter: opened.saveCounter,
      answers: JSON.stringify([
        answer(D.survey.q.Listens, 2 + n),
        ...(n < 2 ? [answer(D.survey.q['One thing'], marker('D', n))] : []),
      ]),
    });
    await ok(peer, 'submit_assignment', { ws: D.ws.id, assignment_id: id });
  }
  for (const s of [W, D]) {
    await ok(s.owner, 'close_cycle', at(s));
    await ok(s.owner, 'release_results', at(s));
  }
});

describe('what was withheld is not stored', () => {
  test('W: the peer group has a row that says withheld and nothing else, and no cell', async () => {
    const group = await one(
      `select outcome, response_count, attributed_rater_id from app.result_groups
       where cycle_id = $1 and rater_group_type = 'PEER'`, [W.cycleId],
    );
    assert.deepEqual(group, { outcome: 'WITHHELD', response_count: null, attributed_rater_id: null });
    const cells = await one(`select count(*) as n from app.result_cells where cycle_id = $1 and rater_group_type = 'PEER'`, [W.cycleId]);
    assert.equal(cells.n, 0);
  });

  test('D: the comment cell of the peers is a marker with no figure, no count and no word', async () => {
    const rows = await sql(
      `select to_jsonb(c) - 'cycle_id' - 'ratee_id' - 'workspace_id' - 'rater_group_type' - 'question_id' as cell
       from app.result_cells c where c.cycle_id = $1 and c.rater_group_type = 'PEER' and c.withheld`, [D.cycleId],
    );
    // Three questions are under the minimum: the comment two wrote, and the two choices nobody made.
    assert.equal(rows.length, 3);
    for (const row of rows) {
      assert.deepEqual(row.cell, {
        withheld: true, answer_count: null, mean: null, median: null, mode: null,
        rating_counts: null, option_counts: null, comments: null,
      });
    }
  });

  test('no result row of either run, and no row of the runs themselves, holds a marker', async () => {
    for (const s of [W, D]) {
      const found = await one(
        `select (select count(*) from app.result_cells c where c.cycle_id = $1 and to_jsonb(c)::text like '%WALL-%') as cells,
                (select count(*) from app.result_groups g where g.cycle_id = $1 and to_jsonb(g)::text like '%WALL-%') as groups,
                (select count(*) from app.cycles c where c.id = $1 and to_jsonb(c)::text like '%WALL-%') as runs,
                (select count(*) from app.audit_logs a where a.workspace_id = $2 and to_jsonb(a)::text like '%WALL-%') as audit,
                (select count(*) from app.faults f where to_jsonb(f)::text like '%WALL-%') as faults`,
        [s.cycleId, s.ws.id],
      );
      assert.deepEqual(found, { cells: 0, groups: 0, runs: 0, audit: 0, faults: 0 });
    }
  });
});

describe('no function gives a withheld word or number to anyone', () => {
  test('every reading function, as every kind of person: a marker is seen by the peer who wrote it, in their own review, and by nobody else anywhere', async () => {
    let calls = 0;
    for (const s of [W, D]) {
      const run = s === W ? 'W' : 'D';
      const people: [string, Persona, number | null][] = [
        ['super administrator', s.owner, null], ['reviewee', s.ratee, null], ['manager', s.boss, null],
        ...s.peers.map((peer, n): [string, Persona, number] => [`peer ${n}`, peer, n]),
        ['outsider', outsider, null],
      ];
      if (s === W) {
        people.push(['HR administrator', hrW, null]);
      }
      for (const [label, who, peer] of people) {
        const answers = await sweep(s, who, peer === null ? null : s.assignment[`peer${peer}`]);
        calls += answers.size;
        for (const [name, text] of answers) {
          for (let n = 0; n < s.peers.length; n += 1) {
            const mine = peer === n && ['my_assignment', 'export_workspace'].includes(name);
            if (!mine) {
              assert.ok(!text.includes(marker(run, n)), `${name} as ${label} of ${run} shows the words of peer ${n}`);
            } else if (name === 'my_assignment' && n < 2) {
              // The sweep does reach real words: a peer who submitted a
              // comment reads their own. (What W's third peer saved and never
              // submitted was dropped at close.)
              assert.ok(text.includes(marker(run, n)), `${label} of ${run} reads their own words`);
            }
          }
        }
      }
    }
    assert.ok(calls > 300, `${calls} calls were made`);
  });

  test('W: wherever the peer group appears it is withheld with a count of null, for every person who may read the report', async () => {
    for (const who of [W.owner, hrW, W.ratee, W.boss]) {
      const read = await ok(who, 'report_cells', report(W));
      const peers = read.results.groups.find((g: any) => g.raterGroupType === 'PEER');
      assert.equal(peers.outcome, 'WITHHELD');
      assert.equal(peers.responseCount, null);
      assert.ok(read.results.cells.every((c: any) => c.raterGroupType !== 'PEER'));
    }
    const rows = await ok(W.owner, 'cycle_export_rows', at(W));
    assert.ok(JSON.stringify(rows).includes('"outcome":"WITHHELD","responseCount":null'));
    const list = await ok(W.owner, 'cycle_report_ratees', at(W));
    assert.deepEqual(list.items[0].groupsNotShown, ['PEER']);
  });

  test('D: the report of a shown group names no peer: no identifier, name or address of any of the four', async () => {
    const people = await sql('select id, display_name, email, username from app.people where id = any($1)', [D.peers.map((p) => p.personId)]);
    assert.equal(people.length, 4);
    for (const who of [D.owner, D.ratee, D.boss]) {
      const text = JSON.stringify(await ok(who, 'report_cells', report(D)));
      for (const person of people) {
        for (const value of [person.id, person.display_name, person.email, person.username]) {
          assert.ok(!text.includes(value), `the report names ${value}`);
        }
      }
      for (const id of Object.values(D.assignment)) {
        assert.ok(!text.includes(id), 'the report names no assignment');
      }
    }
  });
});

describe('differencing: the group cannot be made smaller, and a second computation says the same', () => {
  test('D: one cell for the four, with the count of four; the same from every door', async () => {
    const read = await ok(D.owner, 'report_cells', report(D));
    const listens = read.results.cells.filter((c: any) => c.raterGroupType === 'PEER' && c.questionId === D.survey.q.Listens.id);
    assert.equal(listens.length, 1);
    assert.equal(listens[0].answerCount, 4);
    assert.equal(listens[0].mean, 3.5);
    for (const who of [D.ratee, D.boss]) {
      assert.deepEqual(await ok(who, 'report_cells', report(D)), read);
    }
    const exported = await ok(D.owner, 'cycle_export_rows', at(D));
    assert.deepEqual(exported.reports[0].results, read.results);
  });

  test('after close nobody can take a reviewer out, change an answer, lower the minimum or drop the reviewee', async () => {
    const before_ = await storedResults(D.cycleId);
    const tries: [Persona, string, Record<string, unknown>][] = [
      [D.owner, 'remove_assignment', { ...at(D), assignment_id: D.assignment.peer3 }],
      [D.owner, 'set_cycle_ratees', { ...at(D), people: '[]' }],
      [D.owner, 'add_assignments', { ...at(D), assignment_rows: JSON.stringify([{ raterId: D.boss.personId, rateeId: D.ratee.personId, raterGroupType: 'PEER' }]) }],
      [D.owner, 'activate_cycle', { ...at(D), confirmed: '[]' }],
      [D.owner, 'close_cycle', at(D)],
      [D.peers[3], 'save_answers', { ws: D.ws.id, assignment_id: D.assignment.peer3, save_counter: 1, answers: JSON.stringify([answer(D.survey.q.Listens, 1)]) }],
      [D.peers[3], 'submit_assignment', { ws: D.ws.id, assignment_id: D.assignment.peer3 }],
      [W.peers[2], 'submit_assignment', { ws: W.ws.id, assignment_id: W.assignment.peer2 }],
    ];
    for (const [who, name, args] of tries) {
      const answer_ = await call(who, name, args);
      assert.ok(answer_.status >= 400 && answer_.status < 500, `${name}: HTTP ${answer_.status} ${JSON.stringify(answer_.body)}`);
    }
    // Deactivating a reviewer, or moving the reviewee to another manager, changes nothing stored.
    await ok(D.owner, 'deactivate_person', { ws: D.ws.id, person_id: D.peers[3].personId });
    await ok(D.owner, 'recompute_results', at(D));
    assert.equal(await storedResults(D.cycleId), before_);
    await ok(D.owner, 'reactivate_person', { ws: D.ws.id, person_id: D.peers[3].personId });
  });

  test('computing again, and again, stores the same bytes: the order of the comments does not move', async () => {
    for (const s of [W, D]) {
      const first = await storedResults(s.cycleId);
      const read = await ok(s.owner, 'report_cells', report(s));
      for (let n = 0; n < 3; n += 1) {
        await ok(s.owner, 'recompute_results', at(s));
        assert.equal(await storedResults(s.cycleId), first);
      }
      const again = await ok(s.owner, 'report_cells', report(s));
      assert.deepEqual(again.results, read.results);
    }
  });

  test('as the owner of the database, a stored minimum cannot be lowered once a run has left draft, nor a result edited', async () => {
    const attempt = async (statement: string, values: unknown[]) => {
      try {
        await sql(statement, values);
        return null;
      } catch (error: any) {
        return error.code as string;
      }
    };
    assert.equal(await attempt(`update app.cycle_rater_groups set min_responses = 2 where cycle_id = $1 and group_type = 'PEER'`, [W.cycleId]), 'ORBGF');
    assert.equal(await attempt(`update app.cycle_rater_groups set min_responses = 3 where cycle_id = $1 and group_type = 'PEER'`, [D.cycleId]), 'ORBGF');
    assert.equal(await attempt(`update app.result_groups set outcome = 'SHOWN', response_count = 3 where cycle_id = $1 and rater_group_type = 'PEER'`, [W.cycleId]), 'ORBRF');
    assert.equal(await attempt(`update app.result_cells set withheld = false, answer_count = 3, comments = '["a","b","c"]' where cycle_id = $1 and withheld`, [D.cycleId]), 'ORBRF');
    assert.equal(await attempt(
      `insert into app.result_groups (cycle_id, ratee_id, rater_group_type, workspace_id, outcome, response_count, min_applied)
       select cycle_id, ratee_id, 'DIRECT_REPORT', workspace_id, 'SHOWN', 2, 3 from app.result_groups where cycle_id = $1 limit 1`, [W.cycleId]),
    '23514');
  });
});

describe('a report one may not read is a report that does not exist', () => {
  test('a peer, the reviewee of another run, a member with no part in it and an outsider get the answer of a run that names nothing, word for word', async () => {
    const bystander = await member(W.ws, 'STAFF');
    const manager = await member(W.ws, 'MANAGER');
    for (const who of [W.peers[0], W.peers[2], bystander, manager]) {
      const none = await call(who, 'report_cells', { ...report(W), cycle_id: newId() });
      assert.equal(none.body.code, 'REPORT_NOT_FOUND');
      for (const args of [report(W), { ...report(W), ratee_id: W.peers[0].personId }, { ...report(W), ratee_id: newId() }]) {
        const real = await call(who, 'report_cells', args);
        assert.equal(real.status, none.status);
        assert.deepEqual(real.body, none.body);
      }
    }
    const far = await call(outsider, 'report_cells', report(W));
    assert.deepEqual(far.body, (await call(outsider, 'report_cells', { ...report(W), ws: newId() })).body);
    assert.equal(far.body.code, 'NOT_FOUND');
    assert.equal((await call(null, 'report_cells', report(W))).status, 401);
  });

  test('a release withdrawn closes the door on the reviewee and the manager at once, exactly as before it was opened', async () => {
    const none = await call(W.ratee, 'report_cells', { ...report(W), cycle_id: newId() });
    await ok(W.owner, 'release_results', { ...at(W), released: false });
    for (const who of [W.ratee, W.boss]) {
      const shut = await call(who, 'report_cells', report(W));
      assert.deepEqual(shut.body, none.body);
      assert.deepEqual((await ok(who, who === W.ratee ? 'reports_mine' : 'reports_team', { ws: W.ws.id })).items, []);
    }
    await ok(W.owner, 'report_cells', report(W));
    await ok(W.owner, 'release_results', at(W));
    await ok(W.ratee, 'report_cells', report(W));
  });

  test('a member cannot release, recompute or export, whatever they are to the reviewee', async () => {
    for (const who of [W.ratee, W.boss, W.peers[0]]) {
      for (const name of ['release_results', 'recompute_results', 'cycle_export_rows', 'cycle_reports', 'cycle_report_ratees']) {
        await refused(who, name, at(W), 'FORBIDDEN');
      }
    }
  });
});

describe('around the door', () => {
  const attempt = async (who: Persona, role: string, statement: string, values: unknown[] = []): Promise<string | null> => {
    // Connected as the Data API connects, with the claims of a signed-in super administrator.
    const client = await asAuthenticator();
    try {
      await client.query('begin');
      await client.query(`select set_config('request.jwt.claims', $1, true)`, [
        JSON.stringify({ sub: who.userId, role, session_id: who.sessionId }),
      ]);
      await client.query(`set local role ${role}`);
      await client.query(statement, values);
      return null;
    } catch (error: any) {
      return error.code;
    } finally {
      await client.query('rollback').catch(() => undefined);
      await client.end();
    }
  };

  test('inside the database as a browser role: the tables, the answers and every function behind the door are refused for want of privilege', async () => {
    for (const role of ['anon', 'authenticated']) {
      for (const statement of [
        'select * from app.result_cells limit 1', 'select * from app.result_groups limit 1',
        'select * from app.responses limit 1', 'delete from app.result_groups',
        `update app.result_cells set withheld = false`,
        `select * from app.run_answers('${W.cycleId}')`, `select app.compute_results('${W.cycleId}')`,
        `select app.report_of(c, '${W.ratee.personId}') from app.cycles c`,
        `select app.result_bytes('${W.cycleId}')`,
        `select app.rating_figures(array[1,2,3], 1, 5, 1)`,
      ]) {
        assert.equal(await attempt(W.owner, role, statement), '42501', `${role}: ${statement}`);
      }
    }
  });

  test('through the Data API: the computation and the tables answer to no address, in any schema', async () => {
    for (const who of [W.owner, W.peers[0]]) {
      for (const profile of ['app', 'api', 'public']) {
        const headers = { 'content-profile': profile, 'accept-profile': profile };
        for (const [method, path, body] of [
          ['POST', '/rpc/compute_results', { cycle: W.cycleId }], ['POST', '/rpc/run_answers', { cycle: W.cycleId }],
          ['POST', '/rpc/report_of', { ratee: W.ratee.personId }],
          ['GET', '/result_cells?select=*', undefined], ['GET', '/result_groups?select=*', undefined],
          ['GET', '/responses?select=*', undefined],
        ] as [string, string, unknown][]) {
          const answer_ = await raw(who, method, path, body, headers);
          assert.ok(answer_.status >= 400 && answer_.status < 500, `${method} ${path} as ${profile}: HTTP ${answer_.status}`);
          assert.ok(!JSON.stringify(answer_.body).includes('WALL-'));
        }
      }
    }
  });

  test('a select or a filter on the door reaches nothing more than the door gives', async () => {
    const plain = JSON.stringify(await ok(W.ratee, 'report_cells', report(W)));
    for (const path of [
      '/rpc/report_cells?select=*,result_cells(*)', '/rpc/report_cells?select=*,responses(*)',
      '/rpc/report_cells?withheld=eq.true', '/rpc/reports_mine?select=result_groups(*)',
    ]) {
      const answer_ = await call(W.ratee, '', {}, { method: 'POST', path, rawBody: JSON.stringify(report(W)) });
      const text = JSON.stringify(answer_.body);
      assert.ok(!text.includes('WALL-'), path);
      assert.ok(answer_.status >= 400 || text.length <= plain.length + 200, path);
    }
  });
});
