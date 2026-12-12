import {
  toIsoDateTime,
  type OrgLevelId,
  type OrgUnit,
  type OrgUnitId,
  type OrgUnitRef,
} from '@orbit360/contract';

/**
 * Every entry of the organisation list this API answers with is built here,
 * field by field: as a person's place (`OrgUnitRef`), wherever a
 * person is named or read, and in full (`OrgUnit`), for the administrators'
 * list.
 */

/** The columns an entry is read with where it names a person's place. */
export const ORG_UNIT_REF_COLUMNS = {
  id: true,
  name: true,
  code: true,
  isActive: true,
  levelId: true,
} as const;

/** An entry as `ORG_UNIT_REF_COLUMNS` selects it. */
export interface OrgUnitRefRecord {
  readonly id: string;
  readonly name: string;
  readonly code: string;
  readonly isActive: boolean;
  readonly levelId: string;
}

export function toOrgUnitRef(record: OrgUnitRefRecord): OrgUnitRef {
  return {
    id: record.id as OrgUnitId,
    name: record.name,
    code: record.code,
    isActive: record.isActive,
    levelId: record.levelId as OrgLevelId,
  };
}

/** The columns `toOrgUnit` needs: the entry, and how many people and entries use it. */
export const ORG_UNIT_COLUMNS = {
  ...ORG_UNIT_REF_COLUMNS,
  parentId: true,
  externalId: true,
  updatedAt: true,
  _count: {
    select: {
      people: true,
      children: true,
    },
  },
} as const;

/** An entry as `ORG_UNIT_COLUMNS` selects it. */
export interface OrgUnitRecord extends OrgUnitRefRecord {
  readonly parentId: string | null;
  readonly externalId: string | null;
  readonly updatedAt: Date;
  readonly _count: {
    /** The people who hold the entry or one below it, active or not. */
    readonly people: number;
    readonly children: number;
  };
}

export function toOrgUnit(record: OrgUnitRecord): OrgUnit {
  return {
    ...toOrgUnitRef(record),
    parentId: record.parentId as OrgUnitId | null,
    externalId: record.externalId,
    peopleCount: record._count.people,
    childCount: record._count.children,
    updatedAt: toIsoDateTime(record.updatedAt),
  };
}

/**
 * The list in its one order: the entries of the top level by name, each
 * followed by what is inside it, by name, and so on down. `entries`
 * come already in order of name (the database's collation); this only
 * places each beneath its parent. An entry whose parent is not among them
 * is a fault in the data and is left out.
 */
export function inListOrder<
  Entry extends { id: string; parentId: string | null },
>(entries: readonly Entry[]): Entry[] {
  const childrenOf = new Map<string | null, Entry[]>();
  for (const entry of entries) {
    const siblings = childrenOf.get(entry.parentId) ?? [];
    childrenOf.set(entry.parentId, [...siblings, entry]);
  }
  const below = (parentId: string | null): Entry[] =>
    (childrenOf.get(parentId) ?? []).flatMap((entry) => [
      entry,
      ...below(entry.id),
    ]);
  return below(null);
}
