import type {
  OrgUnit,
  OrgUnitId,
  OrgUnitLevel,
  OrgUnitRef,
} from '@orbit360/contract';
import { orgUnitWord } from './people-words';

// The three choices of a person's place in the organisation: a Division, a Branch within it and a Unit within that. Pure
// functions. A choice offers the active entries under the level chosen above it, and
// the person's own retired entry where they still hold it, marked as retired; a
// retired entry is never offered to anyone else.

/** A person's place as the form holds it: each level an entry, or none. */
export interface Place {
  readonly divisionId: OrgUnitId | null;
  readonly branchId: OrgUnitId | null;
  readonly unitId: OrgUnitId | null;
}

export const NO_PLACE: Place = {
  divisionId: null,
  branchId: null,
  unitId: null,
};

/** One option of a choice. */
export interface OrgChoice {
  readonly id: OrgUnitId;
  readonly label: string;
}

/** The place a person holds, as the server sent it. */
export interface HeldPlace {
  readonly division: OrgUnitRef | null;
  readonly branch: OrgUnitRef | null;
  readonly unit: OrgUnitRef | null;
}

const asChoice = (unit: OrgUnitRef): OrgChoice => ({
  id: unit.id,
  label: orgUnitWord(unit),
});

/**
 * The options at one level, under the entry chosen at the level above (none for a
 * Division). `held` is the person's recorded entry at this level: offered, even
 * retired, while the level above is still the one it sits in. Where the list could
 * not be read, the recorded entry alone is offered, so that it can be kept.
 */
function choicesAt(
  units: readonly OrgUnit[],
  level: OrgUnitLevel,
  parentId: OrgUnitId | null,
  held: OrgUnitRef | null,
): readonly OrgChoice[] {
  const offered = units.filter(
    (unit) =>
      unit.level === level &&
      unit.parentId === parentId &&
      (unit.isActive || unit.id === held?.id),
  );
  const missing =
    held && !units.some((unit) => unit.id === held.id) ? [held] : [];
  return [...offered, ...missing].map(asChoice);
}

/** The three choices for a place being entered, given the person's recorded place. */
export function placeChoices(
  units: readonly OrgUnit[],
  place: Place,
  held: HeldPlace,
): {
  readonly divisions: readonly OrgChoice[];
  readonly branches: readonly OrgChoice[];
  readonly units: readonly OrgChoice[];
} {
  const sameDivision =
    place.divisionId !== null && place.divisionId === held.division?.id;
  const sameBranch =
    sameDivision &&
    place.branchId !== null &&
    place.branchId === held.branch?.id;
  return {
    divisions: choicesAt(units, 'DIVISION', null, held.division),
    branches:
      place.divisionId === null
        ? []
        : choicesAt(
            units,
            'BRANCH',
            place.divisionId,
            sameDivision ? held.branch : null,
          ),
    units:
      place.branchId === null
        ? []
        : choicesAt(
            units,
            'UNIT',
            place.branchId,
            sameBranch ? held.unit : null,
          ),
  };
}

/** A level chosen afresh: the levels below it are cleared. */
export function choose(
  place: Place,
  level: keyof Place,
  id: OrgUnitId | null,
): Place {
  switch (level) {
    case 'divisionId':
      return id === place.divisionId
        ? place
        : { divisionId: id, branchId: null, unitId: null };
    case 'branchId':
      return id === place.branchId
        ? place
        : { ...place, branchId: id, unitId: null };
    case 'unitId':
      return { ...place, unitId: id };
  }
}

/** The place a person holds, as the form opens on it. */
export function placeOf(held: HeldPlace): Place {
  return {
    divisionId: held.division?.id ?? null,
    branchId: held.branch?.id ?? null,
    unitId: held.unit?.id ?? null,
  };
}

/** Whether two places are the same. */
export function samePlace(a: Place, b: Place): boolean {
  return (
    a.divisionId === b.divisionId &&
    a.branchId === b.branchId &&
    a.unitId === b.unitId
  );
}
