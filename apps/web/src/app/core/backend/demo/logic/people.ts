import {
  USER_ROLES,
  type DirectoryPersonRef,
  type PersonRef,
  type SignedInPerson,
  type UserRole,
} from '@orbit360/contract';
import { cyclePersonRef, userPersonPlaceRules } from '@orbit360/engine';
import type { OrgUnitRow, ReadState, UserRow } from '../state';

/**
 * How the demonstration names a person, for every handler: the joins a
 * database would make, written once. Whoever asks, a person is named by these
 * functions and by nothing else.
 */

/** The person with the identifier, or `undefined`. The identifier is plain text: it may come from an address. */
export function userOf(
  state: ReadState,
  id: string | null,
): UserRow | undefined {
  return id === null ? undefined : state.users.find((user) => user.id === id);
}

/** An entry of the organisation list by its identifier, or `null`. */
export function orgUnitOf(
  state: ReadState,
  id: string | null,
): OrgUnitRow | null {
  return state.orgUnits.find((unit) => unit.id === id) ?? null;
}

/** The entry written beside the name of somebody who holds `unitId`, by the organisation's choice of level; `null` for none. */
export function nameUnitOf(
  state: ReadState,
  unitId: string | null,
): OrgUnitRow | null {
  return userPersonPlaceRules.nameUnitOf(
    unitId,
    (id) => orgUnitOf(state, id) ?? undefined,
    state.structure.nameLevelId,
  );
}

/** A person's place: the entry they hold and every entry above it, from the top down. */
export function placeOf(
  state: ReadState,
  unitId: string | null,
): OrgUnitRow[] {
  return userPersonPlaceRules.pathOf(
    unitId,
    (id) => orgUnitOf(state, id) ?? undefined,
  );
}

/** A person with the entry written beside their name, as the engine's mappers read a person. */
export function personRowOf(
  state: ReadState,
  user: UserRow,
): cyclePersonRef.PersonRefRow {
  const unit = nameUnitOf(state, user.unitId);
  return {
    id: user.id,
    displayName: user.displayName,
    username: user.username,
    unit: unit && {
      id: unit.id,
      name: unit.name,
      code: unit.code,
      isActive: unit.isActive,
      levelId: unit.levelId,
    },
    isActive: user.isActive,
  };
}

/** A person as an administrator is shown them: with their username, the entry beside their name and whether they are active. */
export function directoryRefOf(
  state: ReadState,
  user: UserRow,
): DirectoryPersonRef {
  return cyclePersonRef.toDirectoryPersonRef(personRowOf(state, user));
}

/** A person as any reader is shown them: the identifier and the display name. */
export function personRefOf(user: UserRow): PersonRef {
  return { id: user.id, displayName: user.displayName };
}

/** The signed-in person as every page is told. There is no password, so none is ever temporary. */
export function signedInOf(user: UserRow): SignedInPerson {
  return {
    id: user.id,
    displayName: user.displayName,
    username: user.username,
    email: user.email,
    jobTitle: user.jobTitle,
    role: user.role,
    passwordIsTemporary: false,
  };
}

/** Whether a role is at least as privileged as another. Roles are listed from most to least. */
export function roleAtLeast(role: UserRole, minimum: UserRole): boolean {
  return USER_ROLES.indexOf(role) <= USER_ROLES.indexOf(minimum);
}
