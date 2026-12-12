import type {
  IsoDateTime,
  OrgLevelId,
  OrgUnitId,
  UserId,
  UserRole,
} from '@orbit360/contract';

// Owned by the track for people and the organisation. A field added here is optional, or the
// seed and STATE_VERSION change with it.

/** A person known to the demonstration. There is no credential of any kind. */
export interface UserRow {
  readonly id: UserId;
  readonly username: string;
  readonly displayName: string;
  readonly email: string;
  readonly jobTitle: string | null;
  readonly role: UserRole;
  readonly isActive: boolean;
  /** The recorded manager: the reporting line, which is not a role. */
  readonly managerId: UserId | null;
  /** The one entry of the organisation list they hold, at any level; `null` for none. */
  readonly unitId: OrgUnitId | null;
  readonly createdAt: IsoDateTime;
  readonly updatedAt: IsoDateTime;
}

/** An entry of the organisation list, of one level of the organisation's structure. */
export interface OrgUnitRow {
  readonly id: OrgUnitId;
  readonly levelId: OrgLevelId;
  readonly name: string;
  readonly code: string;
  readonly parentId: OrgUnitId | null;
  readonly externalId: string | null;
  readonly isActive: boolean;
  readonly updatedAt: IsoDateTime;
}
