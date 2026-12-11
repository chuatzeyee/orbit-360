// Attack: fill the database from one account. The challenge's worst case
// replayed against the domain: questionnaire versions at their bounds,
// templates at theirs, runs at theirs, then a third workspace. It ends in
// QUOTA_EXCEEDED, with the disk it really took under the design's figure.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, sql, withPlan } from '../helpers/db.ts';
import { assertCounted, ok } from '../helpers/expect.ts';
import { call } from '../helpers/rest.ts';
import { design, DESIGN_BYTES } from '../helpers/designs.ts';
import { canonical, cycleBody } from '../helpers/domain.ts';
import { suite, workspace, slug } from '../helpers/world.ts';

suite();

const disk = async () =>
  (await one(`select sum(pg_total_relation_size(c.oid)) as bytes from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'app' and c.relkind = 'r'`)).bytes;
/** What autovacuum does in time, done now: the rows that drafts replaced are given back. */
const settle = () => sql('vacuum full app.surveys, app.report_templates');
const usage = (ws: string) => one('select used_bytes, reserved_bytes from app.workspace_usage where workspace_id = $1', [ws]);

describe('one account against the byte budget', () => {
  test('versions, templates and runs at their bounds stop at QUOTA_EXCEEDED, inside the budget and its disk', async () => {
    await settle();
    const before_ = await disk();
    const A = await workspace('greedy');
    const codes: Record<string, number> = {};
    const note = (answer: any) => {
      const code = answer.status === 200 ? 'ok' : `${answer.body?.code}:${answer.body?.details?.limit ?? ''}`;
      codes[code] = (codes[code] ?? 0) + 1;
      return answer;
    };
    // Random text does not compress, as a determined filler's would not.
    const noise = (n: number) => Array.from({ length: n }, () => Math.random().toString(36).slice(2)).join(' ').slice(0, n);
    const big = (title: string) => ({
      title, description: null, displayMode: 'SEQUENTIAL',
      sections: [{
        name: 'Filler', description: noise(1900),
        questions: Array.from({ length: 45 }, (_, n) => ({
          type: 'TEXT', title: `Q${n}`, text: noise(1900), selfText: null, category: 'Filler', isRequired: false,
        })),
      }],
    });

    let lastVersion: string | null = null;
    for (let s = 0; s < 7; s += 1) {
      const made = note(await call(A.owner, 'create_survey', { ws: A.id, body: JSON.stringify({ title: `Filler ${s}` }) }));
      if (made.status !== 200) continue;
      let counter = 0;
      for (let v = 0; v < 6; v += 1) {
        const saved = note(await call(A.owner, 'save_survey_draft', { ws: A.id, survey_id: made.body.id, body: JSON.stringify(big(`Filler ${s}`)), edit_counter: counter }));
        if (saved.status !== 200) break;
        const text = canonical(saved.body.definition);
        assert.ok(text.length > 90000 && text.length <= 100000);
        const out = note(await call(A.owner, 'publish_survey', { ws: A.id, survey_id: made.body.id, canonical_text: text, edit_counter: saved.body.editCounter }));
        if (out.status !== 200) break;
        lastVersion = out.body.version.id;
        counter = out.body.survey.editCounter;
      }
    }
    for (let c = 0; c < 9; c += 1) {
      note(await call(A.owner, 'create_cycle', { ws: A.id, body: JSON.stringify(cycleBody(lastVersion!, { description: noise(2000) })) }));
    }
    // Report designs at their bound of 204,800 bytes: five templates asked for,
    // each with six versions asked for and a draft started after them.
    const base = await design((d) => { d.pages[0].name = ''; });
    const full = () => {
      const d = JSON.parse(base);
      d.pages[0].name = noise(DESIGN_BYTES - Buffer.byteLength(base));
      return JSON.stringify(d);
    };
    for (let t = 0; t < 5; t += 1) {
      const made = note(await call(A.owner, 'create_report_template', { ws: A.id, body: JSON.stringify({ name: `Filler ${t}` }), definition: full() }));
      if (made.status !== 200) continue;
      let counter = made.body.editCounter;
      for (let v = 0; v < 6; v += 1) {
        const out = note(await call(A.owner, 'publish_report_template', { ws: A.id, template_id: made.body.id, definition: full(), edit_counter: counter }));
        if (out.status !== 200) break;
        counter = out.body.template.editCounter;
      }
      note(await call(A.owner, 'start_report_template_draft', { ws: A.id, template_id: made.body.id }));
    }

    const end = await usage(A.id);
    // Every save of a draft leaves the draft it replaced behind as dead rows,
    // which the counter does not count and which the database reuses only
    // after it has cleaned up. Filled this fast, before any clean-up, the
    // workspace takes more disk than the design's figure; once cleaned up it
    // takes what it holds.
    const unsettled = (await disk()) - before_;
    await settle();
    const grown = (await disk()) - before_;
    console.log(`      one workspace filled: ${end.used_bytes} bytes counted, ${grown} bytes of disk (${unsettled} before the replaced drafts were cleaned up); ${JSON.stringify(codes)}`);
    assert.ok(unsettled < 2 * 8000000, `before any clean-up one full workspace took ${unsettled} bytes of disk`);
    // The ceilings of the questionnaires and the runs bind before the budget
    // does. The designs do not all fit beside them: four templates of five
    // versions and a draft at the bound are 4.9 MB, and what the questionnaires
    // left of the 8 MB is less, so the budget itself refuses the rest. Either
    // way every further call is refused, and the counter never passes the budget.
    for (const limit of ['versionsPerSurvey', 'surveys', 'openCycles']) {
      assert.ok(codes[`QUOTA_EXCEEDED:${limit}`] >= 1, `stopped by ${limit}`);
    }
    assert.ok(
      (codes['QUOTA_EXCEEDED:workspaceBytes'] ?? 0) + (codes['QUOTA_EXCEEDED:reportTemplates'] ?? 0) + (codes['QUOTA_EXCEEDED:versionsPerTemplate'] ?? 0) >= 1,
      `the designs were stopped by the budget or by their ceilings: ${JSON.stringify(codes)}`,
    );
    assert.ok(end.used_bytes + end.reserved_bytes <= 8000000, 'never over the budget');
    assert.ok(end.used_bytes > 7000000, 'and the attack did fill the budget');
    assert.ok(grown < 8.4 * 1.3 * 1048576, `one full workspace took ${grown} bytes of disk`);
    await assertCounted(A.id);

    // A full workspace can still be exported and deleted: the way out stays open.
    assert.equal((await call(A.owner, 'export_workspace', { ws: A.id })).status, 200);
    // The account's second workspace is its last.
    await withPlan({ max_workspaces_owned: 2 }, async () => {
      assert.equal((await call(A.owner, 'create_workspace', { name: 'Second of two', slug: slug() })).status, 200);
      const third = await call(A.owner, 'create_workspace', { name: 'Third', slug: slug() });
      assert.equal(third.body.code, 'QUOTA_EXCEEDED', JSON.stringify(third.body));
    });
    await ok(A.owner, 'delete_workspace', { ws: A.id, confirm_name: A.name });
  });
});
