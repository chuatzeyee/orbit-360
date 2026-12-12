// Attack: reach another workspace. Every function of P1, every persona, the
// other workspace's identifiers. A stranger learns nothing: the refusal for a
// workspace that exists is the refusal for one that does not.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { refused, ok } from '../helpers/expect.ts';
import { call } from '../helpers/rest.ts';
import { newId } from '../helpers/tokens.ts';
import {
  argsFor, functions, heldLevels, invite, png, snapshot, suite, threeLevels, world, type Rpc, type World, type Workspace,
} from '../helpers/world.ts';

suite();

let w: World;
let scoped: Rpc[];
let theirs: Record<string, any>;
let ours: Record<string, any>;

const unitBody = (ws: Workspace, name: string) =>
  JSON.stringify({ levelId: heldLevels(ws).DIVISION, parentId: null, name, code: name });

before(async () => {
  w = await world();
  scoped = functions().filter((rpc) => rpc.args.some((arg) => arg.name === 'ws'));
  // Both workspaces hold one of everything a call could aim at.
  const build = async (ws: typeof w.A) => {
    await threeLevels(ws);
    const person = await invite(ws, 'STAFF', { displayName: `Target of ${ws.name}` });
    const unit = await ok(ws.owner, 'save_org_unit', { ws: ws.id, body: unitBody(ws, `Unit-${ws.id.slice(0, 6)}`) });
    await ok(ws.owner, 'save_workspace_logo', { ws: ws.id, png_base64: png() });
    return {
      ws: ws.id, person_id: person.id, unit_id: unit.id, confirm_name: ws.name,
      person, unit, ownerPerson: ws.owner.personId,
    };
  };
  ours = await build(w.A);
  theirs = await build(w.B);
});

/** Bodies that would be accepted if the caller were a member, so that only tenancy can refuse. */
const bodyFor = (rpc: Rpc, target: Record<string, any>): Record<string, unknown> => {
  switch (rpc.name) {
    case 'add_people':
      return { body: JSON.stringify({ people: [{ displayName: 'Intruder', email: 'intruder.bulk@orbit.test', role: 'SUPER_ADMIN' }] }) };
    case 'create_person':
      return { body: JSON.stringify({ username: 'intruder', displayName: 'Intruder', email: 'intruder@orbit.test', role: 'SUPER_ADMIN' }) };
    case 'update_person':
      return { body: JSON.stringify({ expectedUpdatedAt: target.person.updatedAt, displayName: 'Hijacked' }) };
    case 'save_org_unit':
      // The level is the target's own, so that only tenancy can refuse.
      return { body: JSON.stringify({ levelId: target.unit.levelId, parentId: null, name: 'Planted', code: 'Planted' }) };
    case 'update_org_unit':
      return { body: JSON.stringify({ name: 'Renamed', code: 'REN', isActive: false }) };
    case 'save_site_settings':
      return {
        body: JSON.stringify({
          companyName: 'Defaced', logo: null, copyrightLine: 'Defaced',
          privacyPolicy: { type: 'doc', content: [] }, termsOfUse: { type: 'doc', content: [] },
        }),
      };
    case 'set_role':
      return { role: 'SUPER_ADMIN' };
    default:
      return {};
  }
};

describe('a workspace the caller is not a member of', () => {
  test('there are 89 functions that take a workspace', () => {
    assert.equal(scoped.length, 89, scoped.map((rpc) => rpc.name).join(', '));
  });

  test('every function refuses every outsider with NOT_FOUND, word for word as for a workspace that does not exist, and nothing changes', async () => {
    const digestA = await snapshot(w.A.id);
    const digestB = await snapshot(w.B.id);
    const cases: [string, any, Record<string, any>][] = [
      ['super administrator of A', w.superA, theirs], ['HR administrator of A', w.hrA, theirs],
      ['manager of A', w.managerA, theirs], ['staff of A', w.staffA, theirs],
      ['invited to A, aiming at B', w.invited, theirs], ['invited to A, aiming at A', w.invited, ours],
      ['no membership, aiming at A', w.stranger, ours], ['no membership, aiming at B', w.stranger, theirs],
      ['second account of A\'s HR administrator', w.hrSecond, ours],
      ['super administrator of B', w.superB, ours],
    ];
    let attempts = 0;
    for (const [label, who, target] of cases) {
      for (const rpc of scoped) {
        const args = argsFor(rpc, { ...target, ...bodyFor(rpc, target) });
        const real = await call(who, rpc.name, args);
        const nowhere = await call(who, rpc.name, { ...args, ws: newId() });
        attempts += 1;
        assert.equal(real.status, 404, `${rpc.name} as ${label}: HTTP ${real.status} ${JSON.stringify(real.body)}`);
        assert.equal(real.body.code, 'NOT_FOUND', `${rpc.name} as ${label}`);
        assert.deepEqual(real.body, nowhere.body, `${rpc.name} as ${label} tells a real workspace from none`);
      }
    }
    assert.equal(attempts, 890);
    assert.equal(await snapshot(w.A.id), digestA, 'workspace A is as it was');
    assert.equal(await snapshot(w.B.id), digestB, 'workspace B is as it was');
  });

  test('nobody at all is turned away by the Data API, whatever the workspace', async () => {
    for (const rpc of scoped) {
      const answer = await call(null, rpc.name, argsFor(rpc, { ...theirs, ...bodyFor(rpc, theirs) }));
      assert.equal(answer.status, 401, rpc.name);
    }
  });
});

describe('a member who names another workspace\'s rows inside their own', () => {
  test('a person or an entry of workspace B is not found from workspace A, by any administrator, and stays as it was', async () => {
    const digestA = await snapshot(w.A.id);
    const digestB = await snapshot(w.B.id);
    const byId = scoped.filter((rpc) => rpc.args.some((arg) => ['person_id', 'unit_id'].includes(arg.name)));
    assert.deepEqual(byId.map((rpc) => rpc.name).sort(), [
      'deactivate_person', 'delete_org_unit', 'person', 'reactivate_person', 'set_role',
      'unlink_person', 'update_org_unit', 'update_person',
    ]);
    for (const who of [w.superA, w.hrA]) {
      for (const rpc of byId) {
        for (const person_id of [theirs.person_id, theirs.ownerPerson]) {
          const args = argsFor(rpc, {
            ...bodyFor(rpc, theirs), ws: w.A.id, person_id, unit_id: theirs.unit_id,
          });
          const real = await call(who, rpc.name, args);
          const unknown = Object.fromEntries(
            Object.entries(args).map(([name, value]) => [name, ['person_id', 'unit_id'].includes(name) ? newId() : value]),
          );
          const nowhere = await call(who, rpc.name, unknown);
          assert.equal(real.body?.code, 'NOT_FOUND', `${rpc.name}: HTTP ${real.status} ${JSON.stringify(real.body)}`);
          assert.deepEqual(real.body, nowhere.body, `${rpc.name} tells a row of B from none`);
        }
      }
    }
    assert.equal(await snapshot(w.A.id), digestA);
    assert.equal(await snapshot(w.B.id), digestB);
  });

  test('a body that points at workspace B\'s people or entries is refused as if they did not exist', async () => {
    const digestB = await snapshot(w.B.id);
    const person = (extra: Record<string, unknown>) =>
      JSON.stringify({ username: `u${newId().slice(0, 8)}`, displayName: 'Bridge', email: `bridge.${newId().slice(0, 8)}@orbit.test`, role: 'STAFF', ...extra });
    const manager = await refused(w.superA, 'create_person', { ws: w.A.id, body: person({ managerId: theirs.ownerPerson }) }, 'VALIDATION_FAILED');
    const noManager = await refused(w.superA, 'create_person', { ws: w.A.id, body: person({ managerId: newId() }) }, 'VALIDATION_FAILED');
    assert.deepEqual(manager, noManager);
    const place = await refused(
      w.superA, 'create_person',
      { ws: w.A.id, body: person({ unitId: theirs.unit_id }) }, 'PERSON_ORG_NOT_VALID',
    );
    const noPlace = await refused(
      w.superA, 'create_person',
      { ws: w.A.id, body: person({ unitId: newId() }) }, 'PERSON_ORG_NOT_VALID',
    );
    assert.deepEqual(place, noPlace);
    const parent = await refused(
      w.superA, 'save_org_unit',
      { ws: w.A.id, body: JSON.stringify({ levelId: heldLevels(w.A).BRANCH, parentId: theirs.unit_id, name: 'Graft', code: 'GR' }) }, 'VALIDATION_FAILED',
    );
    assert.equal(parent.fields[0].path, 'parentId');
    const filtered = await ok(w.superA, 'people', { ws: w.A.id, filter: JSON.stringify({ managerId: theirs.ownerPerson }) });
    assert.deepEqual(filtered.items, []);
    const byUnit = await ok(w.superA, 'people', { ws: w.A.id, filter: JSON.stringify({ unitId: theirs.unit_id }) });
    assert.deepEqual(byUnit.items, []);
    assert.equal(await snapshot(w.B.id), digestB);
  });

  test('a name or a code taken in workspace B is free in workspace A: uniqueness tells nothing across', async () => {
    const taken = theirs.unit;
    const copy = await ok(w.superA, 'save_org_unit', { ws: w.A.id, body: unitBody(w.A, taken.name) });
    assert.notEqual(copy.id, taken.id);
    const twin = await invite(w.A, 'STAFF', { username: theirs.person.username, email: theirs.person.email });
    assert.notEqual(twin.id, theirs.person_id);
  });
});

describe('what a member is shown', () => {
  test('no answer to any persona of A carries an identifier, a name or an address of B', async () => {
    const marks = [
      w.B.id, w.B.name, w.superB.email, w.superB.userId, w.superB.sub, w.superB.personId!,
      theirs.person_id, theirs.unit_id,
    ];
    const reads = functions().filter((rpc) => rpc.kind !== 'write' && rpc.kind !== 'create');
    let looked = 0;
    for (const who of [w.superA, w.hrA, w.managerA, w.staffA, w.invited, w.stranger, w.hrSecond]) {
      for (const rpc of reads) {
        for (const target of [ours, theirs]) {
          const answer = await call(who, rpc.name, argsFor(rpc, { ...target, person_id: ours.person_id }));
          const text = JSON.stringify(answer.body);
          looked += 1;
          for (const mark of marks) {
            assert.ok(!text.includes(mark), `${rpc.name} as ${who.label} shows ${mark}`);
          }
        }
      }
    }
    assert.ok(looked > 100);
  });

  test('the roles inside a workspace: each function refuses the roles below its own with FORBIDDEN', async () => {
    const least: Record<string, string> = {
      me: 'STAFF', site_settings: 'STAFF', workspace_logo: 'STAFF', leave_workspace: 'STAFF',
      people: 'HR_ADMIN', people_overview: 'HR_ADMIN', person: 'HR_ADMIN', create_person: 'HR_ADMIN',
      add_people: 'HR_ADMIN',
      update_person: 'HR_ADMIN', set_role: 'HR_ADMIN', deactivate_person: 'HR_ADMIN',
      reactivate_person: 'HR_ADMIN', unlink_person: 'HR_ADMIN', org_units: 'HR_ADMIN',
      save_org_unit: 'HR_ADMIN', update_org_unit: 'HR_ADMIN', delete_org_unit: 'HR_ADMIN',
      org_structure: 'HR_ADMIN', save_org_levels: 'SUPER_ADMIN', remove_org_level: 'SUPER_ADMIN',
      save_site_settings: 'SUPER_ADMIN', save_workspace_logo: 'SUPER_ADMIN',
      remove_workspace_logo: 'SUPER_ADMIN', delete_workspace: 'SUPER_ADMIN',
      // The domain.
      my_assignments: 'STAFF', my_assignment: 'STAFF', save_answers: 'STAFF',
      submit_assignment: 'STAFF', survey_version: 'STAFF',
      surveys: 'HR_ADMIN', survey: 'HR_ADMIN', create_survey: 'HR_ADMIN',
      save_survey_draft: 'HR_ADMIN', publish_survey: 'HR_ADMIN',
      survey_versions_on_offer: 'HR_ADMIN', report_templates: 'HR_ADMIN',
      report_template: 'HR_ADMIN', report_template_version: 'HR_ADMIN',
      create_report_template: 'HR_ADMIN', publish_report_template: 'HR_ADMIN',
      save_report_template_draft: 'HR_ADMIN', start_report_template_draft: 'HR_ADMIN',
      cycles: 'HR_ADMIN', cycle: 'HR_ADMIN', create_cycle: 'HR_ADMIN', cycle_ratees: 'HR_ADMIN',
      set_cycle_ratees: 'HR_ADMIN', cycle_assignments: 'HR_ADMIN', add_assignments: 'HR_ADMIN',
      remove_assignment: 'HR_ADMIN', cycle_template: 'HR_ADMIN', bind_template: 'HR_ADMIN',
      generation_inputs: 'HR_ADMIN', cycle_readiness: 'HR_ADMIN', activate_cycle: 'HR_ADMIN',
      close_cycle: 'HR_ADMIN', cycle_completion: 'HR_ADMIN', admin_home: 'HR_ADMIN',
      delete_cycle: 'SUPER_ADMIN', export_workspace: 'SUPER_ADMIN',
      // The results. The three a member may call decide for themselves whose
      // report it is: the wall's own attacks are in wall.attack.test.ts.
      report_cells: 'STAFF', reports_mine: 'STAFF', reports_team: 'STAFF',
      cycle_reports: 'HR_ADMIN', recompute_results: 'HR_ADMIN', release_results: 'HR_ADMIN',
      cycle_report_ratees: 'HR_ADMIN', cycle_export_rows: 'HR_ADMIN',
      // Singapore: data protection, the notice of a run, a person's own data.
      data_protection: 'STAFF', cycle_notice: 'STAFF', my_notices: 'STAFF', acknowledge_notice: 'STAFF',
      my_data: 'STAFF', request_data: 'STAFF', my_data_requests: 'STAFF',
      set_cycle_purpose: 'HR_ADMIN', data_requests: 'HR_ADMIN', close_data_request: 'HR_ADMIN',
      save_data_protection: 'SUPER_ADMIN', accept_agreement: 'SUPER_ADMIN',
      // The coach. The four a member may call decide for themselves whose report it is: coach.attack.test.ts.
      coach_status: 'STAFF', coach_reserve: 'STAFF', coach_useful: 'STAFF', my_report_cells: 'STAFF',
      set_cycle_coach: 'SUPER_ADMIN', coach_settings: 'SUPER_ADMIN', save_coach_settings: 'SUPER_ADMIN', coach_meter: 'SUPER_ADMIN',
    };
    assert.deepEqual(Object.keys(least).sort(), scoped.map((rpc) => rpc.name).sort());
    const rank = ['STAFF', 'MANAGER', 'HR_ADMIN', 'SUPER_ADMIN'];
    const digestA = await snapshot(w.A.id);
    const personas: [string, any][] = [['STAFF', w.staffA], ['MANAGER', w.managerA], ['HR_ADMIN', w.hrA]];
    let refusals = 0;
    for (const [role, who] of personas) {
      for (const rpc of scoped) {
        if (rank.indexOf(role) >= rank.indexOf(least[rpc.name])) {
          continue;
        }
        const args = argsFor(rpc, { ...ours, ...bodyFor(rpc, ours), confirm_name: w.A.name });
        const answer = await call(who, rpc.name, args);
        refusals += 1;
        assert.equal(answer.body?.code, 'FORBIDDEN', `${rpc.name} as ${role}: HTTP ${answer.status} ${JSON.stringify(answer.body)}`);
        assert.equal(answer.status, 403);
      }
    }
    assert.equal(refusals, 63 + 63 + 12 + 8); // and the three of the structure: one for HR, two for the super administrator
    assert.equal(await snapshot(w.A.id), digestA, 'workspace A is as it was');
  });

  test('an HR administrator cannot make or unmake a super administrator, nor touch one', async () => {
    const digestA = await snapshot(w.A.id);
    const target = ours.person_id;
    await refused(w.hrA, 'set_role', { ws: w.A.id, person_id: target, role: 'SUPER_ADMIN' }, 'ACCOUNT_NOT_MANAGEABLE');
    await refused(w.hrA, 'set_role', { ws: w.A.id, person_id: w.hrA.personId, role: 'SUPER_ADMIN' }, 'OWN_ACCOUNT');
    await refused(w.hrA, 'set_role', { ws: w.A.id, person_id: w.superA.personId, role: 'STAFF' }, 'ACCOUNT_NOT_MANAGEABLE');
    await refused(w.hrA, 'deactivate_person', { ws: w.A.id, person_id: w.superA.personId }, 'ACCOUNT_NOT_MANAGEABLE');
    await refused(w.hrA, 'unlink_person', { ws: w.A.id, person_id: w.superA.personId }, 'ACCOUNT_NOT_MANAGEABLE');
    await refused(
      w.hrA, 'create_person',
      { ws: w.A.id, body: JSON.stringify({ username: 'climber', displayName: 'Climber', email: w.hrSecond.email, role: 'SUPER_ADMIN' }) },
      'ACCOUNT_NOT_MANAGEABLE',
    );
    assert.equal(await snapshot(w.A.id), digestA);
  });
});
