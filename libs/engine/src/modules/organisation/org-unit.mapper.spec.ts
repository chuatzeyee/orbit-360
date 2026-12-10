import { StoredValueFault } from '../../common/contract/enum-guard';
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
  level: 'DIVISION',
  parentId: null,
  externalId: null,
  updatedAt: new Date('2026-11-29T01:02:03.004Z'),
  _count: { divisionOf: 0, branchOf: 0, unitOf: 0, children: 0 },
  ...given,
});

describe('toOrgUnit and toOrgUnitRef: an entry of the organisation list', () => {
  it('holds exactly the keys of OrgUnit, and of OrgUnitRef for a person’s place', () => {
    const entry = record({
      id: 'd2000000-0000-4000-8000-000000000001',
      name: 'Infrastructure',
      code: 'INF',
      level: 'BRANCH',
      parentId: 'd1000000-0000-4000-8000-000000000001',
      _count: { divisionOf: 4, branchOf: 3, unitOf: 2, children: 5 },
    });

    expect(toOrgUnit(entry)).toEqual({
      id: entry.id,
      name: 'Infrastructure',
      code: 'INF',
      isActive: true,
      level: 'BRANCH',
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
      'name',
    ]);
  });

  it.each([
    ['DIVISION', 7],
    ['BRANCH', 3],
    ['UNIT', 1],
  ] as const)('counts the people of a %s at its own level', (level, people) => {
    const entry = record({
      id: 'e',
      name: 'Entry',
      level,
      _count: { divisionOf: 7, branchOf: 3, unitOf: 1, children: 0 },
    });

    expect(toOrgUnit(entry).peopleCount).toBe(people);
  });

  it('a level outside the three is a fault and is not sent', () => {
    expect(() =>
      toOrgUnit(record({ id: 'e', name: 'E', level: 'TEAM' })),
    ).toThrow(new StoredValueFault('org_units.level', 'e'));
  });

  it('selects what it maps', () => {
    expect(Object.keys(ORG_UNIT_COLUMNS).sort()).toEqual(
      [
        '_count',
        'code',
        'externalId',
        'id',
        'isActive',
        'level',
        'name',
        'parentId',
        'updatedAt',
      ].sort(),
    );
  });
});

describe('inListOrder: the list’s one order', () => {
  it('Divisions by name, each followed by its Branches by name, each followed by its Units', () => {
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
