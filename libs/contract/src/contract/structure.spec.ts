import {
  NO_STRUCTURE,
  ORG_LEVELS_MAX,
  STRUCTURE_SHAPES,
  ORG_LEVEL_NAME_MAX_LENGTH,
  ORG_LEVEL_PLURAL_MAX_LENGTH,
  orgLevelKey,
  orgLevelNameProblem,
  pluralOf,
  structureWords,
  type OrgLevel,
  type OrgStructure,
} from './structure';
import type { OrgLevelId } from './common';

const level = (n: number, singular: string, plural: string): OrgLevel => ({
  id: `level-${n}` as OrgLevelId,
  singular,
  plural,
});

const six: OrgStructure = {
  levels: [
    level(1, 'Group', 'Groups'),
    level(2, 'Division', 'Divisions'),
    level(3, 'Practice area', 'Practice areas'),
    level(4, 'Lab', 'Labs'),
    level(5, 'Team', 'Teams'),
    level(6, 'Cell', 'Cells'),
  ],
  nameLevelId: 'level-4' as OrgLevelId,
  editCounter: 3,
};

describe('structureWords', () => {
  it('speaks generically for an organisation with no levels', () => {
    for (const none of [null, undefined, NO_STRUCTURE]) {
      const words = structureWords(none);
      expect(words.flat).toBe(true);
      expect(words.levels).toEqual([]);
      expect(words.nameLevel).toBeNull();
      expect(words.one()).toBe('Unit');
      expect(words.many()).toBe('Units');
      expect(words.all()).toBe('All Units');
      expect(words.none()).toBe('No Unit');
      expect(words.noneYet()).toBe('No Units yet');
      expect(words.level('level-1' as OrgLevelId)).toBeNull();
      expect(words.position('level-1' as OrgLevelId)).toBe(0);
    }
  });

  it('speaks of the one level where there is one', () => {
    const one: OrgStructure = {
      levels: [level(1, 'Faculty', 'Faculties')],
      nameLevelId: null,
      editCounter: 1,
    };
    const words = structureWords(one);
    expect(words.flat).toBe(false);
    expect(words.nameLevel).toBeNull();
    // No level is written beside a name: the top one is spoken of.
    expect(words.one()).toBe('Faculty');
    expect(words.many()).toBe('Faculties');
    expect(words.add()).toBe('Add Faculty');
    expect(words.below('level-1' as OrgLevelId)).toBeNull();
    expect(words.above('level-1' as OrgLevelId)).toBeNull();
  });

  it('speaks of each of six levels in the organisation’s own words', () => {
    const words = structureWords(six);
    expect(words.levels).toHaveLength(ORG_LEVELS_MAX);
    expect(words.nameLevel?.singular).toBe('Lab');
    expect(words.one()).toBe('Lab');
    expect(words.many()).toBe('Labs');
    expect(words.one('level-3' as OrgLevelId)).toBe('Practice area');
    expect(words.many('level-3' as OrgLevelId)).toBe('Practice areas');
    expect(words.position('level-6' as OrgLevelId)).toBe(6);
    expect(words.below('level-3' as OrgLevelId)?.singular).toBe('Lab');
    expect(words.above('level-3' as OrgLevelId)?.singular).toBe('Division');
    expect(words.below('level-6' as OrgLevelId)).toBeNull();
    expect(words.above('level-1' as OrgLevelId)).toBeNull();
    expect(words.add('level-5' as OrgLevelId)).toBe('Add Team');
    expect(words.addTo('level-4' as OrgLevelId, 'DELIVERY')).toBe(
      'Add Lab to DELIVERY',
    );
    expect(words.all('level-2' as OrgLevelId)).toBe('All Divisions');
    expect(words.none('level-2' as OrgLevelId)).toBe('No Division');
    expect(words.noneYet('level-4' as OrgLevelId)).toBe('No Labs yet');
  });

  it('falls back to the level beside a name for a level it does not know', () => {
    const words = structureWords(six);
    expect(words.one('gone' as OrgLevelId)).toBe('Lab');
    expect(words.level('gone' as OrgLevelId)).toBeNull();
  });
});

describe('orgLevelNameProblem', () => {
  it('takes letters and digits of any script, spaces and & \' / -', () => {
    for (const good of [
      'Lab',
      'Practice area',
      'R&D',
      "People's office",
      'Sales/Marketing',
      'Co-op',
      '3rd line',
      '部门',
      'Département',
      'x'.repeat(30),
    ]) {
      expect(orgLevelNameProblem(good)).toBeNull();
    }
  });

  it('says what is wrong with anything else', () => {
    expect(orgLevelNameProblem('   ')).toBe('REQUIRED');
    expect(orgLevelNameProblem('x'.repeat(31))).toBe('TOO_LONG');
    for (const blank of ['\u00a0', '\u2003', '\u3000', '\u2800', '\u0301', '\u{1F680}']) {
      expect(orgLevelNameProblem(blank)).not.toBeNull();
    }
    for (const bad of ['-Lab', '&Co', 'Lab.', 'Lab, Team', 'a<b', 'A_B', 'two\nlines']) {
      expect(orgLevelNameProblem(bad)).toBe('NOT_ALLOWED');
    }
  });
});

describe('a plural', () => {
  it('may be two characters longer than a name, so that a full name has one', () => {
    const full = 'Strategic Business Directorate';
    expect(full).toHaveLength(ORG_LEVEL_NAME_MAX_LENGTH);
    expect(orgLevelNameProblem(full)).toBeNull();
    for (const name of [full, `${full.slice(0, -1)}y`, `${full.slice(0, -1)}x`]) {
      expect(
        orgLevelNameProblem(pluralOf(name), ORG_LEVEL_PLURAL_MAX_LENGTH),
      ).toBeNull();
    }
    expect(
      orgLevelNameProblem('x'.repeat(33), ORG_LEVEL_PLURAL_MAX_LENGTH),
    ).toBe('TOO_LONG');
  });
});

describe('orgLevelKey', () => {
  it('is one for a name however it is spelt', () => {
    expect(orgLevelKey(' Team ')).toBe(orgLevelKey('TEAM'));
    expect(orgLevelKey('Cafe\u0301')).toBe(orgLevelKey('Caf\u00e9'));
    expect(orgLevelKey('\uff34\uff45\uff41\uff4d')).toBe(orgLevelKey('Team'));
    expect(orgLevelKey('Team')).not.toBe(orgLevelKey('Teams'));
  });
});

describe('pluralOf', () => {
  it('proposes a plural', () => {
    expect(pluralOf('Lab')).toBe('Labs');
    expect(pluralOf('Branch')).toBe('Branches');
    expect(pluralOf('Faculty')).toBe('Faculties');
    expect(pluralOf('Bay')).toBe('Bays');
    expect(pluralOf('Class')).toBe('Classes');
    expect(pluralOf('Box')).toBe('Boxes');
    expect(pluralOf('  ')).toBe('');
  });
});

describe('STRUCTURE_SHAPES', () => {
  it('offers none, two levels and four, every name one a level may have', () => {
    expect(STRUCTURE_SHAPES.map((shape) => shape.levels.length)).toEqual([
      0, 2, 4,
    ]);
    for (const shape of STRUCTURE_SHAPES) {
      for (const entry of shape.levels) {
        expect(orgLevelNameProblem(entry.singular)).toBeNull();
        expect(orgLevelNameProblem(entry.plural)).toBeNull();
      }
    }
  });
});

describe('an entry of whichever level', () => {
  const level = (n: number, singular: string) => ({
    id: `level-${n}` as OrgLevelId,
    singular,
    plural: `${singular}s`,
  });

  it("is named by every level's word, and generically where there are none", () => {
    expect(
      structureWords({
        levels: [level(1, 'Division'), level(2, 'Practice area'), level(3, 'Lab')],
        nameLevelId: null,
        editCounter: 1,
      }).any(),
    ).toBe('Division, Practice area or Lab');
    expect(structureWords(null).any()).toBe('Unit');
  });

  it('labels the field a person is placed by in a word or two, however many levels there are', () => {
    const of = (...names: string[]) =>
      structureWords({
        levels: names.map((name, at) => level(at + 1, name)),
        nameLevelId: null,
        editCounter: 1,
      }).place();
    expect(of('Team')).toBe('Team');
    expect(of('Department', 'Team')).toBe('Department or Team');
    expect(of('Division', 'Practice area', 'Lab')).toBe('Structure');
    expect(of('A', 'B', 'C', 'D', 'E', 'F')).toBe('Structure');
    expect(structureWords(null).place()).toBe('Unit');
  });
});

