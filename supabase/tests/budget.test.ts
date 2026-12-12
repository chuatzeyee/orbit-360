// The byte budget of a workspace and the size of the whole database.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, pristine, sql, withPlan, withSettings } from './helpers/db.ts';
import { assertCounted, ok, refused } from './helpers/expect.ts';
import { call } from './helpers/rest.ts';
import { direct, heldLevels, invite, personBody, png, structured as workspace, suite, type Workspace } from './helpers/world.ts';

suite();

const usage = (ws: string) =>
  one('select used_bytes, reserved_bytes from app.workspace_usage where workspace_id = $1', [ws]);
// Every workspace here already has the three levels of before, so that what
// is measured is the entry alone.
const unitBody = (ws: Workspace, name: string) =>
  JSON.stringify({ levelId: heldLevels(ws).DIVISION, parentId: null, name, code: name });
const addUnit = (ws: Workspace, name: string) => ({ ws: ws.id, body: unitBody(ws, name) });
const MB = 1048576;

describe('the budget of a workspace', () => {
  test('a write that adds a row is refused once it would pass the budget, and says by how much', async () => {
    const A = await workspace('full');
    const { used_bytes: used } = await usage(A.id);
    await withPlan({ budget_bytes: used + 700 }, async () => {
      const details = await refused(A.owner, 'save_org_unit', addUnit(A, 'One'), 'QUOTA_EXCEEDED');
      // 550 for the row fits; the audit row after it does not, and the whole call is undone.
      assert.equal(details.limit, 'workspaceBytes');
      assert.deepEqual(
        [details.used, details.reserved, details.budget],
        [used + 550, 0, used + 700],
      );
      assert.ok(details.needed > 350 && details.needed < 450);
      assert.equal((await usage(A.id)).used_bytes, used);
      assert.deepEqual((await ok(A.owner, 'org_units', { ws: A.id })).items, []);
      const person = await refused(
        A.owner, 'create_person', { ws: A.id, body: JSON.stringify(personBody('STAFF')) }, 'QUOTA_EXCEEDED',
      );
      assert.equal(person.needed, 1000);
    });
    await withPlan({ budget_bytes: used + 5000 }, async () => {
      await ok(A.owner, 'save_org_unit', addUnit(A, 'One'));
    });
    await assertCounted(A.id);
  });

  test('bytes set aside for a run in progress count as used', async () => {
    const A = await workspace('reserved');
    const { used_bytes: used } = await usage(A.id);
    await sql('update app.workspace_usage set reserved_bytes = 4000 where workspace_id = $1', [A.id]);
    await withPlan({ budget_bytes: used + 4500 }, async () => {
      const details = await refused(A.owner, 'save_org_unit', addUnit(A, 'One'), 'QUOTA_EXCEEDED');
      assert.equal(details.reserved, 4000);
    });
  });

  test('a full workspace can still be tidied: a change that adds only an audit row has a margin, a removal no limit', async () => {
    const A = await workspace('tidy');
    const person = await invite(A);
    const unit = await ok(A.owner, 'save_org_unit', addUnit(A, 'Spare'));
    await ok(A.owner, 'save_workspace_logo', { ws: A.id, png_base64: png(64, 64, 4000) });
    const { used_bytes: used } = await usage(A.id);

    await withPlan({ budget_bytes: used, margin_percent: 10 }, async () => {
      await refused(A.owner, 'save_org_unit', addUnit(A, 'More'), 'QUOTA_EXCEEDED');
      await refused(A.owner, 'save_workspace_logo', { ws: A.id, png_base64: png(64, 64, 4001) }, 'QUOTA_EXCEEDED');
      // Within the margin: deactivating adds an audit row and nothing else.
      await ok(A.owner, 'deactivate_person', { ws: A.id, person_id: person.id });
      // A smaller logo shrinks the workspace and is accepted.
      await ok(A.owner, 'save_workspace_logo', { ws: A.id, png_base64: png(64, 64, 3000) });
    });
    await withPlan({ budget_bytes: 1000, margin_percent: 0 }, async () => {
      // Far above the budget with no margin: light changes stop too,
      const details = await refused(A.owner, 'reactivate_person', { ws: A.id, person_id: person.id }, 'QUOTA_EXCEEDED');
      assert.equal(details.limit, 'workspaceBytes');
      // but what makes room never does.
      await ok(A.owner, 'delete_org_unit', { ws: A.id, unit_id: unit.id });
      await ok(A.owner, 'remove_workspace_logo', { ws: A.id });
      await ok(A.owner, 'delete_workspace', { ws: A.id, confirm_name: A.name });
    });
  });

  test('two writes at once cannot pass it together', async () => {
    const A = await workspace('race');
    const { used_bytes: used } = await usage(A.id);
    // Room for one entry and its audit row, not for two.
    await withPlan({ budget_bytes: used + 1000 }, async () => {
      const answers = await Promise.all(
        ['One', 'Two', 'Three', 'Four'].map((name) => call(A.owner, 'save_org_unit', addUnit(A, name))),
      );
      assert.deepEqual(answers.map((answer) => answer.status).sort(), [200, 409, 409, 409]);
      assert.equal((await ok(A.owner, 'org_units', { ws: A.id })).items.length, 1);
    });
    await assertCounted(A.id);
  });

  test('the budget of one workspace is not another\'s', async () => {
    const A = await workspace('mine');
    const B = await workspace('theirs');
    await sql('update app.workspace_usage set used_bytes = 7999900 where workspace_id = $1', [A.id]);
    await refused(A.owner, 'save_org_unit', addUnit(A, 'One'), 'QUOTA_EXCEEDED');
    await ok(B.owner, 'save_org_unit', addUnit(B, 'One'));
    await sql('select app.recount($1)', [A.id]);
  });
});

describe('the size of the whole database', () => {
  test('above the hard limit nothing is added anywhere, and room can still be made', async () => {
    const A = await workspace('hard');
    const unit = await ok(A.owner, 'save_org_unit', addUnit(A, 'Before'));
    const person = await invite(A);
    const { settings } = await pristine();
    assert.equal(settings.db_hard_limit_mb, 430);
    await withSettings({ db_bytes: 430 * MB + 1 }, async () => {
      await refused(A.owner, 'save_org_unit', addUnit(A, 'After'), 'PLATFORM_FULL');
      await refused(A.owner, 'create_person', { ws: A.id, body: JSON.stringify(personBody('STAFF')) }, 'PLATFORM_FULL');
      await refused(A.owner, 'deactivate_person', { ws: A.id, person_id: person.id }, 'PLATFORM_FULL');
      await ok(A.owner, 'delete_org_unit', { ws: A.id, unit_id: unit.id });
      await ok(A.owner, 'org_units', { ws: A.id });
    });
    await withSettings({ db_bytes: 430 * MB }, async () => {
      await ok(A.owner, 'save_org_unit', addUnit(A, 'After'));
    });
    await assertCounted(A.id);
  });

  test('is measured by a write that finds the figure older than a minute, and not more often', async () => {
    const A = await workspace('measure');
    await withSettings({ db_bytes: 1, db_bytes_at: new Date(Date.now() - 30000).toISOString() }, async () => {
      await ok(A.owner, 'save_org_unit', addUnit(A, 'Young'));
      assert.equal((await one('select db_bytes from app.platform_settings')).db_bytes, 1);
      await ok(A.owner, 'org_units', { ws: A.id });
      await sql(`update app.platform_settings set db_bytes_at = now() - interval '61 seconds'`);
      await ok(A.owner, 'org_units', { ws: A.id });
      assert.equal((await one('select db_bytes from app.platform_settings')).db_bytes, 1, 'a read measures nothing');
      await ok(A.owner, 'save_org_unit', addUnit(A, 'Old'));
      const row = await one(
        `select db_bytes, pg_database_size(current_database()) as real,
                db_bytes_at > now() - interval '5 seconds' as fresh
         from app.platform_settings`,
      );
      assert.ok(row.fresh);
      assert.ok(row.db_bytes > 5 * MB && Math.abs(row.db_bytes - row.real) < MB, `${row.db_bytes} against ${row.real}`);
    });
  });

  test('a measured size above the hard limit stops the very write that measured it', async () => {
    const A = await workspace('measured-full');
    await withSettings({ db_hard_limit_mb: 1, db_soft_limit_mb: 1, db_bytes: 0, db_bytes_at: null }, async () => {
      await refused(A.owner, 'save_org_unit', addUnit(A, 'One'), 'PLATFORM_FULL');
    });
  });
});

describe('the disk factor', () => {
  test('workspaces filled to the plan\'s ceilings of people and entries take less disk than their counted bytes times 1.3', async () => {
    const { plan, settings } = await pristine();
    assert.equal(Number(settings.disk_factor), 1.3);
    const tables = ['people', 'org_units', 'org_levels', 'org_structures', 'audit_logs', 'workspace_settings', 'workspace_logos', 'workspaces', 'workspace_usage'];
    const disk = async () => {
      await sql('checkpoint');
      return (await one(
        `select sum(pg_total_relation_size(('app.' || t)::regclass)) as bytes,
                sum(1 + (select count(*) from pg_index i where i.indrelid = ('app.' || t)::regclass)) as relations
         from unnest($1::text[]) t`,
        [tables],
      ));
    };
    // Dead rows of earlier tests would be reused and hide the growth.
    for (const table of tables) {
      await sql(`vacuum full app.${table}`);
    }
    const before_ = await disk();
    const filled: Workspace[] = [];
    for (let n = 0; n < 6; n += 1) {
      const A = await workspace(`filled${n}`);
      filled.push(A);
      const divisions: string[] = [];
      for (let unit = 0; unit < plan.max_org_units; unit += 1) {
        const made = await direct(A.owner, 'save_org_unit', [A.id, JSON.stringify({
          levelId: heldLevels(A).DIVISION, parentId: null, name: `Division ${unit} ${'n'.repeat(80)}`, code: `D${unit}`,
        })]);
        divisions.push(made.id);
      }
      for (let person = 1; person < plan.max_people; person += 1) {
        const made = await direct(A.owner, 'create_person', [A.id, JSON.stringify(personBody('STAFF', {
          displayName: `Person ${person} ${'n'.repeat(85)}`, unitId: divisions[person % divisions.length],
          managerId: A.owner.personId,
        }))]);
        assert.ok(made.person?.id, JSON.stringify(made).slice(0, 200));
      }
      await direct(A.owner, 'save_workspace_logo', [A.id, png(512, 512, 30000)]);
    }
    const after_ = await disk();
    let counted = 0;
    for (const A of filled) {
      await assertCounted(A.id);
      counted += (await usage(A.id)).used_bytes;
    }
    const grown = after_.bytes - before_.bytes;
    const allowed = counted * Number(settings.disk_factor);
    assert.ok(counted > 6 * 100000, `counted ${counted}`);
    assert.ok(
      grown <= allowed,
      `the tables grew by ${grown} bytes for ${counted} counted (factor ${(grown / counted).toFixed(2)})`,
    );
    console.log(`      disk factor measured: ${(grown / counted).toFixed(2)} (${grown} bytes of disk for ${counted} counted)`);
  });
});
