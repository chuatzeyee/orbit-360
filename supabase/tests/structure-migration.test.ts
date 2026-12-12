// The proof that an organisation from before migration 0090 keeps its
// structure, its entries and every person's place. A database of its own is
// built as the product stood at 0083, filled through the functions of that
// time in the old shape (three fixed levels, three identifiers a person),
// read, migrated, and read again: what is read before and after is the same.
//
// With ORBIT_PROOF_DIR set, the two readings are written there as
// before.json and after.json.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HERE, MIGRATIONS_DIR, localEnv } from '../../tools/db/local.mjs';
import { LOOSE_PLAN, LOOSE_SETTINGS, type Row } from './helpers/db.ts';
import { declaration } from './helpers/singapore.ts';
import { newId } from './helpers/tokens.ts';

const require = createRequire(new URL('../../tools/db/package.json', import.meta.url));
const pg = require('pg');
const env = localEnv();
const SCRATCH = 'orbit_structure_proof';
const FIRST_NEW = '0090';

const connect = async (database: string) => {
  const client = new pg.Client({
    host: '127.0.0.1', port: env.dbPort, user: 'postgres', password: env.dbPassword, database,
  });
  await client.connect();
  return client;
};

let db: any;

const migrations = (): string[] =>
  readdirSync(MIGRATIONS_DIR).filter((name) => /^\d{4}_.*\.sql$/.test(name)).sort();

async function apply(names: string[]): Promise<void> {
  for (const name of names) {
    await db.query('begin');
    try {
      await db.query(readFileSync(join(MIGRATIONS_DIR, name), 'utf8'));
      await db.query('commit');
    } catch (error: any) {
      await db.query('rollback');
      throw new Error(`${name}: ${error.message}`);
    }
  }
}

interface Account { userId: string; sessionId: string; personId?: string }

async function account(email: string): Promise<Account> {
  const userId = newId();
  const sessionId = newId();
  const sub = String(BigInt(`0x${newId().replace(/-/g, '').slice(0, 16)}`)).padStart(21, '1');
  const identity = JSON.stringify({
    iss: 'https://accounts.google.com', sub, email, name: 'Owner Example', picture: '', email_verified: true,
  });
  await db.query(
    `insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values ($1, $2, now(), $3)`,
    [userId, email, identity],
  );
  await db.query(
    `insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`,
    [sub, userId, identity],
  );
  await db.query(`insert into auth.sessions (id, user_id, created_at) values ($1, $2, now())`, [sessionId, userId]);
  return { userId, sessionId };
}

/** Calls a function of api as the account, as the Data API would, and answers what it returned. */
async function callAs(who: Account, name: string, args: Row): Promise<any> {
  const names = Object.keys(args);
  await db.query('begin');
  try {
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify({ sub: who.userId, role: 'authenticated', session_id: who.sessionId }),
    ]);
    await db.query('set local role authenticated');
    const { rows } = await db.query(
      `select api.${name}(${names.map((arg, at) => `${arg} => $${at + 1}`).join(', ')}) as answer`,
      names.map((arg) => args[arg]),
    );
    await db.query('commit');
    const answer = rows[0].answer;
    assert.ok(!(answer && typeof answer === 'object' && 'code' in answer && 'message' in answer), `${name}: ${JSON.stringify(answer)}`);
    return answer;
  } catch (error) {
    await db.query('rollback');
    throw error;
  }
}

interface Scene {
  owner: Account;
  ws: string;
  units: Record<string, Row>;
  people: Record<string, Row>;
}

/** An organisation in the old shape: entries at all three levels, one retired, and people at each and at none. */
async function oldOrganisation(label: string, withUnits: boolean): Promise<Scene> {
  const owner = await account(`${label}.owner@orbit.test`);
  const made = await callAs(owner, 'create_workspace', {
    name: `${label} organisation`, slug: `${label}-${newId().slice(0, 8)}`, declaration: declaration(),
  });
  const ws = made.id as string;
  owner.personId = (await callAs(owner, 'me', { ws })).id;
  const units: Record<string, Row> = {};
  const people: Record<string, Row> = {};
  if (!withUnits) {
    return { owner, ws, units, people };
  }
  const unit = async (key: string, level: string, name: string, code: string, parent: string | null) => {
    units[key] = await callAs(owner, 'save_org_unit', {
      ws, body: JSON.stringify({ level, parentId: parent ? units[parent].id : null, name, code }),
    });
  };
  await unit('delivery', 'DIVISION', 'Delivery', 'DEL', null);
  await unit('corporate', 'DIVISION', 'Corporate', 'CORP', null);
  await unit('empty', 'DIVISION', 'Archive', 'ARC', null);
  await unit('platform', 'BRANCH', 'Platform', 'PLT', 'delivery');
  await unit('apps', 'BRANCH', 'Apps', 'APP', 'delivery');
  await unit('finance', 'BRANCH', 'Finance', 'FIN', 'corporate');
  await unit('reliability', 'UNIT', 'Reliability', 'REL', 'platform');
  await unit('design', 'UNIT', 'Design', 'DSN', 'apps');
  const person = async (key: string, place: [string?, string?, string?], extra: Row = {}) => {
    const [division, branch, held] = place;
    const added = await callAs(owner, 'create_person', {
      ws,
      body: JSON.stringify({
        username: `${key}.${label}`, displayName: `${key[0].toUpperCase()}${key.slice(1)} Example`,
        email: `${key}.${label}@orbit.test`, role: 'STAFF',
        divisionId: division ? units[division].id : null,
        branchId: branch ? units[branch].id : null,
        unitId: held ? units[held].id : null,
        ...extra,
      }),
    });
    people[key] = added.person;
  };
  await person('ada', ['delivery']);
  await person('ben', ['delivery', 'platform']);
  await person('cy', ['delivery', 'platform', 'reliability']);
  await person('dee', ['delivery', 'apps', 'design'], { managerId: undefined });
  await person('eli', ['corporate', 'finance']);
  await person('fay', []);
  await person('gus', ['empty']);
  // One entry retired while somebody holds it.
  await callAs(owner, 'update_org_unit', {
    ws, unit_id: units.empty.id, body: JSON.stringify({ name: 'Archive', code: 'ARC', isActive: false }),
  });
  await callAs(owner, 'update_person', {
    ws, person_id: people.ben.id,
    body: JSON.stringify({ expectedUpdatedAt: people.ben.updatedAt, managerId: people.ada.id }),
  });
  return { owner, ws, units, people };
}

/** Everything a page or a file would read about the organisation's structure, in whichever shape the database has. */
async function reading(scene: Scene, shape: 'old' | 'new'): Promise<Row> {
  const { owner, ws } = scene;
  const list = (filter: Row) => callAs(owner, 'people', { ws, filter: JSON.stringify({ pageSize: 100, status: 'ALL', ...filter }) });
  const sortKey = shape === 'old' ? 'division' : 'unit';
  const filterKey = shape === 'old' ? 'divisionId' : 'unitId';
  const everyone = await list({});
  const tables = await db.query(
    `select p.id, p.updated_at::text as updated_at from app.people p where p.workspace_id = $1 order by p.id`, [ws],
  );
  const usage = await db.query(
    `select u.used_bytes, app.counted_bytes(u.workspace_id) as counted from app.workspace_usage u where u.workspace_id = $1`, [ws],
  );
  // One call after another: they share one connection.
  const peopleOf: Row = {};
  for (const [key, unit] of Object.entries(scene.units)) {
    peopleOf[key] = (await list({ [filterKey]: unit.id })).items.map((item: Row) => item.displayName);
  }
  const persons: Row = {};
  for (const item of everyone.items) {
    persons[item.id] = await callAs(owner, 'person', { ws, person_id: item.id });
  }
  return {
    orgUnits: (await callAs(owner, 'org_units', { ws })).items,
    overview: await callAs(owner, 'people_overview', { ws }),
    people: everyone.items,
    peopleSortedByPlace: (await list({ sort: sortKey })).items.map((item: Row) => item.id),
    peopleOf,
    persons,
    settings: await callAs(owner, 'site_settings', { ws }),
    myData: (await callAs(owner, 'my_data', { ws })).person,
    stamps: tables.rows,
    usage: usage.rows[0],
    export: await callAs(owner, 'export_workspace', { ws }),
  };
}

const ref = ({ id, name, code, isActive }: Row) => ({ id, name, code, isActive });

describe('an organisation from before the organisation could name its levels', () => {
  let full: Scene;
  let bare: Scene;
  let beforeFull: Row;
  let beforeBare: Row;
  let afterFull: Row;
  let afterBare: Row;

  before(async () => {
    const admin = await connect('postgres');
    await admin.query(`drop database if exists ${SCRATCH} with (force)`);
    await admin.query(`create database ${SCRATCH}`);
    await admin.end();
    db = await connect(SCRATCH);
    await db.query(readFileSync(join(HERE, 'auth-stub.sql'), 'utf8'));
    const all = migrations();
    await apply(all.filter((name) => name < FIRST_NEW));
    await db.query(`update app.plans set ${LOOSE_PLAN} where code = 'free'`);
    await db.query(`update app.platform_settings set ${LOOSE_SETTINGS}`);
    full = await oldOrganisation('full', true);
    bare = await oldOrganisation('bare', false);
    beforeFull = await reading(full, 'old');
    beforeBare = await reading(bare, 'old');
    await apply(all.filter((name) => name >= FIRST_NEW));
    afterFull = await reading(full, 'new');
    afterBare = await reading(bare, 'new');
    if (process.env.ORBIT_PROOF_DIR) {
      mkdirSync(process.env.ORBIT_PROOF_DIR, { recursive: true });
      const plain = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
      writeFileSync(join(process.env.ORBIT_PROOF_DIR, 'before.json'), plain({ full: beforeFull, bare: beforeBare }));
      writeFileSync(join(process.env.ORBIT_PROOF_DIR, 'after.json'), plain({ full: afterFull, bare: afterBare }));
    }
  });

  after(async () => {
    await db?.end();
    const admin = await connect('postgres');
    await admin.query(`drop database if exists ${SCRATCH} with (force)`);
    await admin.end();
  });

  test('was built in the old shape: three fixed levels and three identifiers a person', () => {
    assert.deepEqual(beforeFull.orgUnits.map((item: Row) => item.level).sort(), [
      'BRANCH', 'BRANCH', 'BRANCH', 'DIVISION', 'DIVISION', 'DIVISION', 'UNIT', 'UNIT',
    ]);
    assert.equal(beforeFull.settings.structure, undefined);
    assert.equal(beforeFull.export.formatVersion, 1);
    const cy = beforeFull.export.people.find((row: Row) => row.id === full.people.cy.id);
    assert.deepEqual(
      [cy.divisionId, cy.branchId, cy.unitId],
      [full.units.delivery.id, full.units.platform.id, full.units.reliability.id],
    );
  });

  test('its definition afterwards is Division, Branch, Unit, with the Division beside a name, already decided', () => {
    for (const reading_ of [afterFull, afterBare]) {
      const { structure } = reading_.settings;
      assert.deepEqual(
        structure.levels.map((level: Row) => [level.singular, level.plural]),
        [['Division', 'Divisions'], ['Branch', 'Branches'], ['Unit', 'Units']],
      );
      assert.equal(structure.nameLevelId, structure.levels[0].id);
      assert.equal(structure.editCounter, 1);
    }
    // Two organisations, two sets of levels: nothing is shared.
    const ids = [...afterFull.settings.structure.levels, ...afterBare.settings.structure.levels].map((level: Row) => level.id);
    assert.equal(new Set(ids).size, 6);
  });

  test('the organisation list reads the same: every entry, in the same order, in the same level, with the same counts', () => {
    const word: Row = { DIVISION: 'Division', BRANCH: 'Branch', UNIT: 'Unit' };
    const levelOf = Object.fromEntries(afterFull.settings.structure.levels.map((level: Row) => [level.id, level.singular]));
    assert.equal(afterFull.orgUnits.length, 8);
    assert.deepEqual(
      afterFull.orgUnits.map(({ levelId, ...rest }: Row) => ({ ...rest, level: levelOf[levelId] })),
      beforeFull.orgUnits.map(({ level, ...rest }: Row) => ({ ...rest, level: word[level] })),
    );
    assert.deepEqual(afterBare.orgUnits, []);
  });

  test('the people list reads the same, with the Division beside each name as before', () => {
    assert.equal(afterFull.people.length, 8);
    assert.deepEqual(
      afterFull.people.map(({ unit, manager, ...rest }: Row) => ({
        ...rest, division: unit && ref(unit), manager: manager && { ...manager, unit: undefined, division: manager.unit && ref(manager.unit) },
      })),
      beforeFull.people.map(({ division, manager, ...rest }: Row) => ({
        ...rest, division, manager: manager && { ...manager, unit: undefined },
      })),
    );
    // Sorted by it and filtered by it: the same people in the same order.
    assert.deepEqual(afterFull.peopleSortedByPlace, beforeFull.peopleSortedByPlace);
    for (const division of ['delivery', 'corporate', 'empty']) {
      assert.deepEqual(afterFull.peopleOf[division], beforeFull.peopleOf[division], division);
    }
    assert.deepEqual(afterFull.peopleOf.delivery.sort(), ['Ada Example', 'Ben Example', 'Cy Example', 'Dee Example']);
    assert.deepEqual(
      afterFull.overview.units.filter((unit: Row) => unit.parentId === null).map(ref),
      beforeFull.overview.divisions,
    );
    assert.deepEqual(afterBare.people.map(({ unit, ...rest }: Row) => ({ ...rest, division: unit })), beforeBare.people);
  });

  test('every person holds the same place: the Division, the Branch and the Unit they held, read from one entry', () => {
    for (const [id, was] of Object.entries<Row>(beforeFull.persons)) {
      const is = afterFull.persons[id];
      const held = [was.division, was.branch, was.unit].filter(Boolean);
      assert.deepEqual(is.place.map(ref), held, was.displayName);
      assert.deepEqual(is.unit && ref(is.unit), was.division, was.displayName);
      const { division: _d, branch: _b, unit: _u, manager: _m, directReports: _r, ...same } = was;
      const { place: _p, unit: _nu, manager: _nm, directReports: _nr, ...now_ } = is;
      assert.deepEqual(now_, same, `${was.displayName}: every other fact, updatedAt included`);
    }
    // Each kind of place that existed: none, a Division, a Branch, a Unit, a retired Division.
    const depth = (key: string) => afterFull.persons[full.people[key].id].place.length;
    assert.deepEqual(['fay', 'ada', 'ben', 'cy', 'gus'].map(depth), [0, 1, 2, 3, 1]);
    assert.equal(afterFull.persons[full.people.gus.id].place[0].isActive, false);
  });

  test('no row of a person was touched but for its new column, and the bytes still add up', () => {
    assert.deepEqual(afterFull.stamps, beforeFull.stamps);
    for (const [was, is] of [[beforeFull, afterFull], [beforeBare, afterBare]]) {
      assert.equal(was.usage.used_bytes, was.usage.counted);
      assert.equal(is.usage.used_bytes, is.usage.counted, 'used_bytes equals the recount after the migration');
    }
  });

  test('the export holds the same people in the same entries, in format version 2', () => {
    assert.equal(afterFull.export.formatVersion, 2);
    assert.deepEqual(afterFull.export.orgLevels.map((level: Row) => level.singular), ['Division', 'Branch', 'Unit']);
    const levelOf = Object.fromEntries(afterFull.export.orgLevels.map((level: Row) => [level.id, level.singular.toUpperCase()]));
    const byId = (rows: Row[]) => [...rows].sort((a, b) => a.id.localeCompare(b.id));
    assert.deepEqual(
      byId(afterFull.export.orgUnits).map(({ levelId, ...rest }: Row) => ({ ...rest, level: levelOf[levelId] })),
      byId(beforeFull.export.orgUnits),
    );
    assert.deepEqual(
      afterFull.export.people.map(({ unitId, ...rest }: Row) => ({ ...rest, held: unitId })),
      beforeFull.export.people.map(({ divisionId, branchId, unitId, ...rest }: Row) => ({
        ...rest, held: unitId ?? branchId ?? divisionId,
      })),
    );
    // The copy a member takes of their own entry names their place in the same words.
    assert.deepEqual(afterBare.myData.place, []);
    assert.deepEqual([beforeBare.myData.division, beforeBare.myData.branch, beforeBare.myData.unit], [null, null, null]);
  });

  test('the old columns are gone, and the organisation can go on from where it was', async () => {
    const columns = await db.query(
      `select table_name, column_name from information_schema.columns
       where table_schema = 'app' and table_name in ('people', 'org_units')
         and column_name in ('division_id', 'branch_id', 'unit_id', 'level')`,
    );
    assert.deepEqual(columns.rows, []);
    // A fourth level under Unit, an entry in it, and somebody placed there.
    const { structure } = afterFull.settings;
    const saved = await callAs(full.owner, 'save_org_levels', {
      ws: full.ws, edit_counter: structure.editCounter,
      body: JSON.stringify({ levels: [...structure.levels, { id: null, singular: 'Cell', plural: 'Cells' }] }),
    });
    const cell = await callAs(full.owner, 'save_org_unit', {
      ws: full.ws,
      body: JSON.stringify({ levelId: saved.levels[3].id, parentId: full.units.reliability.id, name: 'On call', code: 'ONC' }),
    });
    const cy = afterFull.persons[full.people.cy.id];
    const moved = await callAs(full.owner, 'update_person', {
      ws: full.ws, person_id: cy.id, body: JSON.stringify({ expectedUpdatedAt: cy.updatedAt, unitId: cell.id }),
    });
    assert.deepEqual(moved.place.map((entry: Row) => entry.name), ['Delivery', 'Platform', 'Reliability', 'On call']);
    assert.equal(moved.unit.name, 'Delivery');
  });
});
