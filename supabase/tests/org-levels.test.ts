// The structure an organisation defines for itself: from no levels to six,
// each named in its own words. Renaming, adding, moving and removing, and
// what becomes of the entries and the people when a level changes.
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { one, pool, sql, withPlan } from './helpers/db.ts';
import { assertCounted, lastAudit, ok, refused, trail } from './helpers/expect.ts';
import { call } from './helpers/rest.ts';
import { newId } from './helpers/tokens.ts';
import {
  functions, invite, member, snapshot, suite, world, workspace, type World, type Workspace,
} from './helpers/world.ts';

suite();

let w: World;
before(async () => {
  w = await world();
});

type Level = { id: string | null; singular: string; plural: string };
const named = (...names: string[]): Level[] =>
  names.map((singular) => ({ id: null, singular, plural: `${singular}s` }));

const structure = (ws: Workspace, who = ws.owner) => ok(who, 'org_structure', { ws: ws.id });
const words = async (ws: Workspace, who = ws.owner) => (await ok(who, 'site_settings', { ws: ws.id })).structure;
const saveArgs = (ws: Workspace, levels: Level[], counter: number, extra: Record<string, unknown> = {}) => ({
  ws: ws.id, edit_counter: counter, body: JSON.stringify({ levels, ...extra }),
});
const save = (ws: Workspace, levels: Level[], counter: number, extra: Record<string, unknown> = {}) =>
  ok(ws.owner, 'save_org_levels', saveArgs(ws, levels, counter, extra));
const unit = (ws: Workspace, levelId: string, name: string, parentId: string | null = null, code = name) =>
  ok(ws.owner, 'save_org_unit', {
    ws: ws.id, body: JSON.stringify({ levelId, parentId, name, code: code.replace(/[^A-Za-z0-9&-]/g, '').slice(0, 20) }),
  });
const units = async (ws: Workspace) => (await ok(ws.owner, 'org_units', { ws: ws.id })).items;
const person = (ws: Workspace, id: string) => ok(ws.owner, 'person', { ws: ws.id, person_id: id });
const kept = (levels: any[]): Level[] => levels.map(({ id, singular, plural }) => ({ id, singular, plural }));

/** An organisation of `names`, with one chain of entries from the top to the bottom and a person at each. */
async function chain(label: string, ...names: string[]) {
  const ws = await workspace(label);
  const made = await save(ws, named(...names), 0);
  const entries: any[] = [];
  const people: any[] = [];
  for (const [at, level] of made.levels.entries()) {
    entries.push(await unit(ws, level.id, `${level.singular} One`, at === 0 ? null : entries[at - 1].id, `${level.singular[0]}1`));
    people.push(await invite(ws, 'STAFF', { unitId: entries[at].id }));
  }
  return { ws, levels: made.levels as any[], counter: made.editCounter as number, entries, people };
}

describe('an organisation that has decided nothing', () => {
  test('has no levels, and every member is told so with the settings', async () => {
    const A = await workspace('flat');
    const staff = await member(A);
    const empty = { levels: [], nameLevelId: null, editCounter: 0 };
    assert.deepEqual(await words(A), empty);
    assert.deepEqual(await words(A, staff), empty);
    assert.deepEqual(await structure(A), empty);
    assert.deepEqual(await units(A), []);
    assert.deepEqual((await ok(A.owner, 'people_overview', { ws: A.id })).units, []);
  });

  test('takes no entry: there is no level for one to belong to', async () => {
    const A = await workspace('flat-units');
    for (const levelId of [newId(), null]) {
      const details = await refused(
        A.owner, 'save_org_unit',
        { ws: A.id, body: JSON.stringify({ levelId, parentId: null, name: 'Sales', code: 'SAL' }) }, 'VALIDATION_FAILED',
      );
      assert.equal(details.fields[0].path, 'levelId');
    }
  });

  test('deciding on no levels is a decision: the counter moves and the trail says so', async () => {
    const A = await workspace('flat-decided');
    const rows = (await trail(A.id)).length;
    const saved = await save(A, [], 0);
    assert.deepEqual(saved, { levels: [], nameLevelId: null, editCounter: 1 });
    assert.equal((await lastAudit(A.id)).action, 'ORG_STRUCTURE_CHANGED');
    assert.equal((await trail(A.id)).length, rows + 1);
    // Saying it again changes nothing and writes nothing.
    assert.equal((await save(A, [], 1)).editCounter, 1);
    assert.equal((await trail(A.id)).length, rows + 1);
    await assertCounted(A.id);
  });
});

describe('save_org_levels', () => {
  test('two levels, in the organisation\'s own words, the top one beside a name', async () => {
    const A = await workspace('two');
    const usage = await one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id]);
    const saved = await save(A, [
      { id: null, singular: ' Department ', plural: 'Departments' },
      { id: null, singular: 'Team', plural: 'Teams' },
    ], 0);
    assert.deepEqual(
      saved.levels.map((level: any) => [level.singular, level.plural, level.unitCount, level.peopleCount]),
      [['Department', 'Departments', 0, 0], ['Team', 'Teams', 0, 0]],
    );
    assert.equal(saved.nameLevelId, saved.levels[0].id);
    assert.equal(saved.editCounter, 1);
    assert.deepEqual(await words(A), {
      levels: saved.levels.map(({ id, singular, plural }: any) => ({ id, singular, plural })),
      nameLevelId: saved.levels[0].id,
      editCounter: 1,
    });
    const audit = await lastAudit(A.id);
    assert.deepEqual(
      [audit.action, audit.entity_type, audit.entity_label, audit.facts],
      ['ORG_STRUCTURE_CHANGED', 'ORG_UNIT', 'Structure', { after: 'Department, Team', levelsAdded: 2 }],
    );
    // A level is counted as an entry is: 550 bytes each, and the audit row.
    const after_ = await one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id]);
    assert.equal(after_.used_bytes - usage.used_bytes, 2 * 550 + 350 + JSON.stringify(audit.facts).length + 3);
    await assertCounted(A.id);
  });

  test('six levels and no more', async () => {
    const A = await workspace('six');
    const six = named('Group', 'Division', 'Practice', 'Lab', 'Team', 'Cell');
    const details = await refused(A.owner, 'save_org_levels', saveArgs(A, [...six, ...named('Desk')], 0), 'VALIDATION_FAILED');
    assert.equal(details.fields[0].path, 'levels');
    const saved = await save(A, six, 0);
    assert.equal(saved.levels.length, 6);
    await refused(
      A.owner, 'save_org_levels', saveArgs(A, [...kept(saved.levels), ...named('Desk')], 1), 'VALIDATION_FAILED',
    );
    // Entries six deep, and a person at the bottom reads their whole path.
    let parent: string | null = null;
    for (const level of saved.levels) {
      parent = (await unit(A, level.id, `${level.singular} A`, parent, `${level.singular[0]}A`)).id;
    }
    const deep = await invite(A, 'STAFF', { unitId: parent });
    assert.deepEqual(deep.place.map((entry: any) => entry.name), six.map((level) => `${level.singular} A`));
    assert.equal(deep.unit.name, 'Group A');
    await assertCounted(A.id);
  });

  test('a name is 1 to 30 visible characters with little punctuation, and is one level\'s alone', async () => {
    const A = await workspace('names');
    const bad: [Record<string, unknown>, string][] = [
      [{ singular: '' }, 'singular'], [{ singular: 'x'.repeat(31) }, 'singular'], [{ singular: 'two\nlines' }, 'singular'],
      [{ singular: 'Lab.' }, 'singular'], [{ singular: '<b>Lab' }, 'singular'], [{ singular: '-Lab' }, 'singular'],
      [{ singular: 7 }, 'singular'], [{ singular: 'Lab​' }, 'singular'],
      [{ plural: '' }, 'plural'], [{ plural: 'Labs;' }, 'plural'], [{ plural: null }, 'plural'],
      // A plural may be two characters longer than a name, for the "es" a full name takes; no more.
      [{ plural: 'x'.repeat(33) }, 'plural'],
      // Nothing that looks blank, no mark with no letter under it, no picture.
      [{ singular: '\u00a0' }, 'singular'], [{ singular: 'La\u00a0b' }, 'singular'], [{ singular: '\u2003' }, 'singular'],
      [{ singular: '\u3000' }, 'singular'], [{ singular: '\u2800' }, 'singular'], [{ singular: '\u0301' }, 'singular'],
      [{ singular: '\u{1F680}' }, 'singular'], [{ singular: 'Lab \u{1F680}' }, 'singular'], [{ singular: 'Lab\u2014s' }, 'singular'],
      [{ singular: 'Lab\u00d72' }, 'singular'], [{ plural: 'Labs\u2026' }, 'plural'], [{ plural: '\u2605 Labs' }, 'plural'],
    ];
    for (const [change, field] of bad) {
      const details = await refused(
        A.owner, 'save_org_levels',
        saveArgs(A, [...named('Division'), { id: null, singular: 'Lab', plural: 'Labs', ...change } as Level], 0),
        'VALIDATION_FAILED',
      );
      assert.equal(details.fields[0].path, `levels.1.${field}`, JSON.stringify(change));
    }
    for (const good of [
      'Practice area', 'R&D', 'People\'s office', 'Sales/Marketing', 'Co-op', '3rd line', 'Département', '部门',
      'ทีม', 'विभाग', 'قسم', '팀', 'Cafe\u0301', 'x'.repeat(30),
    ]) {
      const counter = (await structure(A)).editCounter;
      const saved = await save(A, [{ id: null, singular: good, plural: `${good}s` }], counter);
      assert.equal(saved.levels[0].singular, good.normalize('NFC'));
    }
    {
      // A full name and the plural proposed for it, which is two characters longer.
      const counter = (await structure(A)).editCounter;
      const long = `${'Strategic Business Directorat'}x`;
      assert.equal(long.length, 30);
      const saved = await save(A, [{ id: null, singular: long, plural: `${long}es` }], counter);
      assert.equal(saved.levels[0].plural.length, 32);
    }
    {
      // One spelling is kept of a name that can be written two ways, and the two ways are one name.
      const counter = (await structure(A)).editCounter;
      const saved = await save(A, [{ id: null, singular: 'Cafe\u0301', plural: 'Cafe\u0301s' }], counter);
      assert.equal(saved.levels[0].singular, 'Caf\u00e9');
      for (const twin of ['Caf\u00e9', 'CAFE\u0301', '\uff23\uff41\uff46\u00e9']) {
        assert.deepEqual(
          await refused(A.owner, 'save_org_levels', saveArgs(A, [
            { id: saved.levels[0].id, singular: 'Cafe\u0301', plural: 'Cafe\u0301s' }, { id: null, singular: twin, plural: 'Others' },
          ], saved.editCounter), 'ORG_LEVEL_TAKEN'),
          { index: 1, field: 'singular' },
          twin,
        );
      }
    }
    const counter = (await structure(A)).editCounter;
    assert.deepEqual(
      await refused(A.owner, 'save_org_levels', saveArgs(A, [
        { id: null, singular: 'Lab', plural: 'Labs' }, { id: null, singular: 'LAB', plural: 'Laboratories' },
      ], counter), 'ORG_LEVEL_TAKEN'),
      { index: 1, field: 'singular' },
    );
    assert.deepEqual(
      await refused(A.owner, 'save_org_levels', saveArgs(A, [
        { id: null, singular: 'Lab', plural: 'Labs' }, { id: null, singular: 'Unit', plural: 'labs' },
      ], counter), 'ORG_LEVEL_TAKEN'),
      { index: 1, field: 'plural' },
    );
  });

  test('refuses a body that is not the whole list, field by field', async () => {
    const A = await workspace('bodies');
    const bad: [string, string][] = [
      ['{}', 'levels'], ['{"levels": {}}', 'levels'], ['{"levels": ["Lab"]}', 'levels.0'],
      ['{"levels": [], "nameLevel": 0}', 'nameLevel'], ['{"levels": [], "nameLevel": "top"}', 'nameLevel'],
      ['{"levels": [], "fill": "DROP"}', 'fill'], ['{"levels": [], "units": []}', 'units'],
      ['{"levels": [{"id": null, "singular": "Lab", "plural": "Labs", "position": 3}]}', 'position'],
      [`{"levels": [{"id": "${newId()}", "singular": "Lab", "plural": "Labs"}]}`, 'levels.0.id'],
    ];
    for (const [body, path] of bad) {
      const details = await refused(A.owner, 'save_org_levels', { ws: A.id, edit_counter: 0, body }, 'VALIDATION_FAILED');
      assert.equal(details.fields[0].path, path, body);
    }
    await refused(A.owner, 'save_org_levels', { ws: A.id, edit_counter: -1, body: '{"levels": []}' }, 'VALIDATION_FAILED');
    await refused(A.owner, 'save_org_levels', { ws: A.id, edit_counter: 0, body: `{"levels": [], "pad": "${'x'.repeat(4100)}"}` }, 'PAYLOAD_TOO_LARGE');
    assert.deepEqual(await structure(A), { levels: [], nameLevelId: null, editCounter: 0 });
  });

  test('is saved from the copy that was read, or not at all', async () => {
    const A = await workspace('stale');
    await save(A, named('Division'), 0);
    assert.deepEqual(
      await refused(A.owner, 'save_org_levels', saveArgs(A, named('Department'), 0), 'ORG_STRUCTURE_STALE'),
      { editCounter: 1 },
    );
    assert.deepEqual((await words(A)).levels.map((level: any) => level.singular), ['Division']);
  });

  test('a rename shows wherever the level is named, and touches no entry and no person', async () => {
    const { ws, levels, counter, entries, people } = await chain('rename', 'Division', 'Branch', 'Unit');
    const digest = async () => (await sql(
      `select md5(string_agg(to_jsonb(t)::text, '|' order by t.id)) as digest
       from (select * from app.org_units where workspace_id = $1) t`, [ws.id],
    ))[0].digest + (await sql(
      `select md5(string_agg(to_jsonb(t)::text, '|' order by t.id)) as digest
       from (select * from app.people where workspace_id = $1) t`, [ws.id],
    ))[0].digest;
    const before_ = await digest();
    const rows = (await trail(ws.id)).length;
    const renamed = await save(ws, [
      { id: levels[0].id, singular: 'Division', plural: 'Divisions' },
      { id: levels[1].id, singular: 'Practice area', plural: 'Practice areas' },
      { id: levels[2].id, singular: 'Lab', plural: 'Labs' },
    ], counter);
    assert.deepEqual(renamed.levels.map((level: any) => level.id), levels.map((level) => level.id));
    assert.deepEqual(
      renamed.levels.map((level: any) => [level.singular, level.unitCount, level.peopleCount]),
      [['Division', 1, 1], ['Practice area', 1, 1], ['Lab', 1, 1]],
    );
    assert.equal(await digest(), before_, 'no entry and no person changed');
    assert.equal((await trail(ws.id)).length, rows + 1, 'one row of the trail');
    assert.deepEqual((await lastAudit(ws.id)).facts, { before: 'Division, Branch, Unit', after: 'Division, Practice area, Lab' });
    // The words reach the refusals of the list too.
    await ok(ws.owner, 'update_org_unit', {
      ws: ws.id, unit_id: entries[2].id, body: JSON.stringify({ name: entries[2].name, code: entries[2].code, isActive: false }),
    });
    const fresh = await invite(ws);
    const retired = await call_refused(ws, fresh, entries[2].id);
    assert.equal(retired.message, 'That Lab is retired.');
    assert.equal((await person(ws, people[2].id)).place.length, 3);
    await assertCounted(ws.id);
  });

  test('a level is added at the bottom freely, and removed again while it holds nothing', async () => {
    const { ws, levels, counter, people } = await chain('bottom', 'Department', 'Team');
    const added = await save(ws, [...kept(levels), ...named('Squad')], counter);
    assert.deepEqual(added.levels.map((level: any) => level.singular), ['Department', 'Team', 'Squad']);
    assert.equal((await person(ws, people[1].id)).place.length, 2);
    const removed = await save(ws, kept(levels), added.editCounter);
    assert.deepEqual(removed.levels.map((level: any) => level.singular), ['Department', 'Team']);
    assert.deepEqual((await lastAudit(ws.id)).facts, { before: 'Department, Team, Squad', after: 'Department, Team', levelsRemoved: 1 });
    await assertCounted(ws.id);
  });

  test('a level that holds entries is not dropped by leaving it out', async () => {
    const { ws, levels, counter } = await chain('in-use', 'Department', 'Team');
    assert.deepEqual(
      await refused(ws.owner, 'save_org_levels', saveArgs(ws, kept(levels).slice(0, 1), counter), 'ORG_LEVEL_IN_USE'),
      { levelId: levels[1].id, unitCount: 1 },
    );
    assert.equal((await units(ws)).length, 2);
  });

  test('levels that hold entries keep their order; an empty one moves', async () => {
    const { ws, levels, counter } = await chain('order', 'Department', 'Team');
    const [department, team] = kept(levels);
    await refused(ws.owner, 'save_org_levels', saveArgs(ws, [team, department], counter), 'ORG_LEVEL_FIXED');
    const more = await save(ws, [department, team, ...named('Squad', 'Desk')], counter);
    const [, , squad, desk] = kept(more.levels);
    const moved = await save(ws, [department, team, desk, squad], more.editCounter);
    assert.deepEqual(moved.levels.map((level: any) => level.singular), ['Department', 'Team', 'Desk', 'Squad']);
    // Before any entry exists, everything moves.
    const B = await workspace('order-empty');
    const first = await save(B, named('One', 'Two', 'Three'), 0);
    const [one_, two, three] = kept(first.levels);
    const turned = await save(B, [three, one_, two], 1, { nameLevel: 2 });
    assert.deepEqual(turned.levels.map((level: any) => level.singular), ['Three', 'One', 'Two']);
    assert.equal(turned.nameLevelId, two.id);
    await assertCounted(B.id);
  });

  test('a new level above entries is refused until told how it is filled, then carries each parent down', async () => {
    const A = await workspace('fill');
    const made = await save(A, named('Division', 'Unit'), 0);
    const [division, unitLevel] = kept(made.levels);
    const north = await unit(A, division.id!, 'North', null, 'N');
    const south = await unit(A, division.id!, 'South', null, 'S');
    const empty = await unit(A, division.id!, 'Empty', null, 'E');
    const crew = await unit(A, unitLevel.id!, 'Crew', north.id, 'NC');
    const yard = await unit(A, unitLevel.id!, 'Yard', north.id, 'NY');
    const dock = await unit(A, unitLevel.id!, 'Dock', south.id, 'SD');
    const atCrew = await invite(A, 'STAFF', { unitId: crew.id });
    const atNorth = await invite(A, 'STAFF', { unitId: north.id });
    const wanted = [division, ...named('Branch'), unitLevel];
    const digest = await snapshot(A.id);
    assert.deepEqual(
      await refused(A.owner, 'save_org_levels', saveArgs(A, wanted, 1), 'ORG_LEVEL_NEEDS_FILL'),
      { levels: [1], unitsToAdd: 2 },
    );
    assert.equal(await snapshot(A.id), digest, 'a refusal leaves everything as it was');
    await withPlan({ max_org_units: 7 }, async () => {
      assert.deepEqual(
        await refused(A.owner, 'save_org_levels', saveArgs(A, wanted, 1, { fill: 'CARRY' }), 'QUOTA_EXCEEDED'),
        { limit: 'orgUnits', held: 6, most: 7, needed: 2 },
      );
    });
    assert.equal(await snapshot(A.id), digest);

    const filled = await save(A, wanted, 1, { fill: 'CARRY' });
    assert.deepEqual(
      filled.levels.map((level: any) => [level.singular, level.unitCount, level.peopleCount]),
      [['Division', 3, 1], ['Branch', 2, 0], ['Unit', 3, 1]],
    );
    const list = await units(A);
    const by = Object.fromEntries(list.map((item: any) => [item.id, item]));
    const carried = list.filter((item: any) => item.levelId === filled.levels[1].id);
    // Each Division that had Units below got a Branch with its own name, and its code with the level's
    // number after it, so that a code still names one entry; the empty one got none.
    assert.deepEqual(carried.map((item: any) => [item.name, item.code, by[item.parentId].name]).sort(), [
      ['North', 'N-2', 'North'], ['South', 'S-2', 'South'],
    ]);
    assert.equal(new Set(list.map((item: any) => item.code.toLowerCase())).size, list.length, 'no two entries share a code');
    for (const moved of [crew, yard, dock]) {
      assert.equal(by[by[moved.id].parentId].levelId, filled.levels[1].id, `${moved.name} sits in a Branch`);
    }
    assert.equal(by[empty.id].childCount, 0);
    // Nobody moved: the same entry, and now a path one longer.
    assert.deepEqual((await person(A, atCrew.id)).place.map((entry: any) => entry.name), ['North', 'North', 'Crew']);
    assert.deepEqual((await person(A, atNorth.id)).place.map((entry: any) => entry.id), [north.id]);
    assert.deepEqual((await lastAudit(A.id)).facts, {
      before: 'Division, Unit', after: 'Division, Branch, Unit', levelsAdded: 1, unitsAdded: 2,
    });
    await assertCounted(A.id);
  });

  test('a new top level gets one entry named after the organisation, and two new levels fill one after the other', async () => {
    const { ws, levels, counter, entries, people } = await chain('top', 'Team');
    const second = await unit(ws, levels[0].id, 'Team Two', null, 'T2');
    assert.deepEqual(
      await refused(ws.owner, 'save_org_levels', saveArgs(ws, [...named('Group', 'Division'), ...kept(levels)], counter), 'ORG_LEVEL_NEEDS_FILL'),
      { levels: [0, 1], unitsToAdd: 2 },
    );
    const filled = await save(ws, [...named('Group', 'Division'), ...kept(levels)], counter, { fill: 'CARRY', nameLevel: 2 });
    assert.deepEqual(filled.levels.map((level: any) => [level.singular, level.unitCount]), [['Group', 1], ['Division', 1], ['Team', 2]]);
    assert.equal(filled.nameLevelId, levels[0].id);
    const list = await units(ws);
    assert.deepEqual(list.map((item: any) => item.name), [ws.name, ws.name, entries[0].name, second.name]);
    assert.match(list[0].code, /^[A-Z0-9]{1,20}$/);
    assert.deepEqual((await person(ws, people[0].id)).place.map((entry: any) => entry.name), [ws.name, ws.name, 'Team One']);
    assert.equal((await person(ws, people[0].id)).unit.name, 'Team One');
    await assertCounted(ws.id);
  });

  test('the level beside a name is any of them, or none; left out it stays', async () => {
    const { ws, levels, counter, people } = await chain('beside', 'Division', 'Lab', 'Team');
    const all = kept(levels);
    const names = async () => Promise.all(people.map(async (each) => (await person(ws, each.id)).unit?.name ?? null));
    assert.deepEqual(await names(), ['Division One', 'Division One', 'Division One']);
    const lab = await save(ws, all, counter, { nameLevel: 1 });
    assert.equal(lab.nameLevelId, levels[1].id);
    // Somebody who sits above the level is named by their own entry.
    assert.deepEqual(await names(), ['Division One', 'Lab One', 'Lab One']);
    const renamed = await save(ws, [all[0], { ...all[1], singular: 'Laboratory', plural: 'Laboratories' }, all[2]], lab.editCounter);
    assert.equal(renamed.nameLevelId, levels[1].id, 'left out, it stays');
    const none = await save(ws, kept(renamed.levels), renamed.editCounter, { nameLevel: null });
    assert.equal(none.nameLevelId, null);
    assert.deepEqual(await names(), [null, null, null]);
    assert.equal((await save(ws, kept(renamed.levels), none.editCounter)).nameLevelId, null, 'none stays none');
    // The list sorted and filtered by it still answers.
    const listed = await ok(ws.owner, 'people', { ws: ws.id, filter: JSON.stringify({ sort: 'unit' }) });
    assert.equal(listed.total, 4);
  });
});

/** The refusal of placing `who` in a retired entry, whole. */
async function call_refused(ws: Workspace, who: any, unitId: string): Promise<any> {
  const answer = await call(ws.owner, 'update_person', {
    ws: ws.id, person_id: who.id, body: JSON.stringify({ expectedUpdatedAt: who.updatedAt, unitId }),
  });
  assert.equal(answer.body.code, 'PERSON_ORG_NOT_VALID');
  return answer.body;
}

describe('remove_org_level', () => {
  const remove = (ws: Workspace, levelId: string, counter: number) =>
    ok(ws.owner, 'remove_org_level', { ws: ws.id, level_id: levelId, edit_counter: counter });

  test('a middle level goes with its entries; its people and the entries below move up, and nobody is lost', async () => {
    const A = await workspace('remove-middle');
    const made = await save(A, named('Division', 'Practice', 'Lab'), 0, { nameLevel: 1 });
    const [division, practice, lab] = made.levels;
    const north = await unit(A, division.id, 'North', null, 'N');
    const alpha = await unit(A, practice.id, 'Alpha', north.id, 'A');
    const beta = await unit(A, practice.id, 'Beta', north.id, 'B');
    const optics = await unit(A, lab.id, 'Optics', alpha.id, 'OPT');
    const radar = await unit(A, lab.id, 'Radar', beta.id, 'RAD');
    const inAlpha = await invite(A, 'STAFF', { unitId: alpha.id });
    const inOptics = await invite(A, 'STAFF', { unitId: optics.id });
    const inNorth = await invite(A, 'STAFF', { unitId: north.id });
    const nobody = await invite(A);
    const total = (await ok(A.owner, 'people_overview', { ws: A.id })).totalCount;
    const usage = await one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id]);

    await refused(A.owner, 'remove_org_level', { ws: A.id, level_id: practice.id, edit_counter: 0 }, 'ORG_STRUCTURE_STALE');
    const after_ = await remove(A, practice.id, made.editCounter);
    assert.deepEqual(
      after_.levels.map((level: any) => [level.singular, level.unitCount, level.peopleCount]),
      [['Division', 1, 2], ['Lab', 2, 1]],
    );
    // It was the level beside a name: the level above takes its place.
    assert.equal(after_.nameLevelId, division.id);
    assert.equal(after_.editCounter, made.editCounter + 1);
    const list = await units(A);
    assert.deepEqual(list.map((item: any) => [item.name, item.parentId]), [
      ['North', null], ['Optics', north.id], ['Radar', north.id],
    ]);
    assert.deepEqual((await person(A, inAlpha.id)).place.map((entry: any) => entry.id), [north.id]);
    assert.deepEqual((await person(A, inOptics.id)).place.map((entry: any) => entry.id), [north.id, optics.id]);
    assert.deepEqual((await person(A, inNorth.id)).place.map((entry: any) => entry.id), [north.id]);
    assert.deepEqual((await person(A, nobody.id)).place, []);
    assert.equal((await ok(A.owner, 'people_overview', { ws: A.id })).totalCount, total, 'nobody is lost');
    assert.ok((await person(A, inAlpha.id)).updatedAt > inAlpha.updatedAt, 'an open copy of a moved person is stale');
    assert.equal((await person(A, inNorth.id)).updatedAt, inNorth.updatedAt);

    const audit = await lastAudit(A.id);
    assert.deepEqual([audit.action, audit.entity_label, audit.facts], ['ORG_LEVEL_REMOVED', 'Practice', {
      level: 'Practice', units: 2, peopleMoved: 1, unitsMoved: 2, names: 'Alpha, Beta',
    }]);
    // Two entries and the level are given back.
    const now_ = await one('select used_bytes from app.workspace_usage where workspace_id = $1', [A.id]);
    assert.equal(now_.used_bytes - usage.used_bytes, -3 * 550 + 350 + JSON.stringify(audit.facts).length + 9);
    assert.equal(radar.id, list[2].id);
    await assertCounted(A.id);
  });

  test('the top level goes: its people hold no entry, the level below becomes the top', async () => {
    const { ws, levels, counter, entries, people } = await chain('remove-top', 'Division', 'Team');
    const after_ = await remove(ws, levels[0].id, counter);
    assert.deepEqual(after_.levels.map((level: any) => level.singular), ['Team']);
    assert.equal(after_.nameLevelId, levels[1].id, 'the new top is written beside a name');
    assert.deepEqual((await units(ws)).map((item: any) => [item.id, item.parentId]), [[entries[1].id, null]]);
    assert.deepEqual((await person(ws, people[0].id)).place, []);
    assert.deepEqual((await person(ws, people[1].id)).place.map((entry: any) => entry.id), [entries[1].id]);
    await assertCounted(ws.id);
  });

  test('the last level goes, retired entries with it, and the organisation is flat', async () => {
    const { ws, levels, counter, entries, people } = await chain('remove-last', 'Team');
    await ok(ws.owner, 'update_org_unit', {
      ws: ws.id, unit_id: entries[0].id, body: JSON.stringify({ name: entries[0].name, code: entries[0].code, isActive: false }),
    });
    const after_ = await remove(ws, levels[0].id, counter);
    assert.deepEqual([after_.levels, after_.nameLevelId], [[], null]);
    assert.deepEqual(await units(ws), []);
    assert.deepEqual((await person(ws, people[0].id)).place, []);
    await assertCounted(ws.id);
  });

  test('is refused whole where two entries would share a name under one parent, naming them', async () => {
    const A = await workspace('remove-clash');
    const made = await save(A, named('Division', 'Practice', 'Lab'), 0);
    const [division, practice, lab] = made.levels;
    const north = await unit(A, division.id, 'North', null, 'N');
    const alpha = await unit(A, practice.id, 'Alpha', north.id, 'A');
    const beta = await unit(A, practice.id, 'Beta', north.id, 'B');
    await unit(A, lab.id, 'Optics', alpha.id, 'O1');
    const twin = await unit(A, lab.id, 'optics', beta.id, 'O2');
    const digest = await snapshot(A.id);
    const details = await refused(
      A.owner, 'remove_org_level', { ws: A.id, level_id: practice.id, edit_counter: made.editCounter }, 'ORG_LEVEL_CLASH',
    );
    assert.equal(details.names.length, 1);
    assert.match(details.names[0], /^optics$/i);
    assert.equal(await snapshot(A.id), digest);
    await ok(A.owner, 'update_org_unit', { ws: A.id, unit_id: twin.id, body: JSON.stringify({ name: 'Optics East', code: 'O2', isActive: true }) });
    assert.equal((await remove(A, practice.id, made.editCounter)).levels.length, 2);
  });

  test('a level that is not there is not found', async () => {
    const { ws, counter } = await chain('remove-none', 'Team');
    await refused(ws.owner, 'remove_org_level', { ws: ws.id, level_id: newId(), edit_counter: counter }, 'NOT_FOUND');
  });
});

describe('who may', () => {
  test('a super administrator changes the structure; an HR administrator reads it; the rest read the words alone', async () => {
    for (const who of [w.managerA, w.staffA]) {
      await refused(who, 'org_structure', { ws: w.A.id }, 'FORBIDDEN');
      assert.deepEqual((await words(w.A, who)).levels, (await words(w.A)).levels);
    }
    await ok(w.hrA, 'org_structure', { ws: w.A.id });
    for (const who of [w.hrA, w.managerA, w.staffA]) {
      await refused(who, 'save_org_levels', saveArgs(w.A, named('Mine'), 0), 'FORBIDDEN');
      await refused(who, 'remove_org_level', { ws: w.A.id, level_id: newId(), edit_counter: 0 }, 'FORBIDDEN');
    }
    for (const who of [w.invited, w.stranger, w.superB]) {
      for (const [name, args] of [
        ['org_structure', { ws: w.A.id }],
        ['save_org_levels', saveArgs(w.A, named('Mine'), 0)],
        ['remove_org_level', { ws: w.A.id, level_id: newId(), edit_counter: 0 }],
      ] as const) {
        await refused(who, name, args, 'NOT_FOUND');
      }
    }
    assert.deepEqual(await structure(w.A), { levels: [], nameLevelId: null, editCounter: 0 });
  });
});

describe('attack: the levels of another organisation', () => {
  test('cannot be read, renamed, moved, removed or built on from outside, and stay as they were', async () => {
    const theirs = await chain('victim', 'Bureau', 'Desk');
    const A = await workspace('attacker');
    const mine = await save(A, named('Division', 'Team'), 0);
    const digest = await snapshot(theirs.ws.id);
    const [bureau, desk] = theirs.levels;

    // Their words never reach a member of another organisation.
    for (const read of ['site_settings', 'org_structure', 'org_units', 'people_overview']) {
      const text = JSON.stringify(await ok(A.owner, read, { ws: A.id }));
      for (const mark of [bureau.id, desk.id, 'Bureau', 'Desk', theirs.entries[0].id]) {
        assert.ok(!text.includes(mark), `${read} shows ${mark}`);
      }
    }
    // Naming their workspace: not found, as for one that does not exist.
    await refused(A.owner, 'org_structure', { ws: theirs.ws.id }, 'NOT_FOUND');
    await refused(A.owner, 'save_org_levels', saveArgs(theirs.ws, named('Taken'), theirs.counter), 'NOT_FOUND');
    await refused(A.owner, 'remove_org_level', { ws: theirs.ws.id, level_id: bureau.id, edit_counter: theirs.counter }, 'NOT_FOUND');
    // Naming their levels inside one's own workspace: as if they did not exist.
    const stolen = await refused(A.owner, 'save_org_levels', saveArgs(A, [
      { id: bureau.id, singular: 'Hijacked', plural: 'Hijacked all' },
    ], mine.editCounter), 'VALIDATION_FAILED');
    const unknown = await refused(A.owner, 'save_org_levels', saveArgs(A, [
      { id: newId(), singular: 'Hijacked', plural: 'Hijacked all' },
    ], mine.editCounter), 'VALIDATION_FAILED');
    assert.deepEqual(stolen, unknown);
    await refused(A.owner, 'remove_org_level', { ws: A.id, level_id: desk.id, edit_counter: mine.editCounter }, 'NOT_FOUND');
    // An entry of one's own in their level, or under their entry.
    const planted = await refused(
      A.owner, 'save_org_unit',
      { ws: A.id, body: JSON.stringify({ levelId: bureau.id, parentId: null, name: 'Plant', code: 'PL' }) }, 'VALIDATION_FAILED',
    );
    assert.equal(planted.fields[0].path, 'levelId');
    const grafted = await refused(
      A.owner, 'save_org_unit',
      { ws: A.id, body: JSON.stringify({ levelId: mine.levels[1].id, parentId: theirs.entries[0].id, name: 'Graft', code: 'GR' }) },
      'VALIDATION_FAILED',
    );
    assert.equal(grafted.fields[0].path, 'parentId');
    // A name taken there is free here: uniqueness tells nothing across.
    const same = await save(A, [...kept(mine.levels), { id: null, singular: 'Bureau', plural: 'Bureaus' }], mine.editCounter);
    assert.equal(same.levels.length, 3);
    // Directly in the table, the level of an entry is of its own workspace.
    const cross = await one(
      `select count(*) as n from app.org_units o join app.org_levels l on l.id = o.level_id
       where o.workspace_id <> l.workspace_id`,
    );
    assert.equal(cross.n, 0);
    assert.equal(await snapshot(theirs.ws.id), digest);
    assert.deepEqual(kept((await structure(theirs.ws)).levels), kept(theirs.levels));
  });

  test('the switch that lets a structure function move an entry is not a browser\'s to set', async () => {
    const { ws, entries, levels } = await chain('switch', 'Division', 'Team');
    // A caller cannot reach the setting: the Data API passes no such thing,
    // and the tables are closed. Asked directly as the browser role, both fail.
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query('set local role authenticated');
      await client.query(`select set_config('app.structure_change', 'on', true)`);
      await assert.rejects(
        client.query('update app.org_units set level_id = $2 where id = $1', [entries[1].id, levels[0].id]),
        /permission denied/,
      );
    } finally {
      await client.query('rollback');
      client.release();
    }
    assert.equal((await units(ws)).length, 2);
  });
});

describe('anonymity: structure never slices a result', () => {
  test('no table of results, answers or assignments holds an entry or a level', async () => {
    const referencing = await sql(
      `select distinct c.conrelid::regclass::text as table_name
       from pg_constraint c
       where c.contype = 'f' and c.confrelid in ('app.org_units'::regclass, 'app.org_levels'::regclass)`,
    );
    assert.deepEqual(
      referencing.map((row) => row.table_name).sort(),
      ['app.org_structures', 'app.org_units', 'app.people'],
    );
    const columns = await sql(
      `select table_name, column_name from information_schema.columns
       where table_schema = 'app' and (column_name ~ '(unit|level|division|branch)_id$' or column_name = 'level')
         and table_name not in ('org_units', 'org_levels', 'org_structures', 'people')`,
    );
    assert.deepEqual(columns, []);
  });

  test('no function of results, reports, completion or the coach takes an entry or a level', () => {
    const all = functions();
    const structural = all.filter((rpc) => rpc.args.some((arg) => /unit|level/i.test(arg.name)));
    assert.deepEqual(structural.map((rpc) => rpc.name).sort(), ['delete_org_unit', 'remove_org_level', 'update_org_unit']);
    // A filter in a body: only the people directory reads one that names an entry.
    assert.ok(all.some((rpc) => rpc.name === 'report_cells'));
    for (const rpc of all.filter((each) => /report|result|cells|completion|coach|export|answers/.test(each.name))) {
      assert.ok(!rpc.args.some((arg) => /unit|level|division|branch/i.test(arg.name)), rpc.name);
    }
  });

  test('the functions that read results name no entry of the list in their source, beyond the head of one report', async () => {
    const sources = await sql(
      `select p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname in ('api', 'app') and p.prosrc ~ '(org_unit_id|org_units|org_levels|unit_tree|unit_path)'
         and p.prosrc ~ '(result_cells|result_groups|responses|assignments)'`,
    );
    // report_of writes the reviewee's own entry in the head of their report and reads the stored cells;
    // my_data and the export list the caller's own things; retire_due and counted_bytes count rows;
    // platform_status names the plan's ceiling of entries.
    assert.deepEqual(
      sources.map((row) => row.name).sort(),
      ['counted_bytes', 'export_workspace', 'my_data', 'platform_status', 'report_of', 'retire_due'],
    );
    const filtered = await sql(
      `select p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname in ('api', 'app') and p.proname ~ '(result|report_cells|compute|completion|statistic|coach)'
         and p.prosrc ~ '(org_unit_id|org_units|org_levels|unit_tree|unit_path|name_unit)'`,
    );
    assert.deepEqual(filtered, []);
  });
});
