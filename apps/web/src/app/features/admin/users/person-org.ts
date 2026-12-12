import type { OrgUnitId, OrgUnitPlace, OrgUnitRef } from '@orbit360/contract';
import { NONE } from './people-words';

// A person's place in the organisation as the form offers it: one entry of
// the organisation list, at any level, chosen from the whole list. Pure
// functions. The active entries are offered, each by its path from the top
// down, and the person's own retired entry where they still hold it, marked
// as retired; a retired entry is never offered to anyone else.

/** One option of the choice. */
export interface OrgChoice {
  readonly id: OrgUnitId;
  /** "Product / Platform / Core". */
  readonly label: string;
}

const SEPARATOR = ' / ';

/** The names from the top down to an entry, by the list it is in. */
export function pathWord(
  unit: Pick<OrgUnitPlace, 'id' | 'name' | 'parentId'>,
  units: readonly OrgUnitPlace[],
): string {
  const names: string[] = [];
  let at: Pick<OrgUnitPlace, 'id' | 'name' | 'parentId'> | undefined = unit;
  // Six levels at most; the bound keeps a list that goes round from looping.
  for (let depth = 0; at !== undefined && depth < 6; depth += 1) {
    names.unshift(at.name);
    const parentId: OrgUnitId | null = at.parentId;
    at = parentId === null ? undefined : units.find(({ id }) => id === parentId);
  }
  return names.join(SEPARATOR);
}

const marked = (label: string, isActive: boolean): string =>
  isActive ? label : `${label} (${NONE.retired})`;

/**
 * The entries a person may be given, in the order of the list. `held` is the
 * person's recorded place, from the top down: its last entry is offered even
 * retired. Where the list could not be read, the recorded entry alone is
 * offered, so that it can be kept.
 */
export function unitChoices(
  units: readonly OrgUnitPlace[],
  held: readonly OrgUnitRef[],
): readonly OrgChoice[] {
  const own = held.at(-1) ?? null;
  const offered = units
    .filter((unit) => unit.isActive || unit.id === own?.id)
    .map((unit) => ({
      id: unit.id,
      label: marked(pathWord(unit, units), unit.isActive),
    }));
  const missing =
    own && !units.some((unit) => unit.id === own.id)
      ? [
          {
            id: own.id,
            label: marked(
              held.map(({ name }) => name).join(SEPARATOR),
              own.isActive,
            ),
          },
        ]
      : [];
  return [...offered, ...missing];
}

/** The entry a person holds, as the form opens on it. */
export function unitIdOf(held: readonly OrgUnitRef[]): OrgUnitId | null {
  return held.at(-1)?.id ?? null;
}
