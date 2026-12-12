import {
  PEOPLE_IMPORT_COLUMNS,
  type AdmErrorCode,
  type IamErrorCode,
  type ImportFileInvalidDetails,
  type PersonOrgNotValidDetails,
} from '@orbit360/contract';
import { ApiFailure, NoAnswer } from '../../../core/api/api-failure';
import { countWord } from './stand-ins';

/** A field of the person form, by its path in the request. */
export type PersonField =
  | 'username'
  | 'displayName'
  | 'email'
  | 'unitId'
  | 'jobTitle'
  | 'managerId'
  | 'role';

const PERSON_FIELDS: readonly string[] = [
  'username',
  'displayName',
  'email',
  'unitId',
  'jobTitle',
  'managerId',
  'role',
] satisfies readonly PersonField[];

/** What an alert says: what happened, then what to do. */
export interface Notice {
  readonly title: string;
  readonly next: string;
}

/** A refusal or a failure in the interface's own words, chosen from its code and details. */
export interface Explained {
  /** The sentences that belong beside a field of the person form. */
  readonly fields: Readonly<Partial<Record<PersonField, string>>>;
  /** What belongs to no field. Null where the fields say it all, or nothing is to be said. */
  readonly notice: Notice | null;
}

/** The refusals the account rules give on the people routes. */
type AccountRuleCode = Extract<
  IamErrorCode,
  | 'USERNAME_TAKEN'
  | 'ACCOUNT_NOT_MANAGEABLE'
  | 'OWN_ACCOUNT'
  | 'LAST_SUPER_ADMIN'
>;

const beside = (field: PersonField, sentence: string): Explained => ({
  fields: { [field]: sentence },
  notice: null,
});

const alert = (title: string, next: string): Explained => ({
  fields: {},
  notice: { title, next },
});

const list = new Intl.ListFormat('en-GB', { type: 'conjunction' });

/** "nine": how many columns the people import file holds. */
const COLUMN_COUNT = countWord(PEOPLE_IMPORT_COLUMNS.length).toLowerCase();

/** What to do where the person's place in the organisation is refused. */
const ORG_NOT_VALID: Readonly<
  Record<PersonOrgNotValidDetails['field'], string>
> = {
  unitId: 'Choose an active entry of the organisation list.',
};

/** "Ben Thorne already reports to Farah Inglis through Aisha Redfern.", from the chain of the refusal. */
function loopSentence(chain: readonly string[]): string {
  if (chain.length < 2) {
    return 'A person cannot manage themselves.';
  }
  const between = chain.slice(1, -1);
  const through = between.length ? ` through ${list.format(between)}` : '';
  return `${chain[0]} already reports to ${chain[chain.length - 1]}${through}.`;
}

function importFileSentence(
  details: ImportFileInvalidDetails | undefined,
): string {
  switch (details?.reason) {
    case 'HEADER_INVALID': {
      const missing = details.missingColumns.length
        ? ` It lacks ${list.format(details.missingColumns)}.`
        : '';
      const extra = details.unexpectedColumns.length
        ? ` Remove ${list.format(details.unexpectedColumns)}.`
        : '';
      return `The first line must hold the ${COLUMN_COUNT} column names.${missing}${extra} Separate values with commas.`;
    }
    case 'NO_ROWS':
      return 'The file has column names but no people.';
    case 'TOO_MANY_ROWS':
      return `The file has more than ${details.maxRows} people.`;
    default:
      return 'The file could not be read as CSV.';
  }
}

/**
 * What happened and what to do, for every code of this feature and every refusal of
 * the account rules. The map is complete: a code taken out of it fails the type-check.
 * It moves beside the message map when that exists; the words stay this
 * feature's.
 */
const WORDS: {
  readonly [Code in AdmErrorCode | AccountRuleCode]: (
    failure: ApiFailure,
  ) => Explained;
} = {
  PERSON_EMAIL_TAKEN: () =>
    beside('email', 'Another person already has this e-mail address.'),
  PERSON_MANAGER_NOT_ACTIVE: () =>
    beside(
      'managerId',
      'This person is deactivated. Choose an active person.',
    ),
  PERSON_MANAGER_LOOP: (failure) =>
    beside(
      'managerId',
      loopSentence(failure.detailsFor('PERSON_MANAGER_LOOP')?.chain ?? []),
    ),
  PERSON_CHANGED: () =>
    alert(
      'Someone else changed this person while you were editing.',
      'Your changes are still here. Check them against the values now recorded, then save again.',
    ),
  IMPORT_FILE_INVALID: (failure) =>
    alert(
      importFileSentence(failure.detailsFor('IMPORT_FILE_INVALID')),
      'Nothing was changed. Fix the file, then choose it again.',
    ),
  IMPORT_PREVIEW_CHANGED: () =>
    alert(
      'People have changed since this file was checked.',
      'Nothing was imported. The rows below show what changed.',
    ),
  PERSON_ORG_NOT_VALID: (failure) => {
    const field =
      failure.detailsFor('PERSON_ORG_NOT_VALID')?.field ?? 'unitId';
    return beside(field, ORG_NOT_VALID[field] ?? ORG_NOT_VALID.unitId);
  },
  // The organisation page says these beside its own fields; elsewhere they are alerts.
  ORG_UNIT_TAKEN: (failure) =>
    alert(
      failure.detailsFor('ORG_UNIT_TAKEN')?.field === 'code'
        ? 'Another entry here already has this code.'
        : 'Another entry here already has this name.',
      'Nothing has changed. Choose another.',
    ),
  ORG_UNIT_IN_USE: () =>
    alert(
      'People or entries below it still use this entry, so it cannot be removed.',
      'Retire it instead.',
    ),
  // The structure editor says these in its own place; elsewhere they are alerts.
  ORG_STRUCTURE_STALE: () =>
    alert('Someone else changed the structure.', 'Load the latest.'),
  ORG_LEVEL_TAKEN: () =>
    alert('Another level has this name.', 'Choose another.'),
  ORG_LEVEL_IN_USE: () =>
    alert('This level holds entries.', 'Remove the level itself.'),
  ORG_LEVEL_FIXED: () =>
    alert(
      'Levels that hold entries keep their order.',
      'Only an empty level can be moved.',
    ),
  ORG_LEVEL_NEEDS_FILL: () =>
    alert(
      'A new level above existing entries needs entries of its own.',
      'Save again and confirm.',
    ),
  ORG_LEVEL_CLASH: (failure) =>
    alert(
      `Entries would share a name once they move up: ${list.format(failure.detailsFor('ORG_LEVEL_CLASH')?.names ?? [])}.`,
      'Rename one of each first.',
    ),
  USERNAME_TAKEN: () =>
    beside('username', 'This username is taken. Choose another.'),
  ACCOUNT_NOT_MANAGEABLE: () =>
    alert(
      'Only a super administrator can manage this account.',
      'Nothing has changed.',
    ),
  OWN_ACCOUNT: () =>
    alert(
      'You cannot do this to your own account.',
      'Nothing has changed.',
    ),
  LAST_SUPER_ADMIN: () =>
    alert(
      'This would leave the organisation without an active super administrator.',
      'Make another person a super administrator first.',
    ),
};

function isWorded(code: string): code is keyof typeof WORDS {
  return Object.hasOwn(WORDS, code);
}

/** The server's message for each field of the person form that a validation failure names. */
function fieldMessages(failure: ApiFailure): Explained['fields'] {
  const named = failure.detailsFor('VALIDATION_FAILED')?.fields ?? [];
  return Object.fromEntries(
    named
      .filter(({ path }) => PERSON_FIELDS.includes(path))
      .map(({ path, message }) => [path, message]),
  );
}

function waitSentence(failure: ApiFailure): string {
  const stated = failure.detailsFor('RATE_LIMITED')?.retryAfterSeconds;
  const seconds = stated && stated > 0 ? Math.ceil(stated) : null;
  const wait =
    seconds === null
      ? 'a minute'
      : `${seconds} ${seconds === 1 ? 'second' : 'seconds'}`;
  return `Wait ${wait}, then try again.`;
}

/**
 * A refused or failed call in the interface's words. `general` is the sentence that
 * says what failed where the code says nothing more particular: "People could not be
 * loaded." The words are chosen from the code and its details, never from the server's
 * message. An unexpected failure carries its request identifier; a call that had
 * no answer says so.
 */
export function explain(error: unknown, general: string): Explained {
  if (error instanceof NoAnswer) {
    return alert(
      general,
      'Orbit could not be reached. Check your connection and try again.',
    );
  }
  if (!(error instanceof ApiFailure)) {
    return alert(general, 'Try again.');
  }
  if (isWorded(error.code)) {
    return WORDS[error.code](error);
  }
  switch (error.code) {
    case 'UNAUTHENTICATED':
      // The session has ended: the dialog stands over the page and is its message.
      return { fields: {}, notice: null };
    case 'VALIDATION_FAILED': {
      const fields = fieldMessages(error);
      if (Object.keys(fields).length > 0) {
        return { fields, notice: null };
      }
      break;
    }
    case 'RATE_LIMITED':
      return alert(
        'Too many requests in a short time.',
        waitSentence(error),
      );
    case 'SERVICE_UNAVAILABLE':
      return alert(
        'This could not be saved.',
        'Nothing has changed. Try again.',
      );
    case 'FORBIDDEN':
      return alert(
        'You do not have permission to do this.',
        'Your role may have changed. Reload the page.',
      );
  }
  return alert(
    general,
    error.requestId
      ? `Try again. If it keeps happening, quote this reference: ${error.requestId}.`
      : 'Try again.',
  );
}
