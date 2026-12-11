// The largest calls at the plan's ceilings, each under two seconds locally,
// and the disk a full run really takes against the bytes it was charged.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, sql } from '../helpers/db.ts';
import { assertCounted, ok, refused } from '../helpers/expect.ts';
import { design, DESIGN_BYTES } from '../helpers/designs.ts';
import { answer, canonical, cycleBody, seen } from '../helpers/domain.ts';
import type { Persona } from '../helpers/personas.ts';
import { direct, member, suite, workspace } from '../helpers/world.ts';

suite();

const timed = async <T>(label: string, most: number, body: () => Promise<T>): Promise<T> => {
  const from = performance.now();
  const out = await body();
  const took = performance.now() - from;
  assert.ok(took < most, `${label} took ${took.toFixed(0)} ms, over ${most} ms`);
  return out;
};
const disk = async () =>
  (await one(`select sum(pg_total_relation_size(c.oid)) as bytes from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'app' and c.relkind = 'r'`)).bytes;

describe('a run at the ceilings', () => {
  test('publish, add 400 assignments, activate, a full run of saves, close: each call under 2 s, the disk within 1.3 of the charge', async () => {
    const A = await workspace('load');
    const people: Persona[] = [A.owner];
    for (let at = 0; at < 49; at += 1) {
      people.push(await member(A, 'STAFF'));
    }
    await refused(A.owner, 'create_person', { ws: A.id, body: JSON.stringify({ username: 'one.more', displayName: 'One More', email: 'one.more@orbit.test', role: 'STAFF' }) }, 'QUOTA_EXCEEDED');

    // A questionnaire of 60 questions, close to the bound on its text.
    const long = (n: number) => `Question ${n}. ${'How well does this person do the thing in question? '.repeat(22)}`;
    const questions = Array.from({ length: 60 }, (_, n) => {
      const common = { title: `Q${n}`, text: long(n), selfText: null, category: `Category ${n % 6}`, isRequired: n < 50 };
      if (n < 50) {
        return { ...common, type: 'RATING', scale: { min: 1, max: 5, step: 1, minLabel: null, maxLabel: null }, ratingDisplay: 'NUMERIC' };
      }
      if (n < 55) {
        return { ...common, type: 'TEXT' };
      }
      return { ...common, type: 'MCQ', allowsMultiple: true, options: Array.from({ length: 10 }, (_, o) => ({ text: `Option ${o}` })) };
    });
    const made = await ok(A.owner, 'create_survey', { ws: A.id, body: '{"title":"At the ceiling"}' });
    const body = { title: 'At the ceiling', description: null, displayMode: 'ALL_AT_ONCE', sections: [{ name: 'Everything', description: null, questions }] };
    const saved = await timed('save_survey_draft', 2000, () => ok(A.owner, 'save_survey_draft', { ws: A.id, survey_id: made.id, body: JSON.stringify(body), edit_counter: 0 }));
    const text = canonical(saved.definition);
    assert.ok(text.length > 85000 && text.length <= 100000, `the text is ${text.length} bytes`);
    const out = await timed('publish_survey', 2000, () => ok(A.owner, 'publish_survey', { ws: A.id, survey_id: made.id, canonical_text: text, edit_counter: 1 }));
    const qs = saved.definition.sections[0].questions;

    const before_ = { disk: await disk(), used: (await one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id])).used_bytes };
    const cycle = await ok(A.owner, 'create_cycle', { ws: A.id, body: JSON.stringify(cycleBody(out.version.id, { raterGroups: ['PEER'] })) });
    const at = { ws: A.id, cycle_id: cycle.id };
    const ratees = people.slice(0, 40);
    await timed('set_cycle_ratees', 2000, () => ok(A.owner, 'set_cycle_ratees', { ...at, people: JSON.stringify(ratees.map((p) => p.personId)) }));
    await refused(A.owner, 'set_cycle_ratees', { ...at, people: JSON.stringify(people.slice(0, 41).map((p) => p.personId)) }, 'QUOTA_EXCEEDED');
    // Ten peers each: 400 assignments, the ceiling, in one call.
    const rows = ratees.flatMap((ratee, r) => Array.from({ length: 10 }, (_, k) => ({
      raterId: people[(r + 1 + k) % 50].personId, rateeId: ratee.personId, raterGroupType: 'PEER',
    })));
    const added = await timed('add_assignments', 2000, () => ok(A.owner, 'add_assignments', { ...at, assignment_rows: JSON.stringify(rows) }));
    assert.equal(added.addedCount, 400);
    const more = await refused(A.owner, 'add_assignments', { ...at, assignment_rows: JSON.stringify([{ raterId: people[45].personId, rateeId: ratees[0].personId, raterGroupType: 'PEER' }]) }, 'QUOTA_EXCEEDED');
    assert.equal(more.limit, 'assignments');
    for (const name of ['cycle_readiness', 'cycle_ratees', 'cycle_completion', 'generation_inputs', 'cycle']) {
      await timed(name, 2000, () => ok(A.owner, name, at));
    }
    await timed('cycle_assignments', 2000, () => ok(A.owner, 'cycle_assignments', { ...at, filter: '{"pageSize":200}' }));

    // The ceilings do not fit the budget all at once, on purpose (design 4.7).
    const tooBig = await timed('activate_cycle refused', 2000, () => refused(A.owner, 'activate_cycle', at, 'QUOTA_EXCEEDED'));
    assert.ok(tooBig.needed > 8000000, `the run at every ceiling would reserve ${tooBig.needed}`);
    // Half the reviewees: 200 assignments, which fits.
    const kept = ratees.slice(0, 20);
    const dropped = await ok(A.owner, 'set_cycle_ratees', { ...at, people: JSON.stringify(kept.map((p) => p.personId)) });
    assert.equal(dropped.removedAssignmentCount, 200);
    const started = await timed('activate_cycle', 2000, () => ok(A.owner, 'activate_cycle', at));
    await seen(cycle.id);
    // The last term is the counts of the result cells: for each of 20 reviewees and 4 groups,
    // 50 scales of five (2 + 5 x 26) and 5 choices of ten (2 + 10 x 70).
    assert.ok(started.reservedBytes === 200 * (450 + 350 + 60 * 220 + 5 * 402 + 6000) + 20 * 60 * 1600 + 20 * 600 + 20 * 4 * (50 * 132 + 5 * 702), `reserved ${started.reservedBytes}`);
    await assertCounted(A.id);

    // Every reviewer answers everything, with comments up to the allowance.
    const byRater = new Map(people.map((p) => [p.personId, p]));
    const changes = qs.map((q: any, n: number) => {
      if (q.type === 'RATING') return answer(q, 1 + (n % 5));
      if (q.type === 'TEXT') return answer(q, 'x'.repeat(600));
      return answer(q, q.options.map((o: any) => o.id));
    });
    const list = (await ok(A.owner, 'cycle_assignments', { ...at, filter: '{"pageSize":200}' })).items;
    assert.equal(list.length, 200);
    let slowest = 0;
    for (const item of list) {
      const who = byRater.get(item.rater.id)!;
      await direct(who, 'my_assignment', [A.id, item.id]);
      const from = performance.now();
      const savedAnswers = await direct(who, 'save_answers', [A.id, item.id, JSON.stringify(changes), 0]);
      slowest = Math.max(slowest, performance.now() - from);
      assert.equal(savedAnswers.answeredCount, 60, JSON.stringify(savedAnswers));
      const done = await direct(who, 'submit_assignment', [A.id, item.id]);
      assert.equal(done.status, 'SUBMITTED');
    }
    assert.ok(slowest < 2000, `the slowest save of 60 answers took ${slowest.toFixed(0)} ms`);
    await timed('my_assignments', 2000, () => ok(people[1], 'my_assignments', { ws: A.id }));
    await timed('cycle_completion', 2000, () => ok(A.owner, 'cycle_completion', at));
    const closed = await timed('close_cycle', 2000, () => ok(A.owner, 'close_cycle', at));
    assert.equal(closed.submittedAssignmentCount, 200);
    await timed('export_workspace', 2000, () => ok(A.owner, 'export_workspace', { ws: A.id }));
    await assertCounted(A.id);

    // What the run really takes on disk against what it was charged. The
    // reservation was the larger figure, so the promise held throughout.
    await sql('vacuum app.responses, app.assignments');
    const grown = (await disk()) - before_.disk;
    const charged = (await one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id])).used_bytes - before_.used;
    const factor = grown / charged;
    console.log(`      a full run: ${charged} bytes charged, ${grown} bytes of disk, factor ${factor.toFixed(2)}; reserved at activation ${started.reservedBytes}`);
    assert.ok(factor <= 1.3, `the disk grew ${factor.toFixed(2)} times the charge`);
    assert.ok(grown <= started.reservedBytes * 1.3, 'the reservation covered the disk the answers took');
  });
});

describe('report designs at the ceilings', () => {
  test('each call with a design of 204,800 bytes is under 2 s; four templates of five versions and a draft are 4.9 MB counted, inside the budget', async () => {
    const A = await workspace('load-designs');
    const base = await design((d) => { d.pages[0].name = ''; });
    // Random text, as a determined filler's would be: it does not compress.
    const full = () => {
      const room = DESIGN_BYTES - Buffer.byteLength(base);
      const d = JSON.parse(base);
      d.pages[0].name = Array.from({ length: Math.ceil(room / 10) }, () => Math.random().toString(36).slice(2, 12).padEnd(10, 'x')).join('').slice(0, room);
      return JSON.stringify(d);
    };
    const before_ = (await one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id])).used_bytes;
    let last: any = null;
    for (let t = 0; t < 4; t += 1) {
      const made = await timed('create_report_template', 2000, () =>
        ok(A.owner, 'create_report_template', { ws: A.id, body: JSON.stringify({ name: `Full ${t}` }), definition: full() }));
      let counter = made.editCounter;
      const saved = await timed('save_report_template_draft', 2000, () =>
        ok(A.owner, 'save_report_template_draft', { ws: A.id, template_id: made.id, definition: full(), edit_counter: counter }));
      counter = saved.editCounter;
      for (let v = 0; v < 5; v += 1) {
        const text = full();
        assert.equal(Buffer.byteLength(text), DESIGN_BYTES);
        last = await timed('publish_report_template', 2000, () =>
          ok(A.owner, 'publish_report_template', { ws: A.id, template_id: made.id, definition: text, edit_counter: counter }));
        counter = last.template.editCounter;
      }
      await timed('start_report_template_draft', 2000, () => ok(A.owner, 'start_report_template_draft', { ws: A.id, template_id: made.id }));
      await timed('report_template', 2000, () => ok(A.owner, 'report_template', { ws: A.id, template_id: made.id }));
    }
    await timed('report_templates', 2000, () => ok(A.owner, 'report_templates', { ws: A.id }));
    await timed('report_template_version', 2000, () =>
      ok(A.owner, 'report_template_version', { ws: A.id, template_id: last.templateId, version_id: last.id }));
    const used = (await one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id])).used_bytes;
    const counted = used - before_;
    console.log(`      designs at the ceilings: ${counted} bytes counted of a budget of 8000000`);
    assert.ok(counted >= 24 * DESIGN_BYTES && counted < 5000000, `${counted} bytes counted`);
    assert.ok(used < 8000000);
    await assertCounted(A.id);
  });
});

describe('a pasted list at the ceilings', () => {
  test('49 people with names, titles and managers at their longest fill an organisation to 50 in one call under 2 s', async () => {
    const A = await workspace('load-list');
    // Every field at its bound, each person reporting to the one before.
    const email = (at: number) => `${'p'.repeat(60)}.${at}@${'d'.repeat(170)}.orbit.test`;
    const people = Array.from({ length: 49 }, (_, at) => ({
      displayName: `${'N'.repeat(97)}${String(at).padStart(3, '0')}`,
      email: email(at),
      role: at % 5 === 0 ? 'MANAGER' : 'STAFF',
      jobTitle: 'T'.repeat(100),
      managerEmail: at === 0 ? A.owner.email : email(at - 1),
    }));
    const body = JSON.stringify({ people });
    assert.ok(Buffer.byteLength(body) < 100000, `the longest list is ${Buffer.byteLength(body)} bytes`);
    const { added } = await timed('add_people', 2000, () => ok(A.owner, 'add_people', { ws: A.id, body }));
    assert.equal(added.length, 49);
    assert.equal(added[48].manager.id, added[47].id);
    assert.equal((await one('select count(*) as n from app.people where workspace_id = $1', [A.id])).n, 50);
    const details = await refused(
      A.owner, 'add_people',
      { ws: A.id, body: JSON.stringify({ people: [{ displayName: 'One More', email: 'one.more.listed@orbit.test', role: 'STAFF' }] }) },
      'QUOTA_EXCEEDED',
    );
    assert.deepEqual(details, { limit: 'people', held: 50, most: 50, needed: 1 });
    await timed('people', 2000, () => ok(A.owner, 'people', { ws: A.id, filter: JSON.stringify({ pageSize: 100 }) }));
    await assertCounted(A.id);
    const used = (await one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id])).used_bytes;
    console.log(`      a list at the ceilings: ${Buffer.byteLength(body)} bytes sent, ${used} bytes counted of a budget of 8000000`);
  });
});
