import {
  PERSON_DISPLAY_NAME_MAX_LENGTH,
  PERSON_EMAIL_MAX_LENGTH,
  PERSON_JOB_TITLE_MAX_LENGTH,
  USER_ROLES,
  isIsoDateTime,
  orgUnitLabel,
  type AuditValue,
  type CreatePersonRequest,
  type FieldError,
  type IsoDateTime,
  type OrgUnitId,
  type UpdatePersonRequest,
  type UserId,
} from '@orbit360/contract';
import {
  authUsername,
  userPersonPlaceRules,
  userReportingLineRules,
} from '@orbit360/engine';
import { invalid, refuse, validationFailed } from '../../answers';
import type { DemoState, ReadState, UserRow } from '../state';
import { withRow } from '../store';
import { orgUnitOf, userOf } from './people';
import {
  anId,
  oneOfThese,
  optionally,
  readBody,
  type Check,
} from './request-body';

/**
 * Creating a person and changing their details, by the rules the API
 * applies: the shape of the body, then an address that belongs to one
 * person, a manager who is active and closes no loop, and a place in the
 * organisation that holds together.
 */

type PlaceIds = userPersonPlaceRules.PlaceIds;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NO_CONTROL_CHARACTER = /^\P{Cc}*$/u;
/** Not blank, and with no space at either end, so that what is stored is what was meant. */
const TRIMMED = /^\S(.*\S)?$/s;

const text =
  (max: number, holds: (value: string) => boolean, message: string): Check =>
  (value, path, faults) => {
    if (typeof value !== 'string' || !holds(value)) {
      faults.push({ path, message });
    } else if (value.length > max) {
      faults.push({ path, message: `Must be at most ${max} characters.` });
    }
  };

const anEmail = text(
  PERSON_EMAIL_MAX_LENGTH,
  (value) => EMAIL.test(value),
  'Enter an e-mail address.',
);

/** A field that is judged whenever it is sent, `null` included: it may be left out and may not be cleared. */
const whenSent =
  (inner: Check): Check =>
  (value, path, faults) => {
    if (value !== undefined) {
      inner(value, path, faults);
    }
  };

const NOT_BLANK = 'Enter a value with no space before or after it.';
const NO_CONTROL = 'Must not hold a line break or other control character.';

const CREATE_FIELDS = {
  username: text(
    Number.MAX_SAFE_INTEGER,
    authUsername.isValidUsername,
    authUsername.USERNAME_RULE,
  ),
  displayName: text(
    PERSON_DISPLAY_NAME_MAX_LENGTH,
    (value) => TRIMMED.test(value),
    NOT_BLANK,
  ),
  email: anEmail,
  role: oneOfThese(USER_ROLES),
  divisionId: optionally(anId),
  branchId: optionally(anId),
  unitId: optionally(anId),
  jobTitle: optionally(
    text(
      PERSON_JOB_TITLE_MAX_LENGTH,
      (value) => TRIMMED.test(value),
      NOT_BLANK,
    ),
  ),
  managerId: optionally(anId),
} as const;

const UPDATE_FIELDS = {
  expectedUpdatedAt: ((value, path, faults) => {
    if (!isIsoDateTime(value)) {
      faults.push({
        path,
        message: 'Must be the updatedAt of the person as it was read.',
      });
    }
  }) satisfies Check,
  displayName: whenSent(
    text(
      PERSON_DISPLAY_NAME_MAX_LENGTH,
      (value) => /\S/.test(value) && NO_CONTROL_CHARACTER.test(value),
      'Enter a display name with no line break or other control character.',
    ),
  ),
  email: whenSent(anEmail),
  divisionId: optionally(anId),
  branchId: optionally(anId),
  unitId: optionally(anId),
  jobTitle: optionally(
    text(
      PERSON_JOB_TITLE_MAX_LENGTH,
      (value) => NO_CONTROL_CHARACTER.test(value),
      NO_CONTROL,
    ),
  ),
  managerId: optionally(anId),
} as const;

export const readCreatePerson = (body: unknown): CreatePersonRequest =>
  readBody<CreatePersonRequest>(body, CREATE_FIELDS);

export const readUpdatePerson = (body: unknown): UpdatePersonRequest =>
  readBody<UpdatePersonRequest>(body, UPDATE_FIELDS);

const sameText = (a: string, b: string): boolean =>
  a.toLocaleLowerCase() === b.toLocaleLowerCase();

/** An e-mail address belongs to at most one person, in any letter case. */
function checkEmailFree(
  state: ReadState,
  email: string,
  except?: string,
): void {
  const held = state.users.some(
    (user) => user.id !== except && sameText(user.email, email),
  );
  if (held) {
    throw refuse(
      'PERSON_EMAIL_TAKEN',
      'That e-mail address belongs to another person.',
      { field: 'email' },
    );
  }
}

/** The manager chosen is somebody the product knows, and active. */
function activeManager(state: ReadState, managerId: string): UserRow {
  const manager = userOf(state, managerId);
  if (!manager) {
    // NOT_FOUND on these operations means the person the request is about.
    throw invalid('managerId', 'Choose a person from the directory.');
  }
  if (!manager.isActive) {
    throw refuse(
      'PERSON_MANAGER_NOT_ACTIVE',
      'The manager chosen is deactivated.',
      { field: 'managerId' },
    );
  }
  return manager;
}

/** The manager chosen for a person who exists: active, and not the person or anyone who reports to them. */
function checkManager(
  state: ReadState,
  personId: string,
  managerId: string,
): UserRow {
  const manager = activeManager(state, managerId);
  const chain = userReportingLineRules.loopChain(personId, managerId, (id) =>
    userOf(state, id),
  );
  if (chain !== null) {
    throw refuse(
      'PERSON_MANAGER_LOOP',
      chain.length === 1
        ? 'A person cannot manage themselves.'
        : 'The manager chosen already reports to this person.',
      { chain },
    );
  }
  return manager;
}

/** The place checked against the organisation list, or refused naming the field at fault. */
function checkPlace(state: ReadState, wanted: PlaceIds, held?: PlaceIds): void {
  const fault = userPersonPlaceRules.judgePlace(
    wanted,
    (id) => orgUnitOf(state, id) ?? undefined,
    held,
  );
  if (fault !== null) {
    throw refuse('PERSON_ORG_NOT_VALID', fault.message, { field: fault.field });
  }
}

const labelOf = (state: ReadState, id: string | null): string | null => {
  const entry = orgUnitOf(state, id);
  return entry && orgUnitLabel(entry);
};

/** The facts of an audit entry: what is `null` or left out is not a fact. */
function factsOf(
  given: Readonly<Record<string, AuditValue | null | undefined>>,
): Record<string, AuditValue> {
  return Object.fromEntries(
    Object.entries(given).filter(
      (entry): entry is [string, AuditValue] =>
        entry[1] !== null && entry[1] !== undefined,
    ),
  );
}

export interface PersonChange {
  readonly person: UserRow;
  /** What the audit entry records; `null` where nothing changed. */
  readonly facts: Record<string, AuditValue> | null;
}

/** A new, active person. The caller has judged who acts and that the username is free. */
export function createPerson(
  draft: DemoState,
  request: CreatePersonRequest,
  id: UserId,
  now: Date,
): PersonChange {
  checkEmailFree(draft, request.email);
  const manager = request.managerId
    ? activeManager(draft, request.managerId)
    : null;
  const place: PlaceIds = {
    divisionId: request.divisionId ?? null,
    branchId: request.branchId ?? null,
    unitId: request.unitId ?? null,
  };
  checkPlace(draft, place);
  const at = now.toISOString() as IsoDateTime;
  const person: UserRow = {
    id,
    username: request.username,
    displayName: request.displayName,
    email: request.email,
    jobTitle: request.jobTitle ?? null,
    role: request.role,
    isActive: true,
    managerId: manager?.id ?? null,
    divisionId: place.divisionId as OrgUnitId | null,
    branchId: place.branchId as OrgUnitId | null,
    unitId: place.unitId as OrgUnitId | null,
    createdAt: at,
    updatedAt: at,
  };
  draft.users = withRow(draft.users, person);
  return {
    person,
    facts: factsOf({
      username: person.username,
      role: person.role,
      displayName: person.displayName,
      email: person.email,
      division: labelOf(draft, place.divisionId),
      branch: labelOf(draft, place.branchId),
      unit: labelOf(draft, place.unitId),
      jobTitle: person.jobTitle,
      manager: manager?.username,
    }),
  };
}

const PLACE_FIELDS = ['divisionId', 'branchId', 'unitId'] as const;

/** The place sent, whole, or `undefined` where none of it is. One sent in part is refused naming the fields left out. */
function placeSent(request: UpdatePersonRequest): PlaceIds | undefined {
  const missing = PLACE_FIELDS.filter((field) => request[field] === undefined);
  if (missing.length === PLACE_FIELDS.length) {
    return undefined;
  }
  if (missing.length > 0) {
    throw validationFailed(
      missing.map(
        (path): FieldError => ({
          path,
          message: 'Send the Division, Branch and Unit together.',
        }),
      ),
    );
  }
  return {
    divisionId: request.divisionId ?? null,
    branchId: request.branchId ?? null,
    unitId: request.unitId ?? null,
  };
}

/** Spaces at either end removed; a value left blank is absent. */
const tidied = (value: string | null): string | null => value?.trim() || null;

/**
 * Applies the request to the person: only the fields that truly differ are
 * written and recorded, and a save that changes nothing writes nothing. The
 * caller has judged who acts and that the copy is not stale.
 */
export function changeDetails(
  draft: DemoState,
  person: UserRow,
  request: UpdatePersonRequest,
  now: Date,
): PersonChange {
  const facts: Record<string, AuditValue | null> = {};
  const note = (field: string, before: string | null, after: string | null) => {
    facts[`${field}Before`] = before;
    facts[`${field}After`] = after;
  };
  let next: UserRow = person;

  for (const field of ['displayName', 'email', 'jobTitle'] as const) {
    const sent = request[field];
    const after = sent === undefined ? undefined : tidied(sent);
    if (after === undefined || after === person[field]) {
      continue;
    }
    if (after === null && field !== 'jobTitle') {
      throw invalid(field, 'Enter a value.');
    }
    note(field, person[field], after);
    next = { ...next, [field]: after };
  }

  const held: PlaceIds = {
    divisionId: person.divisionId,
    branchId: person.branchId,
    unitId: person.unitId,
  };
  const wanted = placeSent(request);
  if (wanted && PLACE_FIELDS.some((field) => wanted[field] !== held[field])) {
    checkPlace(draft, wanted, held);
    for (const field of PLACE_FIELDS) {
      if (wanted[field] !== held[field]) {
        note(
          field.replace(/Id$/, ''),
          labelOf(draft, held[field]),
          labelOf(draft, wanted[field]),
        );
      }
    }
    next = {
      ...next,
      ...(wanted as Pick<UserRow, (typeof PLACE_FIELDS)[number]>),
    };
  }

  if (next.email !== person.email) {
    checkEmailFree(draft, next.email, person.id);
  }

  const { managerId } = request;
  if (managerId !== undefined && managerId !== person.managerId) {
    const manager =
      managerId === null ? null : checkManager(draft, person.id, managerId);
    note(
      'manager',
      userOf(draft, person.managerId)?.username ?? null,
      manager?.username ?? null,
    );
    next = { ...next, managerId: manager?.id ?? null };
  }

  if (next === person) {
    return { person, facts: null };
  }
  // The stale-save token always moves: by at least a millisecond.
  const movedOn = new Date(
    Math.max(now.getTime(), new Date(person.updatedAt).getTime() + 1),
  );
  next = { ...next, updatedAt: movedOn.toISOString() as IsoDateTime };
  draft.users = withRow(draft.users, next);
  return { person: next, facts: factsOf(facts) };
}
