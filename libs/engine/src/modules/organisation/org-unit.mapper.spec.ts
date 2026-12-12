import {
  ORG_UNIT_COLUMNS,
  inListOrder,
  toOrgUnit,
  toOrgUnitRef,
  type OrgUnitRecord,
} from './org-unit.mapper';

const record = (
  given: Partial<OrgUnitRecord> & Pick<OrgUnitRecord, 'id' | 'name'>,
): OrgUnitRecord => ({
  code: given.name,
  isActive: true,
  levelId: 'level-1',
  parentId: null,
  externalId: null,
  updatedAt: new Date('2026-11-29T01:02:03.004Z'),
  _count: { people: 0, children: 0 },
  ...given,
});

describe('toOrgUnit and toOrgUnitRef: an entry of the organisation list', () => {
  it('holds exactly the keys of OrgUnit, and of OrgUnitRef for a person’s place', () => {
    const entry = record({
      id: 'd2000000-0000-4000-8000-000000000001',
      name: 'Infrastructure',
      code: 'INF',
      levelId: 'level-2',
      parentId: 'd1000000-0000-4000-8000-000000000001',
      _count: { people: 3, children: 5 },
    });

    expect(toOrgUnit(entry)).toEqual({
      id: entry.id,
      name: 'Infrastructure',
      code: 'INF',
      isActive: true,
      levelId: 'level-2',
      parentId: entry.parentId,
      externalId: null,
      peopleCount: 3,
      childCount: 5,
      updatedAt: '2026-11-29T01:02:03.004Z',
    });
    expect(Object.keys(toOrgUnitRef(entry)).sort()).toEqual([
      'code',
      'id',
      'isActive',
      'levelId',
      'name',
    ]);
  });

  it('selects what it maps', () => {
    expect(Object.keys(ORG_UNIT_COLUMNS).sort()).toEqual(
      [
        '_count',
        'code',
        'externalId',
        'id',
        'isActive',
        'levelId',
        'name',
        'parentId',
        'updatedAt',
      ].sort(),
    );
  });
});

describe('inListOrder: the list’s one order', () => {
  it('the top level by name, each entry followed by what is inside it, and so on down', () => {
    // As the database reads them: by name alone.
    const byName = [
      { id: 'delivery', parentId: null },
      { id: 'finance', parentId: 'fin' },
      { id: 'hrd', parentId: null },
      { id: 'inf', parentId: 'delivery' },
      { id: 'ops', parentId: 'inf' },
      { id: 'svc', parentId: 'inf' },
      { id: 'talent', parentId: 'hrd' },
    ];

    expect(inListOrder(byName).map(({ id }) => id)).toEqual([
      'delivery',
      'inf',
      'ops',
      'svc',
      'hrd',
      'talent',
    ]);
  });
});
