import type {
  OrgUnitLevel,
  PersonOrgNotValidDetails,
} from '@orbit360/contract';

/**
 * A person's place in the organisation: a Division, a Branch within it and a
 * Unit within that, each from the organisation list. The rules:
 *
 * - a lower level is never held without the higher;
 * - each entry is of its own level, the Branch's parent is the Division and
 *   the Unit's parent the Branch;
 * - a retired entry is refused as a new choice, and kept where the person
 *   already holds it.
 *
 * Pure: the caller reads the entries the place names. The person form and
 * the creation of an account both use it.
 */

type PlaceField = PersonOrgNotValidDetails['field'];

/** The three identifiers of a place; `null` where a level is not held. */
export interface PlaceIds {
  readonly divisionId: string | null;
  readonly branchId: string | null;
  readonly unitId: string | null;
}

export const NO_PLACE: PlaceIds = {
  divisionId: null,
  branchId: null,
  unitId: null,
};

/** An entry as the rules need it. */
export interface PlaceEntry {
  readonly id: string;
  readonly name: string;
  readonly code: string;
  readonly isActive: boolean;
  readonly level: string;
  readonly parentId: string | null;
}

/** The levels from the top, each with its field and the field of its parent. */
const LEVELS: ReadonlyArray<{
  readonly field: PlaceField;
  readonly level: OrgUnitLevel;
  readonly parentField: PlaceField | null;
  readonly name: string;
}> = [
  {
    field: 'divisionId',
    level: 'DIVISION',
    parentField: null,
    name: 'Division',
  },
  {
    field: 'branchId',
    level: 'BRANCH',
    parentField: 'divisionId',
    name: 'Branch',
  },
  { field: 'unitId', level: 'UNIT', parentField: 'branchId', name: 'Unit' },
];

/** What is wrong with a place: the field at fault, in the order of the levels. */
export interface PlaceFault {
  readonly field: PlaceField;
  readonly message: string;
}

/**
 * Judges `wanted` against the entries it names, by identifier. `held` is the
 * place the person has now: an entry they already hold may stay though
 * retired. Answers the first fault from the top, or `null`.
 */
export function judgePlace(
  wanted: PlaceIds,
  entryOf: (id: string) => PlaceEntry | undefined,
  held: PlaceIds = NO_PLACE,
): PlaceFault | null {
  for (const { field, level, parentField, name } of LEVELS) {
    const id = wanted[field];
    if (id === null) {
      continue;
    }
    const above = LEVELS.find((each) => each.field === parentField)?.name;
    const parentId = parentField === null ? null : wanted[parentField];
    if (parentField !== null && parentId === null) {
      return { field, message: `Choose a ${above} first.` };
    }
    const entry = entryOf(id);
    if (entry === undefined || entry.level !== level) {
      return { field, message: `Choose a ${name} from the organisation list.` };
    }
    if (parentId !== null && entry.parentId !== parentId) {
      return { field, message: `That ${name} is not in the ${above} chosen.` };
    }
    if (!entry.isActive && held[field] !== id) {
      return { field, message: `That ${name} is retired.` };
    }
  }
  return null;
}
