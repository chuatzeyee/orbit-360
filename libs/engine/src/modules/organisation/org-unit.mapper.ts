import {
  isOrgUnitLevel,
  toIsoDateTime,
  type OrgUnit,
  type OrgUnitId,
  type OrgUnitLevel,
  type OrgUnitRef,
} from '@orbit360/contract';
import { narrow } from '../../common/contract/enum-guard';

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
} as const;

/** An entry as `ORG_UNIT_REF_COLUMNS` selects it. */
export interface OrgUnitRefRecord {
  readonly id: string;
  readonly name: string;
  readonly code: string;
  readonly isActive: boolean;
}

export function toOrgUnitRef(record: OrgUnitRefRecord): OrgUnitRef {
  return {
    id: record.id as OrgUnitId,
    name: record.name,
    code: record.code,
    isActive: record.isActive,
  };
}

/** The columns `toOrgUnit` needs: the entry, and how many people and entries use it. */
export const ORG_UNIT_COLUMNS = {
  ...ORG_UNIT_REF_COLUMNS,
  level: true,
  parentId: true,
  externalId: true,
  updatedAt: true,
  _count: {
    select: {
      divisionOf: true,
      branchOf: true,
      unitOf: true,
      children: true,
    },
  },
} as const;

/** An entry as `ORG_UNIT_COLUMNS` selects it. */
export interface OrgUnitRecord extends OrgUnitRefRecord {
  readonly level: string;
  readonly parentId: string | null;
  readonly externalId: string | null;
  readonly updatedAt: Date;
  readonly _count: {
    readonly divisionOf: number;
    readonly branchOf: number;
    readonly unitOf: number;
    readonly children: number;
  };
}

/** The people who hold an entry at its own level, active or not. */
function peopleAt(level: OrgUnitLevel, count: OrgUnitRecord['_count']): number {
  switch (level) {
    case 'DIVISION':
      return count.divisionOf;
    case 'BRANCH':
      return count.branchOf;
    case 'UNIT':
      return count.unitOf;
  }
}

export function toOrgUnit(record: OrgUnitRecord): OrgUnit {
  // One outside the three is a fault in the data and is never sent.
  const level = narrow(
    isOrgUnitLevel,
    record.level,
    'org_units.level',
    record.id,
  );
  return {
    ...toOrgUnitRef(record),
    level,
    parentId: record.parentId as OrgUnitId | null,
    externalId: record.externalId,
    peopleCount: peopleAt(level, record._count),
    childCount: record._count.children,
    updatedAt: toIsoDateTime(record.updatedAt),
  };
}

/**
 * The list in its one order: the Divisions by name, each followed by its
 * Branches by name, each followed by its Units by name. `entries`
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
