// The organisation list: the entries of each level of the organisation's
// structure (structure.ts), each inside an entry of the level above. Kept by
// administrators; it may later be taken from an outside directory.

import type {
  IsoDateTime,
  OrgLevelId,
  OrgUnitId,
  OrgUnitPlace,
  UnpagedList,
} from './common';

/** The most characters of an entry's name. */
export const ORG_UNIT_NAME_MAX_LENGTH = 100;
/** The most characters of an entry's code. */
export const ORG_UNIT_CODE_MAX_LENGTH = 20;
/** What a code may hold: letters, digits, `&` and `-`. */
export const ORG_UNIT_CODE_PATTERN = /^[A-Za-z0-9&-]+$/;

/** One entry of the list, as an administrator is sent it. */
export interface OrgUnit extends OrgUnitPlace {
  /** The identifier of the same entry in an outside directory; `null` where there is none. */
  readonly externalId: string | null;
  /** How many people hold this entry or one below it, active or not. */
  readonly peopleCount: number;
  /** How many entries sit directly below it. */
  readonly childCount: number;
  readonly updatedAt: IsoDateTime;
}

/**
 * The whole list: every entry, active and retired, the top level by name,
 * each entry followed by what is inside it, by name, and so on down.
 */
export type OrganisationList = UnpagedList<OrgUnit>;

/** A new entry. */
export interface AddOrgUnitRequest {
  readonly levelId: OrgLevelId;
  /** `null` for the top level; otherwise an active entry of the level above. */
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
