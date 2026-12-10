// Binding a design to a run: the scope of a template, the draft-only rule, and
// the one thing a design changes of a report, which is to raise the minimum.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { failure, one } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused } from './helpers/expect.ts';
import { classic, design, publishedTemplate, REEL_VERSION_ID, STANDARD_VERSION_ID } from './helpers/designs.ts';
import { activate, publish, review, scene, type Scene } from './helpers/domain.ts';
import { suite } from './helpers/world.ts';

suite();

const bind = (s: Scene, versionId: string) =>
  ['bind_template', { ws: s.ws.id, cycle_id: s.cycleId, version_id: versionId }] as const;

/** Everyone answers, the run closes, and an administrator reads the one report. */
async function closedReport(s: Scene): Promise<any> {
  await activate(s);
  await review(s, s.ratee, s.assignment.self, 'Mine.');
  await review(s, s.boss, s.assignment.boss, 'From the manager.');
  for (const [n, peer] of s.peers.entries()) {
    await review(s, peer, s.assignment[`peer${n}`], `Peer comment ${n}.`);
  }
  await ok(s.owner, 'close_cycle', { ws: s.ws.id, cycle_id: s.cycleId });
  return ok(s.owner, 'report_cells', { ws: s.ws.id, cycle_id: s.cycleId, ratee_id: s.ratee.personId });
}

describe('the scope of a template at binding', () => {
  test('a template for one questionnaire binds to a run of it and to no other; a general one binds to any', async () => {
    const s = await scene({ label: 'bind-scope', until: 'DRAFT' });
    const other = await publish(s.ws);
    const forThis = await publishedTemplate(s.ws, 'For this one', await classic(), { surveyId: s.survey.surveyId, checkedSurveyVersionId: s.survey.versionId });
    const forOther = await publishedTemplate(s.ws, 'For the other', await design(), { surveyId: other.surveyId, checkedSurveyVersionId: other.versionId });
    const general = await publishedTemplate(s.ws, 'For any');

    const bound = await ok(s.owner, ...bind(s, forThis.versionId));
    assert.deepEqual(
      [bound.template.id, bound.template.scope, bound.version.id, bound.bound.versionId, bound.bound.schemaVersion, bound.bound.contentChecksum],
      [forThis.id, 'SURVEY', forThis.versionId, forThis.versionId, 1, forThis.checksum],
    );
    const audit = await lastAudit(s.ws.id);
    assert.deepEqual([audit.action, audit.facts.versionId], ['CYCLE_REPORT_TEMPLATE_CHANGED', forThis.versionId]);
    const details = await refused(s.owner, ...bind(s, forOther.versionId), 'REPORT_TEMPLATE_DOES_NOT_FIT');
    assert.deepEqual(details, { surveyId: other.surveyId });
    assert.equal((await ok(s.owner, 'cycle_template', { ws: s.ws.id, cycle_id: s.cycleId })).version.id, forThis.versionId, 'the refusal changed nothing');
    for (const versionId of [general.versionId, STANDARD_VERSION_ID, REEL_VERSION_ID]) {
      assert.equal((await ok(s.owner, ...bind(s, versionId))).version.id, versionId);
    }
    const counts = Object.fromEntries((await ok(s.owner, 'report_templates', { ws: s.ws.id })).items.map((item: any) => [item.name, item.boundCycleCount]));
    assert.deepEqual(counts, { 'Standard report': 0, Reel: 1, 'For this one': 0, 'For the other': 0, 'For any': 0 });
    await assertCounted(s.ws.id);
  });

  test('only a published version can be bound, and only while the run is a draft', async () => {
    const s = await scene({ label: 'bind-draft', until: 'DRAFT' });
    const general = await publishedTemplate(s.ws, 'For any');
    const unpublished = await ok(s.owner, 'create_report_template', { ws: s.ws.id, body: '{"name":"Draft only"}', definition: await design() });
    // A template that was never published has no version: its own identifier names none.
    await refused(s.owner, ...bind(s, unpublished.id), 'NOT_FOUND');
    await activate(s);
    const details = await refused(s.owner, ...bind(s, general.versionId), 'CYCLE_REPORT_TEMPLATE_FROZEN');
    assert.deepEqual(details, { status: 'ACTIVE' });
    assert.equal((await ok(s.owner, 'cycle_template', { ws: s.ws.id, cycle_id: s.cycleId })).isFrozen, true);
    assert.equal(
      (await failure('update app.cycles set report_template_version_id = $2 where id = $1', [s.cycleId, general.versionId]))?.code, 'ORBCF',
      'the table holds it too',
    );
  });
});

describe('the minimum of a design', () => {
  test('a design that asks for five raises a run that asks for three: four peers are withheld', async () => {
    const s = await scene({ label: 'bind-raise', until: 'DRAFT', peers: 4 });
    const five = await publishedTemplate(s.ws, 'Five', await design((d) => { d.data.minimums.figures = 5; }));
    await ok(s.owner, ...bind(s, five.versionId));
    const report = await closedReport(s);
    assert.equal(report.template.minResponses, 5);
    assert.deepEqual(report.settings.find((g: any) => g.raterGroupType === 'PEER'), { raterGroupType: 'PEER', minimum: 5 });
    const peers = report.results.groups.find((g: any) => g.raterGroupType === 'PEER');
    assert.equal(peers.outcome, 'WITHHELD');
    assert.equal(peers.responseCount ?? null, null, 'a withheld group has no count');
    assert.equal(report.results.cells.filter((cell: any) => cell.raterGroupType === 'PEER').length, 0);
    assert.ok(!JSON.stringify(report.results).includes('Peer comment'));
    const stored = await one(`select min_applied, outcome, response_count from app.result_groups where cycle_id = $1 and rater_group_type = 'PEER'`, [s.cycleId]);
    assert.deepEqual(stored, { min_applied: 5, outcome: 'WITHHELD', response_count: null });
  });

  test('a design that asks for three does not lower a run that asks for five', async () => {
    const s = await scene({ label: 'bind-lower', until: 'DRAFT', peers: 4, cycle: { minimum: 5 } });
    const three = await publishedTemplate(s.ws, 'Three', await design((d) => { d.data.minimums.figures = 3; }));
    await ok(s.owner, ...bind(s, three.versionId));
    const report = await closedReport(s);
    assert.equal(report.template.minResponses, 3);
    assert.deepEqual(report.settings.find((g: any) => g.raterGroupType === 'PEER'), { raterGroupType: 'PEER', minimum: 5 });
    assert.equal(report.results.groups.find((g: any) => g.raterGroupType === 'PEER').outcome, 'WITHHELD');
    assert.ok(!JSON.stringify(report.results).includes('Peer comment'));
  });

  test('with no minimum of its own a design leaves the run\'s: four peers at three are shown', async () => {
    const s = await scene({ label: 'bind-none', until: 'DRAFT', peers: 4 });
    const report = await closedReport(s);
    assert.equal(report.template.name, 'Reel');
    const peers = report.results.groups.find((g: any) => g.raterGroupType === 'PEER');
    assert.deepEqual([peers.outcome, peers.responseCount], ['SHOWN', 4]);
    assert.ok(JSON.stringify(report.results).includes('Peer comment 3.'));
  });
});
