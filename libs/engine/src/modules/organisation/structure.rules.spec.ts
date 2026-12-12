import type { OrgLevelId } from '@orbit360/contract';
import {
  levelCounts,
  removeLevel,
  saveLevels,
  unitCodeFrom,
  type SaveContext,
  type StoredStructure,
  type StructureOutcome,
} from './structure.rules';

const id = (text: string) => text as OrgLevelId;

function context(most = 50): SaveContext {
  let made = 0;
  return {
    organisationName: 'Larkfield Works',
    unitsMost: most,
    newLevelId: () => id(`new-level-${(made += 1)}`),
    newUnitId: () => `new-unit-${(made += 1)}`,
  };
}

const FLAT: StoredStructure = {
  levels: [],
  nameLevelId: null,
  editCounter: 0,
  units: [],
  people: [],
};

/** Department over Team: two Departments, Delivery with two Teams, one person in each kind. */
const TWO: StoredStructure = {
  levels: [
    { id: id('dep'), singular: 'Department', plural: 'Departments' },
    { id: id('team'), singular: 'Team', plural: 'Teams' },
  ],
  nameLevelId: id('dep'),
  editCounter: 3,
  units: [
    {
      id: 'delivery',
      levelId: 'dep',
      parentId: null,
      name: 'Delivery',
      code: 'DEL',
      isActive: true,
    },
    {
      id: 'people',
      levelId: 'dep',
      parentId: null,
      name: 'People',
      code: 'PPL',
      isActive: true,
    },
    {
      id: 'north',
      levelId: 'team',
      parentId: 'delivery',
      name: 'North',
      code: 'N',
      isActive: true,
    },
    {
      id: 'south',
      levelId: 'team',
      parentId: 'delivery',
      name: 'South',
      code: 'S',
      isActive: false,
    },
  ],
  people: [
    { id: 'p1', unitId: 'north' },
    { id: 'p2', unitId: 'delivery' },
    { id: 'p3', unitId: null },
  ],
};

const draft = (
  singular: string,
  plural = `${singular}s`,
  levelId: string | null = null,
) => ({
  id: levelId === null ? null : id(levelId),
  singular,
  plural,
});

const held = [
  draft('Department', 'Departments', 'dep'),
  draft('Team', 'Teams', 'team'),
];

function done(outcome: StructureOutcome) {
  if (!outcome.ok) {
    throw new Error(`refused: ${JSON.stringify(outcome.refusal)}`);
  }
  return outcome;
}

function refusal(outcome: StructureOutcome) {
  if (outcome.ok) {
    throw new Error('not refused');
  }
  return outcome.refusal;
}

describe('saving the levels of an organisation', () => {
  it('an organisation that decides on none is flat, and decided', () => {
    const saved = done(
      saveLevels(FLAT, { levels: [], editCounter: 0 }, context()),
    );

    expect(saved.state.levels).toEqual([]);
    expect(saved.state.nameLevelId).toBeNull();
    expect(saved.state.editCounter).toBe(1);
  });

  it('takes up to six, in the order sent, the top one written beside a name', () => {
    const six = [
      'Group',
      'Division',
      'Department',
      'Section',
      'Team',
      'Cell',
    ].map((word) => draft(word));
    const saved = done(
      saveLevels(FLAT, { levels: six, editCounter: 0 }, context()),
    );

    expect(saved.state.levels.map(({ singular }) => singular)).toEqual(
      six.map(({ singular }) => singular),
    );
    expect(saved.state.nameLevelId).toBe(saved.state.levels[0].id);
    expect(saved.levelsAdded).toBe(6);
  });

  it('refuses a seventh', () => {
    const seven = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((word) =>
      draft(word),
    );

    expect(
      refusal(saveLevels(FLAT, { levels: seven, editCounter: 0 }, context())),
    ).toMatchObject({
      code: 'VALIDATION_FAILED',
      path: 'levels',
    });
  });

  it('refuses a name that is not one, and two levels that share a word whatever the case', () => {
    expect(
      refusal(
        saveLevels(FLAT, { levels: [draft('  ')], editCounter: 0 }, context()),
      ),
    ).toMatchObject({
      code: 'VALIDATION_FAILED',
      path: 'levels.0.singular',
    });
    expect(
      refusal(
        saveLevels(
          FLAT,
          { levels: [draft('Team'), draft('team', 'Squads')], editCounter: 0 },
          context(),
        ),
      ),
    ).toMatchObject({
      code: 'ORG_LEVEL_TAKEN',
      details: { index: 1, field: 'singular' },
    });
  });

  it('takes a plural two characters longer than a name, and no longer', () => {
    const full = 'Strategic Business Directorate';
    expect(
      done(
        saveLevels(
          FLAT,
          { levels: [draft(full, `${full}s`)], editCounter: 0 },
          context(),
        ),
      ).state.levels[0].plural,
    ).toBe(`${full}s`);
    expect(
      refusal(
        saveLevels(
          FLAT,
          { levels: [draft('Lab', 'x'.repeat(33))], editCounter: 0 },
          context(),
        ),
      ),
    ).toMatchObject({ code: 'VALIDATION_FAILED', path: 'levels.0.plural' });
  });

  it('keeps one spelling of a name, and takes two spellings of it for one name', () => {
    expect(
      done(
        saveLevels(
          FLAT,
          { levels: [draft('Cafe\u0301', 'Cafe\u0301s')], editCounter: 0 },
          context(),
        ),
      ).state.levels[0].singular,
    ).toBe('Caf\u00e9');
    expect(
      refusal(
        saveLevels(
          FLAT,
          {
            levels: [draft('Caf\u00e9', 'Cafes'), draft('CAFE\u0301', 'Others')],
            editCounter: 0,
          },
          context(),
        ),
      ),
    ).toMatchObject({
      code: 'ORG_LEVEL_TAKEN',
      details: { index: 1, field: 'singular' },
    });
  });

  it('refuses a save made from a structure that has since changed', () => {
    expect(
      refusal(saveLevels(TWO, { levels: held, editCounter: 2 }, context())),
    ).toMatchObject({
      code: 'ORG_STRUCTURE_STALE',
      details: { editCounter: 3 },
    });
  });

  it('renames a level in place and leaves every entry where it was', () => {
    const saved = done(
      saveLevels(
        TWO,
        {
          levels: [draft('Function', 'Functions', 'dep'), held[1]],
          editCounter: 3,
        },
        context(),
      ),
    );

    expect(saved.state.levels[0]).toEqual({
      id: 'dep',
      singular: 'Function',
      plural: 'Functions',
    });
    expect(saved.state.units).toEqual(TWO.units);
    expect(saved.state.editCounter).toBe(4);
  });

  it('a save that changes nothing writes nothing', () => {
    const saved = done(
      saveLevels(TWO, { levels: held, editCounter: 3 }, context()),
    );

    expect(saved.changed).toBe(false);
    expect(saved.state.editCounter).toBe(3);
  });

  it('does not drop a level that holds entries, nor swap two that do', () => {
    expect(
      refusal(
        saveLevels(TWO, { levels: [held[0]], editCounter: 3 }, context()),
      ),
    ).toMatchObject({
      code: 'ORG_LEVEL_IN_USE',
      details: { levelId: 'team', unitCount: 2 },
    });
    expect(
      refusal(
        saveLevels(
          TWO,
          { levels: [held[1], held[0]], editCounter: 3 },
          context(),
        ),
      ),
    ).toMatchObject({
      code: 'ORG_LEVEL_FIXED',
    });
  });

  it('a new level between two that hold entries asks first, then carries each parent down', () => {
    const levels = [held[0], draft('Section'), held[1]];

    expect(
      refusal(saveLevels(TWO, { levels, editCounter: 3 }, context())),
    ).toMatchObject({
      code: 'ORG_LEVEL_NEEDS_FILL',
      details: { levels: [1], unitsToAdd: 1 },
    });

    const saved = done(
      saveLevels(TWO, { levels, editCounter: 3, fill: 'CARRY' }, context()),
    );
    const section = saved.state.units.find(
      (unit) => unit.levelId === saved.state.levels[1].id,
    );

    expect(saved.unitsAdded).toBe(1);
    expect(section).toMatchObject({
      parentId: 'delivery',
      name: 'Delivery',
      // Its parent's code with the level's number after it: a code still names one entry.
      code: 'DEL-2',
    });
    expect(
      saved.state.units
        .filter((unit) => unit.parentId === section?.id)
        .map(({ id }) => id),
    ).toEqual(['north', 'south']);
  });

  it('a new top level is one entry named for the organisation, over every entry that was at the top', () => {
    const saved = done(
      saveLevels(
        TWO,
        { levels: [draft('Group'), ...held], editCounter: 3, fill: 'CARRY' },
        context(),
      ),
    );
    const top = saved.state.units.find((unit) => unit.parentId === null);

    expect(top).toMatchObject({ name: 'Larkfield Works', code: 'LW' });
    expect(
      saved.state.units
        .filter((unit) => unit.parentId === top?.id)
        .map(({ id }) => id),
    ).toEqual(['delivery', 'people']);
    expect(saved.state.nameLevelId).toBe('dep');
  });

  it('carrying is held to the ceiling of entries', () => {
    expect(
      refusal(
        saveLevels(
          TWO,
          { levels: [draft('Group'), ...held], editCounter: 3, fill: 'CARRY' },
          context(4),
        ),
      ),
    ).toEqual({ code: 'LIMIT', held: 4, most: 4, needed: 1 });
  });

  it('the level written beside a name is the one chosen, or none', () => {
    expect(
      done(
        saveLevels(
          TWO,
          { levels: held, editCounter: 3, nameLevel: 1 },
          context(),
        ),
      ).state.nameLevelId,
    ).toBe('team');
    expect(
      done(
        saveLevels(
          TWO,
          { levels: held, editCounter: 3, nameLevel: null },
          context(),
        ),
      ).state.nameLevelId,
    ).toBeNull();
    expect(
      refusal(
        saveLevels(
          TWO,
          { levels: held, editCounter: 3, nameLevel: 2 },
          context(),
        ),
      ),
    ).toMatchObject({
      path: 'nameLevel',
    });
  });
});

describe('removing a level that holds entries', () => {
  it('its entries go, their people move to the entry above', () => {
    const removed = done(removeLevel(TWO, 'team', 3));

    expect(removed.unitsRemoved.map(({ id }) => id)).toEqual([
      'north',
      'south',
    ]);
    expect(removed.peopleMoved).toBe(1);
    expect(removed.state.people).toEqual([
      { id: 'p1', unitId: 'delivery' },
      { id: 'p2', unitId: 'delivery' },
      { id: 'p3', unitId: null },
    ]);
    expect(removed.state.levels.map(({ id }) => id)).toEqual(['dep']);
    expect(removed.state.editCounter).toBe(4);
  });

  it('from the top, the entries below become the top and the people of the top hold none', () => {
    const removed = done(removeLevel(TWO, 'dep', 3));

    expect(
      removed.state.units.map(({ id, parentId }) => [id, parentId]),
    ).toEqual([
      ['north', null],
      ['south', null],
    ]);
    expect(removed.unitsMoved).toBe(2);
    expect(removed.state.people[1]).toEqual({ id: 'p2', unitId: null });
    expect(removed.state.nameLevelId).toBe('team');
  });

  it('is refused whole where two entries would share a name under one parent', () => {
    const clash: StoredStructure = {
      ...TWO,
      units: [
        ...TWO.units,
        {
          id: 'north2',
          levelId: 'team',
          parentId: 'people',
          name: 'north',
          code: 'N2',
          isActive: true,
        },
      ],
    };

    expect(refusal(removeLevel(clash, 'dep', 3))).toMatchObject({
      code: 'ORG_LEVEL_CLASH',
    });
  });

  it('is refused from a stale structure, and for a level that is not there', () => {
    expect(refusal(removeLevel(TWO, 'team', 1)).code).toBe(
      'ORG_STRUCTURE_STALE',
    );
    expect(refusal(removeLevel(TWO, 'nowhere', 3)).code).toBe('NOT_FOUND');
  });
});

describe('what a level holds', () => {
  it('counts its entries and the people who hold one of them', () => {
    expect(levelCounts(TWO).get('dep')).toEqual({
      unitCount: 2,
      peopleCount: 1,
    });
    expect(levelCounts(TWO).get('team')).toEqual({
      unitCount: 2,
      peopleCount: 1,
    });
  });

  it('a code is the initials of a name', () => {
    expect(unitCodeFrom('Larkfield Works')).toBe('LW');
    expect(unitCodeFrom('***')).toBe('ORG');
  });
});
