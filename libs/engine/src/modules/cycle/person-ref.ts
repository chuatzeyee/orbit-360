import {
  isId,
  type DirectoryPersonRef,
  type OrgLevelId,
  type OrgUnitId,
  type OrgUnitRef,
  type PersonRef,
  type UserId,
} from '@orbit360/contract';
import { narrow } from '../../common/contract/enum-guard';

/**
 * How this feature names a person: one selection, joined along its own
 * foreign keys, and the two mappers of the shared reference types (plan of
 * the cycles feature). Nothing else of an account is ever selected
 * for a name. Of the person's place in the organisation only the entry
 * the organisation writes beside a name is read.
 */
export const NAME_UNIT_SELECT = {
  select: { id: true, name: true, code: true, isActive: true, levelId: true },
} as const;

export const PERSON_REF_SELECT = {
  id: true,
  displayName: true,
  username: true,
  unit: NAME_UNIT_SELECT,
  isActive: true,
} as const;

/** An entry as `NAME_UNIT_SELECT` reads it. */
export interface NameUnitRow {
  readonly id: string;
  readonly name: string;
  readonly code: string;
  readonly isActive: boolean;
  readonly levelId: string;
}

/** A person as `PERSON_REF_SELECT` reads them. */
export interface PersonRefRow {
  readonly id: string;
  readonly displayName: string;
  readonly username: string;
  readonly unit: NameUnitRow | null;
  readonly isActive: boolean;
}

/** A person's identifier as the contract types it. No record is named in a fault: the person may be a rater. */
export function toUserId(id: string): UserId {
  return narrow(isId<UserId>, id, 'users.id');
}

/** The entry beside a name as an administrator is shown it, a retired one marked so. */
export function toNameUnitRef(row: NameUnitRow): OrgUnitRef {
  return {
    id: narrow(isId<OrgUnitId>, row.id, 'org_units.id'),
    name: row.name,
    code: row.code,
    isActive: row.isActive,
    levelId: row.levelId as OrgLevelId,
  };
}

/** A person named for the record: who created, activated or closed a cycle; a ratee's manager. */
export function toPersonRef(row: PersonRefRow): PersonRef {
  return { id: toUserId(row.id), displayName: row.displayName };
}

/** A rater or a ratee as an administrator is shown them. */
export function toDirectoryPersonRef(row: PersonRefRow): DirectoryPersonRef {
  return {
    id: toUserId(row.id),
    displayName: row.displayName,
    username: row.username,
    unit: row.unit && toNameUnitRef(row.unit),
    isActive: row.isActive,
  };
}
