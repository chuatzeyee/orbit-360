// The organisation list: Divisions, the
// Branches within each, and the Units within each Branch. Kept by
// administrators; it may later be taken from an outside directory.

import type {
  IsoDateTime,
  OrgUnitId,
  OrgUnitRef,
  UnpagedList,
} from './common';
import type { OrgUnitLevel } from './enums';

/** The most characters of an entry's name. */
export const ORG_UNIT_NAME_MAX_LENGTH = 100;
/** The most characters of an entry's code. */
export const ORG_UNIT_CODE_MAX_LENGTH = 20;
/** What a code may hold: letters, digits, `&` and `-`. */
export const ORG_UNIT_CODE_PATTERN = /^[A-Za-z0-9&-]+$/;

/** One entry of the list, as an administrator is sent it. */
export interface OrgUnit extends OrgUnitRef {
  readonly level: OrgUnitLevel;
  /** `null` for a Division; the Division for a Branch; the Branch for a Unit. Never changes. */
  readonly parentId: OrgUnitId | null;
  /** The identifier of the same entry in an outside directory; `null` where there is none. */
  readonly externalId: string | null;
  /** How many people hold this entry at its level, active or not. */
  readonly peopleCount: number;
  /** How many entries sit directly below it. */
  readonly childCount: number;
  readonly updatedAt: IsoDateTime;
}

/**
 * The whole list: every entry, active and retired, Divisions by name, each
 * followed by its Branches by name, each followed by its Units by name.
 */
export type OrganisationList = UnpagedList<OrgUnit>;

/** A new entry. */
export interface AddOrgUnitRequest {
  readonly level: OrgUnitLevel;
  /** `null` for a Division; otherwise an entry of the level above. */
  readonly parentId: OrgUnitId | null;
  readonly name: string;
  readonly code: string;
}

/** Rename, recode, retire or restore an entry; every field is sent. */
export interface ChangeOrgUnitRequest {
  readonly name: string;
  readonly code: string;
  readonly isActive: boolean;
}

/**
 * The routes (the identity route notes, "The organisation
 * list"), all for HR administrators and above:
 *
 * | No. | Method and address | Body | Answer |
 * | 1 | GET /organisation/units | none | `OrganisationList` |
 * | 2 | POST /organisation/units | `AddOrgUnitRequest` | 201 `OrgUnit` |
 * | 3 | PATCH /organisation/units/{orgUnitId} | `ChangeOrgUnitRequest` | `OrgUnit` |
 * | 4 | DELETE /organisation/units/{orgUnitId} | none | `null`; refused as `ORG_UNIT_IN_USE` while people or entries below use it |
 */
export const ORGANISATION_ROUTES = {
  list: '/organisation/units',
  one: (id: OrgUnitId) => `/organisation/units/${id}`,
} as const;
