import {
  USER_ROLES,
  type DirectoryPersonRef,
  type PersonRef,
  type SignedInPerson,
  type UserRole,
} from '@orbit360/contract';
import { cyclePersonRef } from '@orbit360/engine';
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

/** A person with their Division, as the engine's mappers read a person. */
export function personRowOf(
  state: ReadState,
  user: UserRow,
): cyclePersonRef.PersonRefRow {
  const division = orgUnitOf(state, user.divisionId);
  return {
    id: user.id,
    displayName: user.displayName,
    username: user.username,
    division: division && {
      id: division.id,
      name: division.name,
      code: division.code,
      isActive: division.isActive,
    },
    isActive: user.isActive,
  };
}

/** A person as an administrator is shown them: with their username, Division and whether they are active. */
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
