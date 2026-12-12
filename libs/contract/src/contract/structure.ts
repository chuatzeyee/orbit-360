// The structure of an organisation, in its own words: from no levels at all
// to six, each with a name and a plural the super administrator types,
// ordered from the top down. An entry of the organisation list belongs to
// one level and to a parent in the level above; a person holds one entry,
// at any level. Every page writes the organisation's words through
// `structureWords`, the one lookup.

import type { OrgLevelId } from './common';

/** The most levels an organisation may have. */
export const ORG_LEVELS_MAX = 6;
/** The most characters of a level's name. */
export const ORG_LEVEL_NAME_MAX_LENGTH = 30;
/** The most characters of its plural: two more, for the "es" a full name takes. */
export const ORG_LEVEL_PLURAL_MAX_LENGTH = 32;
/**
 * What a level's name may hold: letters and digits of any script, spaces,
 * and `&`, `'`, `/`, `-`; a letter or a digit first.
 */
export const ORG_LEVEL_NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N}\p{M} &'/-]*$/u;

/** One level, as every member of the organisation is sent it. */
export interface OrgLevel {
  readonly id: OrgLevelId;
  /** "Lab". */
  readonly singular: string;
  /** "Labs". */
  readonly plural: string;
}

/**
 * The structure as it travels with the site settings: the levels from the
 * top down, the level written beside a person's name (`null`: none is), and
 * a counter that is 0 until the structure is first decided and rises with
 * every change.
 */
export interface OrgStructure {
  readonly levels: readonly OrgLevel[];
  readonly nameLevelId: OrgLevelId | null;
  readonly editCounter: number;
}

/** An organisation that has decided nothing yet: no levels. */
export const NO_STRUCTURE: OrgStructure = {
  levels: [],
  nameLevelId: null,
  editCounter: 0,
};

/** A level with what it holds, as an administrator is sent it. */
export interface OrgLevelCounted extends OrgLevel {
  /** Entries of this level, active or retired. */
  readonly unitCount: number;
  /** People who hold an entry of this level itself. */
  readonly peopleCount: number;
}

/** The `data` of the three structure routes. */
export interface OrgStructureDetail extends OrgStructure {
  readonly levels: readonly OrgLevelCounted[];
}

/** A level as it is saved: `id` is `null` for a new one. */
export interface OrgLevelDraft {
  readonly id: OrgLevelId | null;
  readonly singular: string;
  readonly plural: string;
}

/**
 * Body of `PUT /organisation/structure`: the whole ordered list. It renames,
 * adds, moves and removes; a level left out goes only if it holds no entry
 * (`ORG_LEVEL_IN_USE` otherwise), and levels that hold entries keep their
 * order (`ORG_LEVEL_FIXED`). A new level above existing entries is refused
 * as `ORG_LEVEL_NEEDS_FILL` unless `fill` is `CARRY`: then each entry above
 * that has entries below gets one of the new level carrying its own name and
 * code, and a new top level gets one entry named after the organisation.
 */
export interface SaveOrgLevelsRequest {
  readonly levels: readonly OrgLevelDraft[];
  /** The place in `levels`, from 0, of the level written beside a name; `null` for none. Left out: as it was, or the top. */
  readonly nameLevel?: number | null;
  readonly fill?: 'CARRY';
  /** The `editCounter` of the structure as it was read. */
  readonly editCounter: number;
}

/**
 * Body of `POST /organisation/structure/levels/{id}/remove`: removes a level
 * with every entry of it. The people of those entries move to the entry
 * above (from the top level: to none) and the entries below move up.
 */
export interface RemoveOrgLevelRequest {
  readonly editCounter: number;
}

/**
 * | No. | Method and address | Who | Body | Answer |
 * | 1 | GET /organisation/structure | HR administrators and above | none | `OrgStructureDetail` |
 * | 2 | PUT /organisation/structure | super administrators | `SaveOrgLevelsRequest` | `OrgStructureDetail` |
 * | 3 | POST /organisation/structure/levels/{id}/remove | super administrators | `RemoveOrgLevelRequest` | `OrgStructureDetail` |
 */
export const ORG_STRUCTURE_ROUTES = {
  structure: '/organisation/structure',
  removeLevel: (id: OrgLevelId) =>
    `/organisation/structure/levels/${id}/remove`,
} as const;

/** Details of `ORG_STRUCTURE_STALE`: the counter as it stands. */
export interface OrgStructureStaleDetails {
  readonly editCounter: number;
}
/** Details of `ORG_LEVEL_TAKEN`: which level of the list sent, and which of its two words. */
export interface OrgLevelTakenDetails {
  readonly index: number;
  readonly field: 'singular' | 'plural';
}
/** Details of `ORG_LEVEL_IN_USE`: the level and how many entries it holds. */
export interface OrgLevelInUseDetails {
  readonly levelId: OrgLevelId;
  readonly unitCount: number;
}
/** Details of `ORG_LEVEL_NEEDS_FILL`: the places of the new levels above entries, and how many entries filling them adds. */
export interface OrgLevelNeedsFillDetails {
  readonly levels: readonly number[];
  readonly unitsToAdd: number;
}
/** Details of `ORG_LEVEL_CLASH`: the names two entries would share under one parent. */
export interface OrgLevelClashDetails {
  readonly names: readonly string[];
}

// ─── Names ──────────────────────────────────────────────────────────────────

/** What is wrong with a level's name as typed, or `null`. */
export type OrgLevelNameProblem = 'REQUIRED' | 'TOO_LONG' | 'NOT_ALLOWED';
export function orgLevelNameProblem(
  value: string,
  most: number = ORG_LEVEL_NAME_MAX_LENGTH,
): OrgLevelNameProblem | null {
  const name = orgLevelSpelt(value);
  if (name === '') return 'REQUIRED';
  if ([...name].length > most) return 'TOO_LONG';
  return ORG_LEVEL_NAME_PATTERN.test(name) ? null : 'NOT_ALLOWED';
}

/** A name as it is kept: trimmed, in the one spelling of a letter with its accent. */
export function orgLevelSpelt(value: string): string {
  return value.trim().normalize('NFC');
}

/**
 * What two names of a level are compared by: one spelling of each character
 * (a letter with its accent, a full-width letter as the plain one), in small
 * letters.
 */
export function orgLevelKey(value: string): string {
  return value.trim().normalize('NFKC').toLowerCase();
}

/**
 * The plural proposed while a name is typed: "Branch" gives "Branches",
 * "Faculty" gives "Faculties", "Lab" gives "Labs". Only a proposal: the
 * organisation may type its own.
 */
export function pluralOf(singular: string): string {
  const name = singular.trim();
  if (name === '') return '';
  if (/[^aeiou]y$/i.test(name)) return `${name.slice(0, -1)}ies`;
  if (/(s|x|z|ch|sh)$/i.test(name)) return `${name}es`;
  return `${name}s`;
}

/** A starting shape the structure step offers. The names are a start, to be typed over. */
export interface StructureShape {
  readonly key: 'NONE' | 'TWO' | 'FOUR';
  readonly levels: readonly Pick<OrgLevel, 'singular' | 'plural'>[];
}
export const STRUCTURE_SHAPES: readonly StructureShape[] = [
  { key: 'NONE', levels: [] },
  {
    key: 'TWO',
    levels: [
      { singular: 'Department', plural: 'Departments' },
      { singular: 'Team', plural: 'Teams' },
    ],
  },
  {
    key: 'FOUR',
    levels: [
      { singular: 'Division', plural: 'Divisions' },
      { singular: 'Department', plural: 'Departments' },
      { singular: 'Team', plural: 'Teams' },
      { singular: 'Unit', plural: 'Units' },
    ],
  },
];

// ─── The one lookup of the organisation's words ─────────────────────────────

/** What the levels are called as a whole. */
export const STRUCTURE_WORD = 'Structure';

/** The word for an entry where the organisation has no level to name it by. */
export const GENERIC_UNIT = { singular: 'Unit', plural: 'Units' } as const;

/**
 * The organisation's own words, wherever a page names a level. A function
 * given no level speaks of the level written beside a name, or of the top
 * level where none is, or generically ("Unit") where there are no levels.
 */
export interface StructureWords {
  /** No levels: no filter, column or field of the organisation is drawn. */
  readonly flat: boolean;
  readonly levels: readonly OrgLevel[];
  /** The level written beside a name, or `null`. */
  readonly nameLevel: OrgLevel | null;
  level(id: OrgLevelId | null | undefined): OrgLevel | null;
  /** From 1 at the top; 0 for a level that is not of the structure. */
  position(id: OrgLevelId | null | undefined): number;
  /** "Lab". */
  one(id?: OrgLevelId | null): string;
  /** "Labs". */
  many(id?: OrgLevelId | null): string;
  /** An entry of whichever level: "Division, Practice area or Lab". */
  any(): string;
  /**
   * The label of the field a person is placed by: the level's word where
   * there is one level, both where there are two, and "Structure" beyond.
   */
  place(): string;
  /** The level under one, or `null` under the last. */
  below(id: OrgLevelId): OrgLevel | null;
  /** The level over one, or `null` over the top. */
  above(id: OrgLevelId): OrgLevel | null;
  /** "Add Lab". */
  add(id?: OrgLevelId | null): string;
  /** "Add Lab to DELIVERY". */
  addTo(id: OrgLevelId, parent: string): string;
  /** "All Labs". */
  all(id?: OrgLevelId | null): string;
  /** "No Lab". */
  none(id?: OrgLevelId | null): string;
  /** "No Labs yet". */
  noneYet(id?: OrgLevelId | null): string;
}

export function structureWords(
  structure: OrgStructure | null | undefined,
): StructureWords {
  const levels = structure?.levels ?? [];
  const level = (id: OrgLevelId | null | undefined): OrgLevel | null =>
    levels.find((entry) => entry.id === id) ?? null;
  const nameLevel = level(structure?.nameLevelId);
  const spoken = (id?: OrgLevelId | null): OrgLevel | null =>
    (id ? level(id) : null) ?? nameLevel ?? levels[0] ?? null;
  const one = (id?: OrgLevelId | null): string =>
    spoken(id)?.singular ?? GENERIC_UNIT.singular;
  const many = (id?: OrgLevelId | null): string =>
    spoken(id)?.plural ?? GENERIC_UNIT.plural;
  const position = (id: OrgLevelId | null | undefined): number =>
    levels.findIndex((entry) => entry.id === id) + 1;
  const any = (): string =>
    levels.length === 0
      ? GENERIC_UNIT.singular
      : new Intl.ListFormat('en-GB', { type: 'disjunction' }).format(
          levels.map(({ singular }) => singular),
        );
  return {
    flat: levels.length === 0,
    levels,
    nameLevel,
    level,
    position,
    one,
    many,
    any,
    place: () => (levels.length > 2 ? STRUCTURE_WORD : any()),
    below: (id) => {
      const at = position(id);
      return at === 0 ? null : (levels[at] ?? null);
    },
    above: (id) => {
      const at = position(id);
      return at < 2 ? null : (levels[at - 2] ?? null);
    },
    add: (id) => `Add ${one(id)}`,
    addTo: (id, parent) => `Add ${one(id)} to ${parent}`,
    all: (id) => `All ${many(id)}`,
    none: (id) => `No ${one(id)}`,
    noneYet: (id) => `No ${many(id)} yet`,
  };
}
