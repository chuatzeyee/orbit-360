import type {
  CreatePersonRequest,
  DirectoryPersonRef,
  OrgUnitId,
  PersonDetail,
  UpdatePersonRequest,
  UserRole,
} from '@orbit360/contract';
import type { PersonField } from './people-messages';
import { FORM } from './people-words';
import { unitIdOf } from './person-org';

// What was entered in the person form, kept apart from the request it builds (plan
// Administration), so that a refused save loses nothing that was typed. Pure
// functions. The form holds the facts of the rule and no others, the
// department of which is now a place in the organisation.

export interface PersonEntry {
  readonly username: string;
  readonly displayName: string;
  readonly email: string;
  /** The entry of the organisation list chosen, at any level; `null` for none. */
  readonly unitId: OrgUnitId | null;
  readonly jobTitle: string;
  readonly manager: DirectoryPersonRef | null;
  /** '' until a role is chosen. */
  readonly role: UserRole | '';
}

export const EMPTY_ENTRY: PersonEntry = {
  username: '',
  displayName: '',
  email: '',
  unitId: null,
  jobTitle: '',
  manager: null,
  role: '',
};

/** The form as it opens on a person the directory has. */
export function entryOf(person: PersonDetail): PersonEntry {
  return {
    username: person.username,
    displayName: person.displayName,
    email: person.email,
    unitId: unitIdOf(person.place),
    jobTitle: person.jobTitle ?? '',
    manager: person.manager,
    role: person.role,
  };
}

/** A blank optional value is absent. */
const orNone = (value: string): string | null => value.trim() || null;

/** The required fields left blank, each with what to do. The server judges everything else. */
export function missingOf(
  entry: PersonEntry,
  mode: 'create' | 'edit',
  /** False where the form asks for no username: the platform, where people sign in with Google and the backend makes one from the address. */
  usernameAsked = true,
): Partial<Record<PersonField, string>> {
  const blank = (value: string): boolean => value.trim() === '';
  return {
    ...(mode === 'create' && usernameAsked && blank(entry.username)
      ? { username: FORM.required.username }
      : {}),
    ...(blank(entry.displayName)
      ? { displayName: FORM.required.displayName }
      : {}),
    ...(blank(entry.email) ? { email: FORM.required.email } : {}),
    ...(mode === 'create' && entry.role === ''
      ? { role: FORM.required.role }
      : {}),
  };
}

/** The route's body: spaces at either end removed, a blank optional value sent as none. */
export function createRequestOf(entry: PersonEntry): CreatePersonRequest {
  return {
    username: entry.username.trim(),
    displayName: entry.displayName.trim(),
    email: entry.email.trim(),
    // A role is chosen before this is asked for: `missingOf` says so otherwise.
    role: entry.role as UserRole,
    unitId: entry.unitId,
    jobTitle: orNone(entry.jobTitle),
    managerId: entry.manager?.id ?? null,
  };
}

/**
 * The route's body: only the fields that differ from the person as the server sent
 * them, with the token of that copy. Null where nothing differs: a save that changes
 * nothing sends nothing. A username and a role are never part of it.
 */
export function updateRequestOf(
  entry: PersonEntry,
  person: PersonDetail,
): UpdatePersonRequest | null {
  const managerId = entry.manager?.id ?? null;
  const changes: Omit<UpdatePersonRequest, 'expectedUpdatedAt'> = {
    ...(entry.displayName.trim() !== person.displayName
      ? { displayName: entry.displayName.trim() }
      : {}),
    ...(entry.email.trim() !== person.email
      ? { email: entry.email.trim() }
      : {}),
    ...(entry.unitId === unitIdOf(person.place)
      ? {}
      : { unitId: entry.unitId }),
    ...(orNone(entry.jobTitle) !== person.jobTitle
      ? { jobTitle: orNone(entry.jobTitle) }
      : {}),
    ...(managerId !== (person.manager?.id ?? null) ? { managerId } : {}),
  };
  return Object.keys(changes).length === 0
    ? null
    : { expectedUpdatedAt: person.updatedAt, ...changes };
}
