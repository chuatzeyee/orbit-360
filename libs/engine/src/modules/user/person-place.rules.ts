import type { PersonOrgNotValidDetails } from '@orbit360/contract';

/**
 * A person's place in the organisation: one entry of the organisation list,
 * at any level of the organisation's own structure, or none. The entries
 * above it are read from the list, never stored with the person. The rules:
 *
 * - the entry is one of the list;
 * - a retired entry is refused as a new choice, and kept where the person
 *   already holds it.
 *
 * Pure: the caller reads the entries. The person form, the creation of an
 * account and every page that names a person's place use it.
 */

type PlaceField = PersonOrgNotValidDetails['field'];

/** An entry as the rules need it. */
export interface PlaceEntry {
  readonly id: string;
  readonly name: string;
  readonly code: string;
  readonly isActive: boolean;
  readonly levelId: string;
  readonly parentId: string | null;
}

/** What is wrong with a place: the field at fault. */
export interface PlaceFault {
  readonly field: PlaceField;
  readonly message: string;
}

/** The most entries a path can hold: one a level. A guard against a list that goes round. */
const DEPTH_MOST = 6;

/**
 * Judges the entry `wanted` (by identifier, `null` for none). `held` is the
 * entry the person holds now: it may stay though retired. `levelName` words
 * the refusal in the organisation's own word for the entry's level.
 */
export function judgePlace<Entry extends PlaceEntry>(
  wanted: string | null,
  entryOf: (id: string) => Entry | undefined,
  held: string | null = null,
  levelName: (levelId: string) => string = () => 'entry',
): PlaceFault | null {
  if (wanted === null) {
    return null;
  }
  const entry = entryOf(wanted);
  if (entry === undefined) {
    return {
      field: 'unitId',
      message: 'Choose an entry from the organisation list.',
    };
  }
  if (!entry.isActive && held !== wanted) {
    return {
      field: 'unitId',
      message: `That ${levelName(entry.levelId)} is retired.`,
    };
  }
  return null;
}

/** The entry and every entry above it, from the top down. Empty for no entry. */
export function pathOf<Entry extends PlaceEntry>(
  id: string | null,
  entryOf: (id: string) => Entry | undefined,
): Entry[] {
  const path: Entry[] = [];
  let entry = id === null ? undefined : entryOf(id);
  while (entry !== undefined && path.length < DEPTH_MOST) {
    path.unshift(entry);
    entry = entry.parentId === null ? undefined : entryOf(entry.parentId);
  }
  return path;
}

/**
 * The entry written beside the name of somebody who holds `id`: the one
 * above them at the level the organisation chose; their own where they sit
 * above that level; none where the organisation writes none.
 */
export function nameUnitOf<Entry extends PlaceEntry>(
  id: string | null,
  entryOf: (id: string) => Entry | undefined,
  nameLevelId: string | null,
): Entry | null {
  if (id === null || nameLevelId === null) {
    return null;
  }
  const path = pathOf(id, entryOf);
  return (
    path.find((entry) => entry.levelId === nameLevelId) ??
    path[path.length - 1] ??
    null
  );
}

/** The identifiers of an entry and of every entry below it. */
export function treeOf(
  id: string,
  entries: readonly Pick<PlaceEntry, 'id' | 'parentId'>[],
): ReadonlySet<string> {
  const found = new Set<string>([id]);
  for (let depth = 0; depth < DEPTH_MOST; depth += 1) {
    for (const entry of entries) {
      if (entry.parentId !== null && found.has(entry.parentId)) {
        found.add(entry.id);
      }
    }
  }
  return found;
}
