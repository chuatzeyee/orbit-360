// Attack: fill the database from one account. The challenge's worst case
// replayed against the domain: questionnaire versions at their bounds,
// templates at theirs, runs at theirs, then a third workspace. It ends in
// QUOTA_EXCEEDED, with the disk it really took under the design's figure.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, withPlan } from '../helpers/db.ts';
import { assertCounted, ok } from '../helpers/expect.ts';
import { call } from '../helpers/rest.ts';
import { canonical, cycleBody } from '../helpers/domain.ts';
import { suite, workspace } from '../helpers/world.ts';

suite();

const disk = async () =>
  (await one(`select sum(pg_total_relation_size(c.oid)) as bytes from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'app' and c.relkind = 'r'`)).bytes;
const usage = (ws: string) => one('select used_bytes, reserved_bytes from app.workspace_usage where workspace_id = $1', [ws]);

describe('one account against the byte budget', () => {
  test('versions, templates and runs at their bounds stop at QUOTA_EXCEEDED, inside the budget and its disk', async () => {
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
    const standard = await one('select definition from app.report_template_versions where workspace_id is null');
    for (let t = 0; t < 5; t += 1) {
      const definition = { ...standard.definition, shortLabels: Array.from({ length: 100 }, () => ({ label: noise(480) })) };
      note(await call(A.owner, 'create_report_template', { ws: A.id, body: JSON.stringify({ name: `Filler ${t}` }), definition: JSON.stringify(definition) }));
    }
    for (let c = 0; c < 9; c += 1) {
      note(await call(A.owner, 'create_cycle', { ws: A.id, body: JSON.stringify(cycleBody(lastVersion!, { description: noise(2000) })) }));
    }

    const end = await usage(A.id);
    const grown = (await disk()) - before_;
    console.log(`      one workspace filled: ${end.used_bytes} bytes counted, ${grown} bytes of disk; ${JSON.stringify(codes)}`);
    // The ceilings bind before the budget does: with every count at its bound
    // the workspace holds under half its budget, and every further call is
    // refused. (The budget itself is shown to bite in budget.test.ts and, for
    // a run's reservation, in state-machine.test.ts.)
    for (const limit of ['versionsPerSurvey', 'surveys', 'reportTemplates', 'openCycles']) {
      assert.ok(codes[`QUOTA_EXCEEDED:${limit}`] >= 1, `stopped by ${limit}`);
    }
    assert.ok(end.used_bytes + end.reserved_bytes <= 8000000, 'never over the budget');
    assert.ok(end.used_bytes > 3000000, 'and the attack did fill what the ceilings allow');
    assert.ok(grown < 8.4 * 1.3 * 1048576, `one full workspace took ${grown} bytes of disk`);
    await assertCounted(A.id);

    // A full workspace can still be exported and deleted: the way out stays open.
    assert.equal((await call(A.owner, 'export_workspace', { ws: A.id })).status, 200);
    // The account's second workspace is its last.
    await withPlan({ max_workspaces_owned: 2 }, async () => {
      assert.equal((await call(A.owner, 'create_workspace', { name: 'Second of two' })).status, 200);
      const third = await call(A.owner, 'create_workspace', { name: 'Third' });
      assert.equal(third.body.code, 'QUOTA_EXCEEDED', JSON.stringify(third.body));
    });
    await ok(A.owner, 'delete_workspace', { ws: A.id, confirm_name: A.name });
  });
});
