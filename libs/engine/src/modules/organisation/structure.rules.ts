import {
  ORG_LEVELS_MAX,
  ORG_LEVEL_NAME_MAX_LENGTH,
  ORG_LEVEL_PLURAL_MAX_LENGTH,
  ORG_UNIT_CODE_MAX_LENGTH,
  orgLevelKey,
  orgLevelNameProblem,
  orgLevelSpelt,
  type OrgLevel,
  type OrgLevelClashDetails,
  type OrgLevelId,
  type OrgLevelInUseDetails,
  type OrgLevelNeedsFillDetails,
  type OrgLevelTakenDetails,
  type OrgStructureStaleDetails,
  type SaveOrgLevelsRequest,
} from '@orbit360/contract';

/**
 * The rules of changing an organisation's structure, as the database holds
 * them (migration 0093): the whole ordered list of levels is saved at once,
 * and a level that holds entries is removed by an operation of its own that
 * moves its people and the entries below it up. Pure: it is given what is
 * stored and answers what would be stored, or the refusal. The test-only
 * build stores what it answers.
 */

/** An entry of the organisation list as the rules need it. */
export interface StructureUnit {
  readonly id: string;
  readonly levelId: string;
  readonly parentId: string | null;
  readonly name: string;
  readonly code: string;
  readonly isActive: boolean;
}

/** A person as the rules need them: who they are and the entry they hold. */
export interface StructurePerson {
  readonly id: string;
  readonly unitId: string | null;
}

/** What is stored about the structure of one organisation. */
export interface StoredStructure {
  readonly levels: readonly OrgLevel[];
  readonly nameLevelId: OrgLevelId | null;
  readonly editCounter: number;
  readonly units: readonly StructureUnit[];
  readonly people: readonly StructurePerson[];
}

/** A refusal: its code, its sentence and its details, as the wire carries them. */
export type StructureRefusal =
  | {
      readonly code: 'VALIDATION_FAILED';
      readonly path: string;
      readonly message: string;
    }
  | {
      readonly code: 'ORG_STRUCTURE_STALE';
      readonly message: string;
      readonly details: OrgStructureStaleDetails;
    }
  | {
      readonly code: 'ORG_LEVEL_TAKEN';
      readonly message: string;
      readonly details: OrgLevelTakenDetails;
    }
  | {
      readonly code: 'ORG_LEVEL_IN_USE';
      readonly message: string;
      readonly details: OrgLevelInUseDetails;
    }
  | { readonly code: 'ORG_LEVEL_FIXED'; readonly message: string }
  | {
      readonly code: 'ORG_LEVEL_NEEDS_FILL';
      readonly message: string;
      readonly details: OrgLevelNeedsFillDetails;
    }
  | {
      readonly code: 'ORG_LEVEL_CLASH';
      readonly message: string;
      readonly details: OrgLevelClashDetails;
    }
  | {
      readonly code: 'LIMIT';
      readonly held: number;
      readonly most: number;
      readonly needed: number;
    }
  | { readonly code: 'NOT_FOUND' };

/** What a change did, beside the state it left. */
export interface StructureChange {
  readonly state: StoredStructure;
  /** `false` where the save changed nothing and wrote nothing. */
  readonly changed: boolean;
  readonly levelsAdded: number;
  readonly levelsRemoved: number;
  readonly unitsAdded: number;
  /** People moved to the entry above, on a removal. */
  readonly peopleMoved: number;
  /** Entries moved up under the parent of their parent, on a removal. */
  readonly unitsMoved: number;
  /** The entries that went with a removed level. */
  readonly unitsRemoved: readonly StructureUnit[];
}

export type StructureOutcome =
  | ({ readonly ok: true } & StructureChange)
  | { readonly ok: false; readonly refusal: StructureRefusal };

const refused = (refusal: StructureRefusal): StructureOutcome => ({
  ok: false,
  refusal,
});

const nameRule = (most: number): string =>
  `Use 1 to ${most} letters, digits, spaces, & ' / or -, starting with a letter or a digit.`;
const MOST = {
  singular: ORG_LEVEL_NAME_MAX_LENGTH,
  plural: ORG_LEVEL_PLURAL_MAX_LENGTH,
} as const;

/** The code of an entry made to carry its parent down into a new level: the parent's, with the level's number after it. */
export function carriedCode(code: string, levelNumber: number): string {
  const suffix = `-${levelNumber}`;
  return `${code.slice(0, ORG_UNIT_CODE_MAX_LENGTH - suffix.length)}${suffix}`;
}

/** The first letter or digit of each word, in capitals: the code of an entry made for a new top level. */
export function unitCodeFrom(name: string): string {
  const initials = name
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter((word) => word !== '')
    .map((word) => word[0])
    .join('')
    .toUpperCase()
    .slice(0, 20);
  return initials === '' ? 'ORG' : initials;
}

/** What saving needs beyond the request: the organisation's name, the ceiling of entries, and new identifiers. */
export interface SaveContext {
  readonly organisationName: string;
  readonly unitsMost: number;
  readonly newLevelId: () => OrgLevelId;
  readonly newUnitId: () => string;
}

/** Saves the whole ordered list of levels. See `SaveOrgLevelsRequest`. */
export function saveLevels(
  stored: StoredStructure,
  request: SaveOrgLevelsRequest,
  context: SaveContext,
): StructureOutcome {
  const sent = request.levels;
  if (sent.length > ORG_LEVELS_MAX) {
    return refused({
      code: 'VALIDATION_FAILED',
      path: 'levels',
      message: `An organisation has at most ${ORG_LEVELS_MAX} levels.`,
    });
  }
  const nameLevel = request.nameLevel;
  if (
    nameLevel !== undefined &&
    nameLevel !== null &&
    (!Number.isInteger(nameLevel) || nameLevel < 0 || nameLevel >= sent.length)
  ) {
    return refused({
      code: 'VALIDATION_FAILED',
      path: 'nameLevel',
      message: 'Must be the place of one of the levels sent, from 0.',
    });
  }
  const drafts = sent.map((level) => ({
    id: level.id,
    singular: orgLevelSpelt(level.singular),
    plural: orgLevelSpelt(level.plural),
  }));
  for (const [at, level] of drafts.entries()) {
    for (const field of ['singular', 'plural'] as const) {
      if (orgLevelNameProblem(level[field], MOST[field]) !== null) {
        return refused({
          code: 'VALIDATION_FAILED',
          path: `levels.${at}.${field}`,
          message: nameRule(MOST[field]),
        });
      }
    }
  }
  for (const [at, level] of drafts.entries()) {
    const earlier = drafts.slice(0, at);
    if (level.id !== null && earlier.some(({ id }) => id === level.id)) {
      return refused({
        code: 'VALIDATION_FAILED',
        path: `levels.${at}.id`,
        message: 'A level is sent once.',
      });
    }
    for (const field of ['singular', 'plural'] as const) {
      if (
        earlier.some(
          (other) => orgLevelKey(other[field]) === orgLevelKey(level[field]),
        )
      ) {
        return refused({
          code: 'ORG_LEVEL_TAKEN',
          message:
            field === 'singular'
              ? 'Another level already has that name.'
              : 'Another level already has that plural.',
          details: { index: at, field },
        });
      }
    }
  }
  if (stored.editCounter !== request.editCounter) {
    return refused({
      code: 'ORG_STRUCTURE_STALE',
      message: 'The structure was changed since you opened it.',
      details: { editCounter: stored.editCounter },
    });
  }
  for (const [at, level] of drafts.entries()) {
    if (level.id !== null && !stored.levels.some(({ id }) => id === level.id)) {
      return refused({
        code: 'VALIDATION_FAILED',
        path: `levels.${at}.id`,
        message: 'There is no such level.',
      });
    }
  }
  const holds = (levelId: string | null): boolean =>
    levelId !== null && stored.units.some((unit) => unit.levelId === levelId);
  const keptIds = new Set(drafts.map(({ id }) => id).filter(Boolean));
  const dropped = stored.levels.filter(({ id }) => !keptIds.has(id));
  const inUse = dropped.find(({ id }) => holds(id));
  if (inUse) {
    return refused({
      code: 'ORG_LEVEL_IN_USE',
      message:
        'That level holds entries. Remove the level itself, and say what becomes of them.',
      details: {
        levelId: inUse.id,
        unitCount: stored.units.filter((unit) => unit.levelId === inUse.id)
          .length,
      },
    });
  }
  const heldBefore = stored.levels.map(({ id }) => id).filter(holds);
  const heldAfter = drafts.map(({ id }) => id).filter(holds);
  if (heldBefore.join() !== heldAfter.join()) {
    return refused({
      code: 'ORG_LEVEL_FIXED',
      message:
        'Levels that hold entries keep their order. Only an empty level can be moved.',
    });
  }

  // A level with nothing in it that stands above entries: each entry below
  // needs a parent in it.
  const last = drafts.reduce(
    (found, level, at) => (holds(level.id) ? at : found),
    -1,
  );
  const hasChildren = (unit: StructureUnit, all: readonly StructureUnit[]) =>
    all.some((other) => other.parentId === unit.id);
  const gaps: number[] = [];
  let needed = 0;
  let step = 0;
  for (let at = 0; at < last; at += 1) {
    if (holds(drafts[at].id)) {
      continue;
    }
    gaps.push(at);
    if (at === 0) {
      step = 1;
    } else if (holds(drafts[at - 1].id)) {
      step = stored.units.filter(
        (unit) =>
          unit.levelId === drafts[at - 1].id && hasChildren(unit, stored.units),
      ).length;
    }
    needed += step;
  }
  if (gaps.length > 0) {
    if (request.fill !== 'CARRY') {
      return refused({
        code: 'ORG_LEVEL_NEEDS_FILL',
        message:
          'A new level above existing entries needs an entry for each of them to sit in.',
        details: { levels: gaps, unitsToAdd: needed },
      });
    }
    if (stored.units.length + needed > context.unitsMost) {
      return refused({
        code: 'LIMIT',
        held: stored.units.length,
        most: context.unitsMost,
        needed,
      });
    }
  }

  // The change.
  const levels: OrgLevel[] = drafts.map((level) => ({
    id: level.id ?? context.newLevelId(),
    singular: level.singular,
    plural: level.plural,
  }));
  let units: StructureUnit[] = [...stored.units];
  let unitsAdded = 0;
  for (const at of gaps) {
    const levelId = levels[at].id;
    if (at === 0) {
      const top: StructureUnit = {
        id: context.newUnitId(),
        levelId,
        parentId: null,
        name: context.organisationName.slice(0, 100),
        code: unitCodeFrom(context.organisationName),
        isActive: true,
      };
      units = [
        ...units.map((unit) =>
          unit.parentId === null ? { ...unit, parentId: top.id } : unit,
        ),
        top,
      ];
      unitsAdded += 1;
      continue;
    }
    const parents = units.filter(
      (unit) => unit.levelId === levels[at - 1].id && hasChildren(unit, units),
    );
    for (const parent of parents) {
      const carried: StructureUnit = {
        id: context.newUnitId(),
        levelId,
        parentId: parent.id,
        name: parent.name,
        code: carriedCode(parent.code, at + 1),
        isActive: parent.isActive,
      };
      units = [
        ...units.map((unit) =>
          unit.parentId === parent.id
            ? { ...unit, parentId: carried.id }
            : unit,
        ),
        carried,
      ];
      unitsAdded += 1;
    }
  }

  // The level written beside a name: the one chosen; left out, the one it
  // was while that still exists, and otherwise the top.
  const stillThere =
    stored.nameLevelId !== null && keptIds.has(stored.nameLevelId)
      ? stored.nameLevelId
      : null;
  const nameLevelId: OrgLevelId | null =
    nameLevel !== undefined
      ? nameLevel === null
        ? null
        : levels[nameLevel].id
      : (stillThere ??
        (stored.editCounter === 0 || stored.nameLevelId !== null
          ? (levels[0]?.id ?? null)
          : null));

  const same =
    nameLevelId === stored.nameLevelId &&
    levels.length === stored.levels.length &&
    levels.every(
      (level, at) =>
        level.id === stored.levels[at].id &&
        level.singular === stored.levels[at].singular &&
        level.plural === stored.levels[at].plural,
    );
  const changed = !(same && stored.editCounter > 0);
  return {
    ok: true,
    state: {
      levels,
      nameLevelId,
      editCounter: stored.editCounter + (changed ? 1 : 0),
      units,
      people: stored.people,
    },
    changed,
    levelsAdded: drafts.filter(({ id }) => id === null).length,
    levelsRemoved: dropped.length,
    unitsAdded,
    peopleMoved: 0,
    unitsMoved: 0,
    unitsRemoved: [],
  };
}

/**
 * Removes a level and every entry of it. The people of those entries move
 * to the entry above (from the top level: to none); the entries below move
 * up under the parent of their parent. Refused whole where two of them would
 * share a name under one parent.
 */
export function removeLevel(
  stored: StoredStructure,
  levelId: string,
  editCounter: number,
): StructureOutcome {
  if (stored.editCounter !== editCounter) {
    return refused({
      code: 'ORG_STRUCTURE_STALE',
      message: 'The structure was changed since you opened it.',
      details: { editCounter: stored.editCounter },
    });
  }
  const at = stored.levels.findIndex(({ id }) => id === levelId);
  if (at < 0) {
    return refused({ code: 'NOT_FOUND' });
  }
  const going = stored.units.filter((unit) => unit.levelId === levelId);
  const parentOf = new Map(going.map((unit) => [unit.id, unit.parentId]));
  const below = stored.units.filter(
    (unit) => unit.parentId !== null && parentOf.has(unit.parentId),
  );
  const arriving = new Map<string, string>();
  const clashes = new Set<string>();
  for (const unit of below) {
    const key = `${parentOf.get(unit.parentId as string) ?? ''}|${unit.name.toLocaleLowerCase()}`;
    const first = arriving.get(key);
    if (first !== undefined) {
      clashes.add(first < unit.name ? first : unit.name);
    } else {
      arriving.set(key, unit.name);
    }
  }
  if (clashes.size > 0) {
    return refused({
      code: 'ORG_LEVEL_CLASH',
      message:
        'Entries below this level would share a name once they move up. Rename one of each first.',
      details: { names: [...clashes].sort() },
    });
  }
  const moved = stored.people.filter(
    (person) => person.unitId !== null && parentOf.has(person.unitId),
  );
  const levels = stored.levels.filter(({ id }) => id !== levelId);
  const nameLevelId =
    stored.nameLevelId === levelId
      ? (stored.levels[at - 1]?.id ?? stored.levels[at + 1]?.id ?? null)
      : stored.nameLevelId;
  return {
    ok: true,
    state: {
      levels,
      nameLevelId,
      editCounter: stored.editCounter + 1,
      units: stored.units
        .filter((unit) => unit.levelId !== levelId)
        .map((unit) =>
          unit.parentId !== null && parentOf.has(unit.parentId)
            ? { ...unit, parentId: parentOf.get(unit.parentId) ?? null }
            : unit,
        ),
      people: stored.people.map((person) =>
        person.unitId !== null && parentOf.has(person.unitId)
          ? { ...person, unitId: parentOf.get(person.unitId) ?? null }
          : person,
      ),
    },
    changed: true,
    levelsAdded: 0,
    levelsRemoved: 1,
    unitsAdded: 0,
    peopleMoved: moved.length,
    unitsMoved: below.length,
    unitsRemoved: going,
  };
}

/** How many entries, and how many people holding one of them, each level has. */
export function levelCounts(
  stored: Pick<StoredStructure, 'levels' | 'units' | 'people'>,
): ReadonlyMap<string, { unitCount: number; peopleCount: number }> {
  const levelOf = new Map(stored.units.map((unit) => [unit.id, unit.levelId]));
  return new Map(
    stored.levels.map((level) => [
      level.id,
      {
        unitCount: stored.units.filter((unit) => unit.levelId === level.id)
          .length,
        peopleCount: stored.people.filter(
          (person) =>
            person.unitId !== null && levelOf.get(person.unitId) === level.id,
        ).length,
      },
    ]),
  );
}
