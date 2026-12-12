import type {
  OrgStructureDetail,
  OrgUnit,
  OrganisationList,
  Page,
  PersonDetail,
  PersonSummary,
  SiteSettings,
} from '@orbit360/contract';
import * as sample from '@orbit360/engine/sample';
import { harness } from '../testing/harness';

const UNITS = sample.SAMPLE_ORG_UNITS;
const LEVELS = sample.SAMPLE_ORG_LEVELS;
const PEOPLE = sample.SAMPLE_PEOPLE;
const STRUCTURE = '/organisation/structure';
const held = Object.values(LEVELS).map(({ id, singular, plural }) => ({
  id,
  singular,
  plural,
}));
const LIST = '/organisation/units';
const one = (id: string): string => `${LIST}/${id}`;
const NOTHING = '99999999-9999-4999-8999-999999999999';

describe('the organisation list', () => {
  it('is for administrators only', () => {
    expect(harness().get(LIST).status).toBe(401);
    expect(harness().as('helena').get(LIST).error?.code).toBe('FORBIDDEN');
    expect(
      harness().as('helena').delete(one(UNITS.quality.id)).error?.code,
    ).toBe('FORBIDDEN');
  });

  it('lists every entry beneath its parent, by name, with who uses it', () => {
    const { data } = harness().as('priya').get<OrganisationList>(LIST);
    expect(data.items.map(({ code }) => code)).toEqual([
      'PO',
      'FIN',
      'HRT',
      'PE',
      'CAP',
      'DSN',
      'QA',
      'PLT',
      'REL',
    ]);
    const apps = data.items.find(({ code }) => code === 'CAP');
    expect(apps).toMatchObject({
      id: UNITS.apps.id,
      levelId: LEVELS.department.id,
      parentId: UNITS.product.id,
      externalId: null,
      isActive: true,
      childCount: 2,
      updatedAt: expect.any(String),
    });
    const people = Object.values(sample.SAMPLE_PEOPLE);
    // Everybody who holds the entry or one below it.
    expect(apps?.peopleCount).toBe(
      people.filter(({ unit }) => ['apps', 'design', 'quality'].includes(unit))
        .length,
    );
  });

  it('adds an active entry beneath a parent of the level above', () => {
    const demo = harness().as('priya');
    const { status, data } = demo.post<OrgUnit>(LIST, {
      levelId: LEVELS.team.id,
      parentId: UNITS.platform.id,
      name: '  Data ',
      code: 'DAT',
    });
    expect(status).toBe(200);
    expect(data).toMatchObject({
      levelId: LEVELS.team.id,
      parentId: UNITS.platform.id,
      name: 'Data',
      code: 'DAT',
      isActive: true,
      peopleCount: 0,
      childCount: 0,
    });
    expect(demo.get<OrganisationList>(LIST).data.items).toHaveLength(10);
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'ORG_UNIT_ADDED',
      entityType: 'ORG_UNIT',
      entityId: data.id,
      facts: { level: 'Team', parentId: UNITS.platform.id, name: 'Data' },
    });
    expect(
      demo.post<OrgUnit>(LIST, {
        levelId: LEVELS.division.id,
        parentId: null,
        name: 'Research',
        code: 'R&D',
      }).data.parentId,
    ).toBeNull();
  });

  it.each([
    [{ levelId: LEVELS.team.id, parentId: UNITS.product.id }],
    [{ levelId: LEVELS.team.id, parentId: null }],
    [{ levelId: LEVELS.division.id, parentId: UNITS.product.id }],
    [{ levelId: LEVELS.department.id, parentId: NOTHING }],
  ])('refuses a parent that is not of the level above: %o', (part) => {
    const { status, error } = harness()
      .as('priya')
      .post(LIST, { name: 'New', code: 'NEW', ...part });
    expect(status).toBe(400);
    expect(error?.details).toEqual({
      fields: [{ path: 'parentId', message: expect.any(String) }],
    });
  });

  it('refuses a new entry beneath a retired one', () => {
    const demo = harness().as('priya');
    demo.patch(one(UNITS.platform.id), {
      name: UNITS.platform.name,
      code: UNITS.platform.code,
      isActive: false,
    });
    expect(
      demo.post(LIST, {
        levelId: LEVELS.team.id,
        parentId: UNITS.platform.id,
        name: 'Data',
        code: 'DAT',
      }).status,
    ).toBe(400);
  });

  it.each([
    [{ name: '' }, 'name'],
    [{ name: 'x'.repeat(101) }, 'name'],
    [{ code: 'A B' }, 'code'],
    [{ code: 'x'.repeat(21) }, 'code'],
    [{ levelId: NOTHING }, 'levelId'],
    [{ colour: 'red' }, 'colour'],
  ])('refuses the body with %o, naming the field', (part, field) => {
    const { status, error } = harness()
      .as('priya')
      .post(LIST, {
        levelId: LEVELS.team.id,
        parentId: UNITS.platform.id,
        name: 'Data',
        code: 'DAT',
        ...part,
      });
    expect(status).toBe(400);
    expect(error?.details).toEqual({
      fields: [{ path: field, message: expect.any(String) }],
    });
  });

  it('refuses a name or a code another entry under the same parent has, in any letter case', () => {
    const demo = harness().as('priya');
    const add = (name: string, code: string, parentId: string) =>
      demo.post(LIST, { levelId: LEVELS.team.id, parentId, name, code });
    expect(add('design', 'NEW', UNITS.apps.id).error).toMatchObject({
      code: 'ORG_UNIT_TAKEN',
      details: { field: 'name' },
    });
    expect(add('Research', 'dsn', UNITS.apps.id).error?.details).toEqual({
      field: 'code',
    });
    // Under another parent the same name is free.
    expect(add('Design', 'DSN', UNITS.platform.id).status).toBe(200);
  });

  it('renames, recodes, retires and restores, recording only what changed', () => {
    const demo = harness().as('priya');
    const before = demo
      .get<OrganisationList>(LIST)
      .data.items.find(({ id }) => id === UNITS.design.id);
    const { data } = demo
      .at(new Date('2026-12-11T02:00:00.000Z'))
      .patch<OrgUnit>(one(UNITS.design.id), {
        name: 'Product Design',
        code: 'DSN',
        isActive: false,
      });
    expect(data).toMatchObject({
      name: 'Product Design',
      code: 'DSN',
      isActive: false,
    });
    expect(data.updatedAt > (before?.updatedAt ?? '')).toBe(true);
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'ORG_UNIT_CHANGED',
      facts: {
        nameBefore: 'Design',
        nameAfter: 'Product Design',
        isActiveBefore: true,
        isActiveAfter: false,
      },
    });
    // People hold the entry by its identifier: the new name is theirs at once.
    const entries = demo.backend.store.read().auditEntries.length;
    const same = demo.patch<OrgUnit>(one(UNITS.design.id), {
      name: 'Product Design',
      code: 'DSN',
      isActive: false,
    });
    expect(same.data.updatedAt).toBe(data.updatedAt);
    expect(demo.backend.store.read().auditEntries).toHaveLength(entries);
    expect(
      demo.patch(one(UNITS.design.id), {
        name: 'Quality',
        code: 'DSN',
        isActive: true,
      }).error?.code,
    ).toBe('ORG_UNIT_TAKEN');
    expect(demo.patch(one(UNITS.design.id), { name: 'Design' }).status).toBe(
      400,
    );
    expect(
      demo.patch(one(NOTHING), { name: 'A', code: 'A', isActive: true }).error
        ?.code,
    ).toBe('NOT_FOUND');
  });

  it('removes only an entry that no person and no entry below uses', () => {
    const demo = harness().as('priya');
    expect(demo.delete(one(UNITS.product.id)).error?.code).toBe(
      'ORG_UNIT_IN_USE',
    );
    expect(demo.delete(one(UNITS.design.id)).status).toBe(409);
    const added = demo.post<OrgUnit>(LIST, {
      levelId: LEVELS.team.id,
      parentId: UNITS.platform.id,
      name: 'Data',
      code: 'DAT',
    }).data;
    const removed = demo.delete(one(added.id));
    expect(removed.status).toBe(200);
    expect(removed.data).toBeNull();
    expect(demo.get<OrganisationList>(LIST).data.items).toHaveLength(9);
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'ORG_UNIT_REMOVED',
      entityId: added.id,
      entityLabel: 'Data (DAT)',
    });
    expect(demo.delete(one(added.id)).error?.code).toBe('NOT_FOUND');
  });
});

describe("the organisation's own levels", () => {
  it('are read by administrators, each with what it holds, and travel with the site settings', () => {
    const demo = harness().as('priya');
    const { data } = demo.get<OrgStructureDetail>(STRUCTURE);

    expect(data.levels.map(({ singular, unitCount }) => [singular, unitCount])).toEqual([
      ['Division', 2],
      ['Department', 4],
      ['Team', 3],
    ]);
    expect(data.nameLevelId).toBe(LEVELS.division.id);
    expect(data.levels.reduce((sum, level) => sum + level.peopleCount, 0)).toBe(
      Object.keys(PEOPLE).length,
    );
    expect(demo.get<SiteSettings>('/site-settings').data.structure).toEqual({
      levels: held,
      nameLevelId: LEVELS.division.id,
      editCounter: 1,
    });
    expect(harness().as('helena').get(STRUCTURE).error?.code).toBe('FORBIDDEN');
  });

  it('are changed by a super administrator alone', () => {
    const body = { levels: held, editCounter: 1 };

    expect(harness().as('priya').put(STRUCTURE, body).error?.code).toBe('FORBIDDEN');
    expect(harness().as('morgan').put(STRUCTURE, body).status).toBe(200);
  });

  it('a rename is the word every answer uses from then on', () => {
    const demo = harness().as('morgan');
    const { data } = demo.put<OrgStructureDetail>(STRUCTURE, {
      levels: [{ ...held[0], singular: 'Function', plural: 'Functions' }, held[1], held[2]],
      editCounter: 1,
    });

    expect(data.editCounter).toBe(2);
    expect(demo.get<SiteSettings>('/site-settings').data.structure.levels[0]).toEqual({
      id: LEVELS.division.id,
      singular: 'Function',
      plural: 'Functions',
    });
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'ORG_STRUCTURE_CHANGED',
      facts: { levels: 'Function, Department, Team' },
    });
    // The copy the page opened is now stale.
    expect(demo.put(STRUCTURE, { levels: held, editCounter: 1 }).error).toMatchObject({
      code: 'ORG_STRUCTURE_STALE',
      details: { editCounter: 2 },
    });
  });

  it('take a seventh level from nobody, and keep a level that holds entries', () => {
    const demo = harness().as('morgan');
    const more = ['A', 'B', 'C', 'D'].map((word) => ({
      id: null,
      singular: word,
      plural: `${word}s`,
    }));

    expect(demo.put(STRUCTURE, { levels: [...held, ...more], editCounter: 1 }).status).toBe(400);
    expect(
      demo.put(STRUCTURE, { levels: [held[0], held[1]], editCounter: 1 }).error,
    ).toMatchObject({ code: 'ORG_LEVEL_IN_USE', details: { unitCount: 3 } });
    expect(
      demo.put(STRUCTURE, { levels: [held[1], held[0], held[2]], editCounter: 1 }).error?.code,
    ).toBe('ORG_LEVEL_FIXED');
  });

  it('a new level between two that hold entries is asked about, then filled', () => {
    const demo = harness().as('morgan');
    const levels = [held[0], { id: null, singular: 'Group', plural: 'Groups' }, held[1], held[2]];

    expect(demo.put(STRUCTURE, { levels, editCounter: 1 }).error).toMatchObject({
      code: 'ORG_LEVEL_NEEDS_FILL',
      details: { levels: [1], unitsToAdd: 2 },
    });
    const { data } = demo.put<OrgStructureDetail>(STRUCTURE, {
      levels,
      editCounter: 1,
      fill: 'CARRY',
    });

    expect(data.levels[1]).toMatchObject({ singular: 'Group', unitCount: 2 });
    const list = demo.get<OrganisationList>('/organisation/units').data.items;
    const platform = list.find(({ id }) => id === UNITS.platform.id);
    expect(list.find(({ id }) => id === platform?.parentId)).toMatchObject({
      levelId: data.levels[1].id,
      name: UNITS.product.name,
      parentId: UNITS.product.id,
    });
  });

  it('removing a level takes its entries and moves their people up', () => {
    const demo = harness().as('morgan');
    const inTeams = Object.values(PEOPLE).filter(
      ({ unit }) => UNITS[unit].level === 'team',
    );
    const one = inTeams[0];
    const { data } = demo.post<OrgStructureDetail>(
      `${STRUCTURE}/levels/${LEVELS.team.id}/remove`,
      { editCounter: 1 },
    );

    expect(data.levels.map(({ singular }) => singular)).toEqual(['Division', 'Department']);
    expect(demo.get<OrganisationList>('/organisation/units').data.items).toHaveLength(6);
    const parent = UNITS[UNITS[one.unit].parent as keyof typeof UNITS];
    expect(
      demo.get<PersonDetail>(`/users/${one.id}`).data.place.map(({ id }) => id).at(-1),
    ).toBe(parent.id);
    expect(demo.backend.store.read().auditEntries.at(-1)).toMatchObject({
      action: 'ORG_LEVEL_REMOVED',
      facts: { level: 'Team', unitsRemoved: 3, peopleMoved: inTeams.length },
    });
  });

  it('an organisation with no levels names no entry beside anybody', () => {
    const demo = harness().as('morgan');
    let counter = 1;
    for (const level of [LEVELS.team, LEVELS.department, LEVELS.division]) {
      counter = demo.post<OrgStructureDetail>(
        `${STRUCTURE}/levels/${level.id}/remove`,
        { editCounter: counter },
      ).data.editCounter;
    }

    expect(demo.get<OrgStructureDetail>(STRUCTURE).data.levels).toEqual([]);
    expect(demo.get<OrganisationList>('/organisation/units').data.items).toEqual([]);
    const people = demo.get<Page<PersonSummary>>('/users?pageSize=100').data.items;
    expect(people.every(({ unit }) => unit === null)).toBe(true);
  });
});
