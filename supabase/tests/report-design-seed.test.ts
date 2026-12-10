// The two templates Orbit ships, as the migrations seed them from the engine.
import { execFileSync } from 'node:child_process';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, sql } from './helpers/db.ts';
import { ok, refused } from './helpers/expect.ts';
import { cycleBody, publish, sha256 } from './helpers/domain.ts';
import { REEL_TEMPLATE_ID, REEL_VERSION_ID, STANDARD_TEMPLATE_ID, STANDARD_VERSION_ID } from './helpers/designs.ts';
import { member, suite, workspace } from './helpers/world.ts';

suite();

// Written out here as in the engine's own spec: a change of either text must be meant.
const STANDARD_CHECKSUM = 'b010fc9a4e171b0f3163e9c6193548bb23be94f9144224b33d9d71ce86300cc7';
const REEL_CHECKSUM = '837eaad1f3f33325144e778ed2e48c62bedb0eef954ad8214d5bb692cbd8969f';

describe('the seed', () => {
  test('is generated from the engine and current', () => {
    execFileSync('node', ['tools/db/emit-seed.mjs', '--check'], { cwd: new URL('../..', import.meta.url) });
  });

  test('holds two templates with no workspace, each with one version whose checksum is the engine\'s', async () => {
    const rows = await sql(
      `select t.id, t.name, t.is_standard, t.state, t.survey_id, t.draft_text, v.id as version_id, v.version_number,
              v.schema_version, v.content_checksum, v.min_responses, v.shows_every_comment,
              octet_length(v.definition_text) as bytes, v.definition_text
       from app.report_templates t join app.report_template_versions v on v.template_id = t.id
       where t.workspace_id is null order by t.is_standard desc`,
    );
    assert.deepEqual(rows.map(({ definition_text: _text, ...row }) => row), [
      {
        id: STANDARD_TEMPLATE_ID, name: 'Standard report', is_standard: true, state: 'PUBLISHED', survey_id: null, draft_text: null,
        version_id: STANDARD_VERSION_ID, version_number: 1, schema_version: 1, content_checksum: STANDARD_CHECKSUM,
        min_responses: null, shows_every_comment: true, bytes: rows[0].bytes,
      },
      {
        id: REEL_TEMPLATE_ID, name: 'Reel', is_standard: false, state: 'PUBLISHED', survey_id: null, draft_text: null,
        version_id: REEL_VERSION_ID, version_number: 1, schema_version: 2, content_checksum: REEL_CHECKSUM,
        min_responses: null, shows_every_comment: true, bytes: 12250,
      },
    ]);
    for (const row of rows) {
      assert.equal(sha256(row.definition_text), row.content_checksum);
      assert.equal(JSON.parse(row.definition_text).schemaVersion, row.schema_version);
    }
    assert.equal((await one('select count(*) as n from app.report_template_versions where workspace_id is null')).n, 2);
  });

  test('every workspace reads both, read-only, the standard one first', async () => {
    const A = await workspace('seed-a');
    const hr = await member(A, 'HR_ADMIN');
    const staff = await member(A, 'STAFF');
    for (const who of [A.owner, hr]) {
      const { items } = await ok(who, 'report_templates', { ws: A.id });
      assert.deepEqual(
        items.map((item: any) => [item.id, item.name, item.isStandard, item.isReadOnly, item.scope, item.survey, item.state, item.latestVersionNumber, item.hasDraft, item.boundCycleCount]),
        [
          [STANDARD_TEMPLATE_ID, 'Standard report', true, true, 'GENERAL', null, 'PUBLISHED', 1, false, 0],
          [REEL_TEMPLATE_ID, 'Reel', false, true, 'GENERAL', null, 'PUBLISHED', 1, false, 0],
        ],
      );
      const reel = await ok(who, 'report_template_version', { ws: A.id, template_id: REEL_TEMPLATE_ID, version_id: REEL_VERSION_ID });
      assert.deepEqual(
        [reel.schemaVersion, reel.contentChecksum, reel.minResponses, reel.publishedBy, reel.checkedSurveyVersionId, reel.templateName],
        [2, REEL_CHECKSUM, null, null, null, 'Reel'],
      );
      assert.equal(sha256(reel.definitionText), REEL_CHECKSUM);
      const standard = await ok(who, 'report_template_version', { ws: A.id, template_id: STANDARD_TEMPLATE_ID, version_id: STANDARD_VERSION_ID });
      assert.equal(sha256(standard.definitionText), STANDARD_CHECKSUM);
      assert.equal(JSON.parse(standard.definitionText).blocks[0].kind, 'HEAD');
    }
    await refused(staff, 'report_templates', { ws: A.id }, 'FORBIDDEN');
    await refused(staff, 'report_template_version', { ws: A.id, template_id: REEL_TEMPLATE_ID, version_id: REEL_VERSION_ID }, 'FORBIDDEN');
    // A version is read under its own template only.
    await refused(A.owner, 'report_template_version', { ws: A.id, template_id: STANDARD_TEMPLATE_ID, version_id: REEL_VERSION_ID }, 'NOT_FOUND');
  });

  test('a new run is bound to the Reel, and the count of bound runs is the workspace\'s own', async () => {
    const A = await workspace('seed-run');
    const B = await workspace('seed-other');
    const survey = await publish(A);
    const cycle = await ok(A.owner, 'create_cycle', { ws: A.id, body: JSON.stringify(cycleBody(survey.versionId)) });
    assert.equal(cycle.reportTemplateVersionId, REEL_VERSION_ID);
    const bound = await ok(A.owner, 'cycle_template', { ws: A.id, cycle_id: cycle.id });
    assert.deepEqual(bound.template, { id: REEL_TEMPLATE_ID, name: 'Reel', isStandard: false, isReadOnly: true, scope: 'GENERAL' });
    assert.deepEqual(
      [bound.bound.templateId, bound.bound.versionId, bound.bound.schemaVersion, bound.bound.contentChecksum, bound.bound.minResponses, bound.isFrozen],
      [REEL_TEMPLATE_ID, REEL_VERSION_ID, 2, REEL_CHECKSUM, null, false],
    );
    assert.equal(sha256(bound.bound.definitionText), REEL_CHECKSUM);
    const count = async (ws: any) =>
      (await ok(ws.owner, 'report_templates', { ws: ws.id })).items.find((item: any) => item.id === REEL_TEMPLATE_ID).boundCycleCount;
    assert.equal(await count(A), 1);
    assert.equal(await count(B), 0, 'another workspace learns nothing of the runs of this one');
  });
});
