// SQL against the engine on designs: the designs of tools/db/cases/designs.json
// were drawn by the engine's own generator, each with what the engine's
// showsEveryComment and data.minimums.figures answer. SQL must answer the same
// for every one, and publish exactly those that show every comment.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { stale } from '../../tools/db/emit-cases.mjs';
import { one, withPlan } from './helpers/db.ts';
import { assertCounted, ok, refused } from './helpers/expect.ts';
import { designCases, type DesignCase } from './helpers/designs.ts';
import { sha256 } from './helpers/domain.ts';
import { suite, workspace, type Workspace } from './helpers/world.ts';

suite();

const ALL: DesignCase[] = designCases();
let A: Workspace;
before(async () => {
  A = await workspace('design-cases');
});

describe('the designs the engine drew', () => {
  test('are current, and cover both answers of the comment rule and every kind of minimum', async () => {
    assert.deepEqual((await stale()).filter((file) => file === 'designs.json'), []);
    assert.ok(ALL.length >= 40);
    assert.ok(ALL.filter((c) => c.showsEveryComment).length >= 10);
    assert.ok(ALL.filter((c) => !c.showsEveryComment).length >= 10);
    assert.deepEqual([...new Set(ALL.map((c) => c.minimum))].sort(), [20, 3, 4, 5, null]);
    for (const c of ALL) {
      assert.equal(sha256(c.text), c.checksum, c.name);
    }
  });

  test('SQL lifts out of each what the engine does', async () => {
    for (const c of ALL) {
      const lifted = (await one('select app.check_design($1, 204800, false) as lifted', [c.text])).lifted;
      assert.deepEqual(lifted, { schemaVersion: 2, minResponses: c.minimum, showsEveryComment: c.showsEveryComment }, c.name);
    }
  });

  test('each is taken as a draft; it is published exactly when the engine says it shows every comment', async () => {
    await withPlan({ max_report_templates: 1000 }, async () => {
      for (const c of ALL) {
        const draft = await ok(A.owner, 'create_report_template', { ws: A.id, body: JSON.stringify({ name: c.name }), definition: c.text });
        const publish = { ws: A.id, template_id: draft.id, definition: c.text, edit_counter: draft.editCounter };
        if (c.showsEveryComment) {
          const version = await ok(A.owner, 'publish_report_template', publish);
          assert.equal(version.contentChecksum, c.checksum, c.name);
          assert.equal(version.minResponses, c.minimum, c.name);
        } else {
          const details = await refused(A.owner, 'publish_report_template', publish, 'REPORT_TEMPLATE_DOES_NOT_FIT');
          assert.equal(details.path, 'pages');
        }
      }
    });
    const stored = await one(
      `select count(*) as versions, count(*) filter (where not shows_every_comment) as hiding
       from app.report_template_versions where workspace_id = $1`, [A.id],
    );
    assert.deepEqual(stored, { versions: ALL.filter((c) => c.showsEveryComment).length, hiding: 0 });
    await assertCounted(A.id);
  });
});
