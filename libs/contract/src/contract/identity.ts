/**
 * Orbit wire contract: identity and administration (the identity feature
 * and administration; error-code prefixes `IAM` and `ADM`).
 *
 * Every request and response body of: signing in and out, the signed-in
 * person and the change of one's own password; the people directory
 * with its account actions and the people import, and the audit trail reader. The administrators' home is in admin-home.ts. Settings and its "About" panel have no body
 * of their own: they read the version check and the public configuration,
 * whose types are in `common.ts`.
 *
 * The conventions are those of the API conventions. The
 * route table, with who may call each operation and the requirements it
 * satisfies, is the identity route notes.
 *
 * Three things never appear in any type here: a password verifier, the count
 * of failed attempts or the time a lock ends, and anything about a sign-in
 * session. The session itself travels in a cookie the
 * contract has no field for. A temporary password appears in
 * exactly three types, each the answer to the one action that issued it: `TemporaryPasswordResult`, `ReactivatePersonResult` and
 * `ImportedPersonPassword`.
 */

import type {
  AuditEntryId,
  CycleId,
  DateOnly,
  DirectoryPersonRef,
  ErrorBodies,
  ExportJobId,
  IsoDateTime,
  OrgUnitId,
  OrgUnitPlace,
  OrgUnitRef,
  PageRequest,
  PersonRef,
  RequestId,
  SearchRequest,
  SortRequest,
  SurveyId,
  UserId,
} from './common';
import type {
  AuditAction,
  AuditEntityType,
  PeopleImportRowOutcome,
  PersonStatusFilter,
  UserRole,
} from './enums';
import type {
  OrgLevelClashDetails,
  OrgLevelInUseDetails,
  OrgLevelNeedsFillDetails,
  OrgLevelTakenDetails,
  OrgStructureStaleDetails,
} from './structure';

// ─── Limits both applications apply ────────────

/** The fewest characters of a password, counted after NFKC normalisation. */
export const PASSWORD_MIN_LENGTH = 12;
/** The most characters of a password that is being set. A longer one given at sign-in is a wrong password, not a validation failure. */
export const PASSWORD_MAX_LENGTH = 128;
/** The fewest characters of a username. */
export const USERNAME_MIN_LENGTH = 3;
/** The most characters of a username. */
export const USERNAME_MAX_LENGTH = 64;
/** How long a lock lasts, in minutes. The moment a lock ends is never sent; the interface says "within 15 minutes". */
export const ACCOUNT_LOCK_MINUTES = 15;
/** The most characters of a display name. */
export const PERSON_DISPLAY_NAME_MAX_LENGTH = 100;
/** The most characters of an e-mail address. */
export const PERSON_EMAIL_MAX_LENGTH = 254;
/** The most characters of a job title. */
export const PERSON_JOB_TITLE_MAX_LENGTH = 100;
/** The most people one import file may hold. */
export const PEOPLE_IMPORT_MAX_ROWS = 200;

/**
 * The nine column headings of the people import file (`division`,
 * `branch` and `unit` in place of `department`), exactly as
 * administration writes them. They are a file format, not enumerated values of the
 * product, which is why they are not in upper case; a header is compared with
 * them without regard to letter case. Where the wire names a column of the
 * file, it uses these words.
 */
export const PEOPLE_IMPORT_COLUMNS = [
  'username',
  'display_name',
  'email',
  'division',
  'branch',
  'unit',
  'job_title',
  'manager_username',
  'role',
] as const;
export type PeopleImportColumn = (typeof PEOPLE_IMPORT_COLUMNS)[number];

// ─── Signing in, the signed-in person, one's own password ─────────────

/** Body of `POST /auth/sign-in`: the username and password of a local account. */
export interface SignInRequest {
  /** Matched without regard to letter case, ignoring spaces at either end. Required; no other rule is declared, so an unknown or ill-formed one is a refused sign-in like any other. */
  readonly username: string;
  /** Compared exactly after NFKC normalisation, never trimmed. Required; no length is declared. */
  readonly password: string;
}

/**
 * The signed-in person, as every feature and their own interface are told: the `data` of a sign-in, of `GET /users/me` and of a change
 * of password. It is the same under every sign-in provider.
 */
export interface SignedInPerson extends PersonRef {
  readonly username: string;
  readonly email: string;
  readonly jobTitle: string | null;
  /** The one role the product records: the only source of what the interface offers. */
  readonly role: UserRole;
  /** Whether the password is temporary. While it is, every operation but reading this, changing the password and signing out is refused as `PASSWORD_CHANGE_REQUIRED`. */
  readonly passwordIsTemporary: boolean;
}

/** Body of `POST /auth/change-password`: forced or chosen, the current password is required. */
export interface ChangePasswordRequest {
  readonly currentPassword: string;
  /** `PASSWORD_MIN_LENGTH` to `PASSWORD_MAX_LENGTH` characters after normalisation, not containing the username, and different from the current password. */
  readonly newPassword: string;
}

// ─── The people directory: reading ────────────────────────────────────

// A person is named to any reader by the shared `PersonRef`, and to an
// administrator by `DirectoryPersonRef`, which adds the username, the
// department and the active mark. Both are in common.ts, because every area
// names people and none imports from this file.

/** The fields the people list may be sorted by; `displayName` ascending unless asked otherwise. */
export const PERSON_SORT_FIELDS = [
  'displayName',
  'username',
  'unit',
] as const;
export type PersonSortField = (typeof PERSON_SORT_FIELDS)[number];

/**
 * Query of `GET /users`: paging, sorting, search and the filters of
 * administration, which combine. `search` matches any part of the display name, the
 * username or the e-mail address.
 */
export interface PersonListRequest
  extends PageRequest,
    SortRequest<PersonSortField>,
    SearchRequest {
  readonly role?: UserRole;
  /** `ACTIVE` unless stated. */
  readonly status?: PersonStatusFilter;
  /** People who hold this entry of the organisation list, or any entry below it. */
  readonly unitId?: OrgUnitId;
  /** People whose recorded manager this person is, active or not. */
  readonly managerId?: UserId;
  /** `true`: only people with no manager or with a deactivated one. `false`: only the others. */
  readonly reportingLineNeedsAttention?: boolean;
}

/** One row of the people list. A reporting line needs attention when `manager` is `null` or is not active. */
export interface PersonSummary extends DirectoryPersonRef {
  readonly email: string;
  readonly jobTitle: string | null;
  readonly role: UserRole;
  /** The recorded manager, kept and marked when deactivated; `null` where there is none. */
  readonly manager: DirectoryPersonRef | null;
}

/** What the people pages need about the directory as a whole: the `data` of `GET /users/overview`. */
export interface PeopleDirectoryOverview {
  /** Everyone the product knows, deactivated people included. */
  readonly totalCount: number;
  /** How many of them are deactivated. */
  readonly deactivatedCount: number;
  /** Every entry of the organisation list, active or retired, in the order the list is shown: what the filter and a person's place offer. */
  readonly units: readonly OrgUnitPlace[];
  /** The roles the reader may give a new person, most privileged first. */
  readonly creatableRoles: readonly UserRole[];
}

/**
 * What the account rules allow the reader to do to one account as it stands, so that the interface shows a control only where
 * the server would accept the action and never restates the
 * rules. A courtesy: the server decides again on every request. The guard of
 * the last active super administrator is not anticipated here; it is judged
 * when the change is made.
 */
export interface PersonAllowedActions {
  /** May change the display name, e-mail address, place in the organisation, job title and manager. */
  readonly canChangeDetails: boolean;
  /** The roles the reader may change this account to, most privileged first, never including the role it holds. Empty where the reader may not change its role, as for their own account. */
  readonly assignableRoles: readonly UserRole[];
  /** The account is active, is not the reader's own, and the reader may deactivate it. */
  readonly canDeactivate: boolean;
  /** The account is deactivated and the reader may reactivate it. */
  readonly canReactivate: boolean;
  /** The account is active, is not the reader's own, and the reader may reset its password. */
  readonly canResetPassword: boolean;
  /** The account is locked at this moment and the reader may unlock it. */
  readonly canUnlock: boolean;
}

/**
 * One person in full, as an administrator is sent them: the
 * `data` of `GET /users/:userId` and of every action that returns the person
 * as they now stand. It holds nothing about signing in beyond the two derived
 * states.
 */
export interface PersonDetail extends PersonSummary {
  /** The person's place: the entry they hold and every entry above it, from the top down. Empty where none is recorded. */
  readonly place: readonly OrgUnitRef[];
  /** The first 50 people whose recorded manager this person is, by display name, active or not. */
  readonly directReports: readonly DirectoryPersonRef[];
  /** How many there are in all; the people list narrowed by `managerId` reaches every one. */
  readonly directReportCount: number;
  /** Whether the account is locked at this moment. Derived; the time the lock ends is never sent. */
  readonly isLocked: boolean;
  /** Whether the password is temporary and has not yet been replaced. */
  readonly passwordIsTemporary: boolean;
  /** When the directory record last changed: details, manager, role or active state. A save of the details states it back as `expectedUpdatedAt`. */
  readonly updatedAt: IsoDateTime;
  readonly allowedActions: PersonAllowedActions;
}

/** What the dialog that confirms a deactivation states: the `data` of `GET /users/:userId/deactivation-impact`. */
export interface DeactivationImpact {
  /** How many people have this person as their recorded manager. */
  readonly directReportCount: number;
  /** How many assignments this person has, as a rater, in active cycles and has not submitted. A count of statuses, never of answers. */
  readonly unsubmittedAssignmentCount: number;
}

// ─── The people directory: creating and changing ─────────────────

/** Body of `POST /users`: the facts of a new person and no others. The limits are those of the rule. */
export interface CreatePersonRequest {
  /** `USERNAME_MIN_LENGTH` to `USERNAME_MAX_LENGTH` characters from letters, digits, full stop, hyphen and underscore; unique without regard to letter case; never changed afterwards. */
  readonly username: string;
  readonly displayName: string;
  /** Unique without regard to letter case; stored as entered. */
  readonly email: string;
  /** One the caller may give under the rule. */
  readonly role: UserRole;
  /** The place in the organisation: one active entry of the list, at any level. */
  readonly unitId?: OrgUnitId | null;
  readonly jobTitle?: string | null;
  /** An active person. */
  readonly managerId?: UserId | null;
}

/**
 * Body of `PATCH /users/:userId`: the details and the manager of a person.
 * Only the fields sent are changed; `null` clears the place in the organisation, a job title
 * or a manager. The username is not a field: sending one is refused.
 */
export interface UpdatePersonRequest {
  /** The `updatedAt` of the copy the save was made from. If the record has changed since, the save is refused as `PERSON_CHANGED`. A token that is compared, never a moment that is stored. */
  readonly expectedUpdatedAt: IsoDateTime;
  readonly displayName?: string;
  readonly email?: string;
  /** The place in the organisation: one entry of the list, at any level; `null` clears it. A retired entry only where the person already holds it. */
  readonly unitId?: OrgUnitId | null;
  readonly jobTitle?: string | null;
  /** Changing it changes who may read this person's released reports. */
  readonly managerId?: UserId | null;
}

/** Body of `PUT /users/:userId/role`: the role the person is to hold. */
export interface ChangeRoleRequest {
  readonly role: UserRole;
}

/**
 * A person together with the temporary password just generated for them: the
 * `data` of creating a person and of resetting a password. The one answer in
 * which that password exists; it cannot be obtained again.
 */
export interface TemporaryPasswordResult {
  readonly person: PersonDetail;
  /** At least 16 characters, generated by the product. Never logged, never audited, shown once. */
  readonly temporaryPassword: string;
}

/** The `data` of reactivating a person: as `TemporaryPasswordResult`, except that an account that was already active is left as it was and is issued nothing. */
export interface ReactivatePersonResult {
  readonly person: PersonDetail;
  /** The new temporary password; `null` where the account was already active and nothing changed. */
  readonly temporaryPassword: string | null;
}

// ─── The people import ────────────────────────────────────────

/** Body of `POST /users/import/check`: the file, checked and never applied. */
export interface CheckPeopleImportRequest {
  /** The whole content of the CSV file as text, read in the browser; no file is sent or kept. */
  readonly content: string;
}

/** Body of `POST /users/import/apply`: the same file, and the preview the administrator confirmed. */
export interface ImportPeopleRequest {
  readonly content: string;
  /** The `previewDigest` of the preview that was confirmed. The file is checked afresh; if the fresh digest differs, or the fresh preview cannot be imported, nothing is applied and the answer is `IMPORT_PREVIEW_CHANGED`. */
  readonly previewDigest: string;
}

/**
 * Why a row of the people file is in error: the reasons of the rule,
 * reported inside a successful check and never as a refusal of the request.
 * The three `ACCOUNT_RULE_` reasons are the account rules
 * applied to the row.
 */
export const PEOPLE_IMPORT_ROW_ERROR_REASONS = [
  /** The row has more or fewer values than the header. */
  'VALUE_COUNT_MISMATCH',
  /** A required value is blank. */
  'VALUE_MISSING',
  /** A value breaks a limit of the rule or the username rule. */
  'VALUE_INVALID',
  /** The username or e-mail address is also in another row of the file. */
  'DUPLICATE_IN_FILE',
  /** The e-mail address belongs to a different person. */
  'EMAIL_TAKEN',
  /** The role is not one of the four values, written exactly. */
  'ROLE_UNKNOWN',
  /** The username belongs to a deactivated person, who must be reactivated in the directory first. */
  'PERSON_DEACTIVATED',
  /** The caller may not create or change an account of that role, or give that role. */
  'ACCOUNT_RULE_NOT_MANAGEABLE',
  /** The row would change the caller's own role. */
  'ACCOUNT_RULE_OWN_ROLE',
  /** The change would leave no active super administrator. */
  'ACCOUNT_RULE_LAST_SUPER_ADMIN',
  /** The manager named is nobody in the directory or in the file. */
  'MANAGER_UNKNOWN',
  /** The manager named is deactivated. */
  'MANAGER_NOT_ACTIVE',
  /** The manager named is the person themselves. */
  'MANAGER_IS_SELF',
  /** The manager named is created by a row that is itself in error. */
  'MANAGER_ROW_IN_ERROR',
  /** The row takes part in a loop in the reporting line that the whole file would produce. */
  'MANAGER_LOOP',
] as const;
export type PeopleImportRowErrorReason =
  (typeof PEOPLE_IMPORT_ROW_ERROR_REASONS)[number];

/** One error of one row: its column, its reason and words for it. */
export interface PeopleImportRowError {
  /** The column at fault; `null` where the fault is the row's as a whole. */
  readonly column: PeopleImportColumn | null;
  readonly reason: PeopleImportRowErrorReason;
  /** One sentence that can be shown beside the row, as a field's message is. It never repeats the value refused; for a loop it names the chain. */
  readonly message: string;
  /** The other rows the error involves, by row number: the row with the same username or e-mail address, the row in error that creates the manager, the other rows of a loop. Empty otherwise. */
  readonly otherRowNumbers: readonly number[];
}

/** A manager as an import row names one: possibly a person the same file creates, who has no identifier yet. */
export interface PeopleImportManager {
  readonly username: string;
  readonly displayName: string;
}

/** A change an import row would make to one text detail of a person. */
export interface PeopleImportDetailChange {
  readonly column: Extract<
    PeopleImportColumn,
    | 'display_name'
    | 'email'
    | 'division'
    | 'branch'
    | 'unit'
    | 'job_title'
  >;
  readonly before: string | null;
  readonly after: string | null;
}

/** A change an import row would make to a person's role. */
export interface PeopleImportRoleChange {
  readonly column: Extract<PeopleImportColumn, 'role'>;
  readonly before: UserRole;
  readonly after: UserRole;
}

/** A change an import row would make to a person's manager, and so to who may read that person's released reports. */
export interface PeopleImportManagerChange {
  readonly column: Extract<PeopleImportColumn, 'manager_username'>;
  readonly before: PeopleImportManager | null;
  readonly after: PeopleImportManager | null;
}

/** One value an import row would change, before and after. */
export type PeopleImportChange =
  | PeopleImportDetailChange
  | PeopleImportRoleChange
  | PeopleImportManagerChange;

/** One row of the file as the check judged it. */
export interface PeopleImportRow {
  /** The line of the file, counting the header as 1, so that it agrees with a spreadsheet. */
  readonly rowNumber: number;
  /** The username as read from the row, to name it on screen; `null` where the row gives none. */
  readonly username: string | null;
  /** The display name as read from the row; `null` where the row gives none. */
  readonly displayName: string | null;
  readonly outcome: PeopleImportRowOutcome;
  /** For `WOULD_CHANGE`: every value that differs. Empty for any other outcome. */
  readonly changes: readonly PeopleImportChange[];
  /** For `IN_ERROR`: every error of the row, all found by the one check. Empty for any other outcome. */
  readonly errors: readonly PeopleImportRowError[];
}

/**
 * The outcome of checking a people file: the `data` of
 * `POST /users/import/check`, and the details of `IMPORT_PREVIEW_CHANGED`.
 * Nothing has been changed and no password generated.
 */
export interface PeopleImportPreview {
  /** Every row of people, in the order of the file; at most `PEOPLE_IMPORT_MAX_ROWS`. */
  readonly rows: readonly PeopleImportRow[];
  readonly wouldCreateCount: number;
  readonly wouldChangeCount: number;
  readonly noChangeCount: number;
  readonly inErrorCount: number;
  /** No row is in error and at least one would be created or changed. */
  readonly canImport: boolean;
  /** An opaque digest of every row's outcome and changes, sent back with the import. The server keeps nothing between the check and the import. */
  readonly previewDigest: string;
}

/** A person an import created, with the temporary password generated for them, shown once. */
export interface ImportedPersonPassword extends PersonRef {
  readonly username: string;
  readonly temporaryPassword: string;
}

/** What an import did: the `data` of `POST /users/import/apply`. Every row was applied, or the request was refused and none was. */
export interface PeopleImportResult {
  readonly createdCount: number;
  readonly changedCount: number;
  readonly unchangedCount: number;
  /** One entry for each person created, in the order of the file. */
  readonly created: readonly ImportedPersonPassword[];
}

// ─── The audit trail reader ──────────────────────────────────

/** The one field the audit trail is sorted by. Newest first unless `sort=createdAt&direction=asc` is asked for. */
export const AUDIT_ENTRY_SORT_FIELDS = ['createdAt'] as const;
export type AuditEntrySortField = (typeof AUDIT_ENTRY_SORT_FIELDS)[number];

/** The identifier of a record an audit entry can be about: one of the four kinds of `AuditEntityType`. */
export type AuditEntityId = UserId | SurveyId | CycleId | ExportJobId;

/** Query of `GET /audit-entries`: paging, the order, and the filters of the rule, which combine. */
export interface AuditEntryListRequest
  extends PageRequest,
    SortRequest<AuditEntrySortField> {
  /** Entries in which this person acted, deactivated or not. */
  readonly actorId?: UserId;
  /** Entries of any of these actions; the parameter is repeated for each. */
  readonly action?: readonly AuditAction[];
  /** Entries made at or after 00:00 on this date, in product time. */
  readonly fromDate?: DateOnly;
  /** Entries made before 00:00 on the day after this date, in product time. Not earlier than `fromDate`. */
  readonly toDate?: DateOnly;
  /** With `entityId`: entries about this record. Each is refused without the other. */
  readonly entityType?: AuditEntityType;
  readonly entityId?: AuditEntityId;
}

/** The record an audit entry is about, named as it is now. */
export interface AuditEntityRef {
  readonly type: AuditEntityType;
  readonly id: AuditEntityId;
  /** A survey's title or a cycle's name as it is now. `null` for a person, for a kind with no name of its own, and where the record can no longer be found: it is then shown by kind and identifier. */
  readonly name: string | null;
  /** For a person who can be found: who they are, marked where deactivated. `null` for every other kind. */
  readonly person: DirectoryPersonRef | null;
}

/** A value an audit summary records. Text, a number or a yes-or-no; an enumerated value is its own string. */
export type AuditValue = string | number | boolean;

/** One field an audited action changed, before and after, as recorded. */
export interface AuditFieldChange {
  /** The name the action's specification declares for the field: `role`, `email`, `manager`. */
  readonly field: string;
  /** `null` where there was no value before. */
  readonly before: AuditValue | null;
  /** `null` where there is no value after. */
  readonly after: AuditValue | null;
}

/** One thing an audited action recorded that is not a change of a field: a count, a reason, the network address of a refused sign-in. */
export interface AuditFact {
  readonly name: string;
  readonly value: AuditValue;
}

/**
 * The summary of an audit entry: the declared fields of the action and
 * nothing added. It is the one declared shape of the stored
 * document `audit_logs.summary` and the shape the
 * reader is sent, so an entry is read exactly as it was recorded. It never
 * holds an answer, a password, a session credential, or anything typed as a
 * username that matched no account. An entry of the first build holds
 * the `{ before, after }` document of migration 5 instead; it is sent as two
 * facts, `before` and `after`, each the stored JSON as text.
 */
export interface AuditSummary {
  readonly changes: readonly AuditFieldChange[];
  readonly facts: readonly AuditFact[];
}

/**
 * One entry of the audit trail in full: an item of
 * `GET /audit-entries`. The list returns each entry whole, so opening one
 * needs no second request. No operation changes, removes or adds an entry.
 */
export interface AuditEntryDetail {
  readonly id: AuditEntryId;
  /** When the action was taken, from the server's clock. */
  readonly createdAt: IsoDateTime;
  /** Who acted, by their present name. `null` only for a failed sign-in with a username the product does not know. */
  readonly actor: DirectoryPersonRef | null;
  /** What was done. `null` only for an entry of the first build, whose action is outside the catalogue. */
  readonly action: AuditAction | null;
  /** For an entry of the first build: the word its action was recorded with, shown as not recognised. `null` for every other entry. */
  readonly legacyAction: string | null;
  /** The record acted on; `null` where the entry is about no single record. */
  readonly entity: AuditEntityRef | null;
  readonly summary: AuditSummary;
  /** The request that caused the entry; `null` for one written outside a request. */
  readonly requestId: RequestId | null;
}

// ─── Error codes ───────────────────────────────────────

/** The refusals identity and access adds to the platform's. None carries details: a refused sign-in in particular says nothing. */
export const IAM_ERROR_CODES = [
  /** Any refused sign-in: unknown username, wrong password, locked or deactivated account, answered alike. */
  'SIGN_IN_FAILED',
  /** Any operation but reading one's identity, changing the password and signing out, while the password is temporary. */
  'PASSWORD_CHANGE_REQUIRED',
  /** The current password given when changing a password is wrong. Counts as a failed attempt. */
  'CURRENT_PASSWORD_INCORRECT',
  /** A password change attempted while the account is locked. Never given at sign-in. */
  'ACCOUNT_LOCKED',
  /** An account is created with a username already in use, in any letter case. */
  'USERNAME_TAKEN',
  /** The account rules do not allow the caller this action on an account of that role, or to give that role. */
  'ACCOUNT_NOT_MANAGEABLE',
  /** The action is one nobody may do to their own account. */
  'OWN_ACCOUNT',
  /** The change would leave no active super administrator. */
  'LAST_SUPER_ADMIN',
] as const;
export type IamErrorCode = (typeof IAM_ERROR_CODES)[number];

/** The one HTTP status each code is answered with. */
export const IAM_ERROR_STATUS: Readonly<Record<IamErrorCode, number>> = {
  SIGN_IN_FAILED: 401,
  PASSWORD_CHANGE_REQUIRED: 403,
  CURRENT_PASSWORD_INCORRECT: 400,
  ACCOUNT_LOCKED: 409,
  USERNAME_TAKEN: 409,
  ACCOUNT_NOT_MANAGEABLE: 403,
  OWN_ACCOUNT: 403,
  LAST_SUPER_ADMIN: 409,
};

/** The details each code carries: none. */
export interface IamErrorDetails {
  readonly SIGN_IN_FAILED: undefined;
  readonly PASSWORD_CHANGE_REQUIRED: undefined;
  readonly CURRENT_PASSWORD_INCORRECT: undefined;
  readonly ACCOUNT_LOCKED: undefined;
  readonly USERNAME_TAKEN: undefined;
  readonly ACCOUNT_NOT_MANAGEABLE: undefined;
  readonly OWN_ACCOUNT: undefined;
  readonly LAST_SUPER_ADMIN: undefined;
}

/** The error of any refusal. */
export type IamError = ErrorBodies<IamErrorCode, IamErrorDetails>;

// ─── Error codes ───────────────────────────────────────

/** The refusals the administration console adds. Names, statuses and details are those its specification fixes. */
export const ADM_ERROR_CODES = [
  /** The e-mail address given belongs to another person, in any letter case. */
  'PERSON_EMAIL_TAKEN',
  /** The manager named is deactivated. */
  'PERSON_MANAGER_NOT_ACTIVE',
  /** The manager named is the person themselves, or reports to them directly or through others. */
  'PERSON_MANAGER_LOOP',
  /** A save was made from a copy of the person that has since been changed. */
  'PERSON_CHANGED',
  /** The import file cannot be read, its header is wrong, it holds nobody, or it holds too many people. */
  'IMPORT_FILE_INVALID',
  /** On import, the fresh check differs from the preview that was confirmed; nothing was applied. */
  'IMPORT_PREVIEW_CHANGED',
  /** An entry that is not of the organisation's list, or a retired entry newly chosen. Details: `PersonOrgNotValidDetails`. */
  'PERSON_ORG_NOT_VALID',
  /** Another entry under the same parent already has this name or code, in any letter case. Details: `OrgUnitTakenDetails`. */
  'ORG_UNIT_TAKEN',
  /** An entry that people or entries below it use cannot be removed; retire it instead. */
  'ORG_UNIT_IN_USE',
  /** The structure was saved from a copy that has since been changed. Details: `OrgStructureStaleDetails`. */
  'ORG_STRUCTURE_STALE',
  /** Two levels would share a name or a plural, in any letter case. Details: `OrgLevelTakenDetails`. */
  'ORG_LEVEL_TAKEN',
  /** A level that holds entries was left out of the list saved; it is removed by its own route. Details: `OrgLevelInUseDetails`. */
  'ORG_LEVEL_IN_USE',
  /** Levels that hold entries keep their order; only an empty level moves. */
  'ORG_LEVEL_FIXED',
  /** A new level above existing entries, with nothing said of how it is filled. Details: `OrgLevelNeedsFillDetails`. */
  'ORG_LEVEL_NEEDS_FILL',
  /** Removing the level would leave two entries with one name under one parent. Details: `OrgLevelClashDetails`. */
  'ORG_LEVEL_CLASH',
] as const;
export type AdmErrorCode = (typeof ADM_ERROR_CODES)[number];

/** The one HTTP status each code is answered with. */
export const ADM_ERROR_STATUS: Readonly<Record<AdmErrorCode, number>> = {
  PERSON_EMAIL_TAKEN: 409,
  PERSON_MANAGER_NOT_ACTIVE: 409,
  PERSON_MANAGER_LOOP: 409,
  PERSON_CHANGED: 409,
  IMPORT_FILE_INVALID: 400,
  IMPORT_PREVIEW_CHANGED: 409,
  PERSON_ORG_NOT_VALID: 422,
  ORG_UNIT_TAKEN: 409,
  ORG_UNIT_IN_USE: 409,
  ORG_STRUCTURE_STALE: 409,
  ORG_LEVEL_TAKEN: 409,
  ORG_LEVEL_IN_USE: 409,
  ORG_LEVEL_FIXED: 409,
  ORG_LEVEL_NEEDS_FILL: 409,
  ORG_LEVEL_CLASH: 409,
};

/** Details of `PERSON_ORG_NOT_VALID`: the field at fault, by its path in the request. */
export interface PersonOrgNotValidDetails {
  readonly field: 'unitId';
}

/** Details of `ORG_UNIT_TAKEN`: which of the two is taken. */
export interface OrgUnitTakenDetails {
  readonly field: 'name' | 'code';
}

/** Details of `PERSON_EMAIL_TAKEN`: the field at fault, by its path in the request. */
export interface PersonEmailTakenDetails {
  readonly field: 'email';
}

/** Details of `PERSON_MANAGER_NOT_ACTIVE`: the field at fault, by its path in the request. */
export interface PersonManagerNotActiveDetails {
  readonly field: 'managerId';
}

/** Details of `PERSON_MANAGER_LOOP`: the chain that makes the loop. */
export interface PersonManagerLoopDetails {
  /** Display names from the manager named, upward through each recorded manager, to the person themselves: "Ben", "Aisha", "Farah" for "Ben already reports to Farah through Aisha". One name where the manager named is the person. */
  readonly chain: readonly string[];
}

/** Which fault a refused import file has. */
export const IMPORT_FILE_INVALID_REASONS = [
  /** Not valid UTF-8, or not readable as CSV text. */
  'UNREADABLE',
  /** The header lacks one of the nine columns, or has another. */
  'HEADER_INVALID',
  /** A header and no row of people. */
  'NO_ROWS',
  /** More than `PEOPLE_IMPORT_MAX_ROWS` rows of people. */
  'TOO_MANY_ROWS',
] as const;
export type ImportFileInvalidReason =
  (typeof IMPORT_FILE_INVALID_REASONS)[number];

/** Details of `IMPORT_FILE_INVALID`: which fault, and the columns or the limit it concerns. No row was checked. */
export interface ImportFileInvalidDetails {
  readonly reason: ImportFileInvalidReason;
  /** For `HEADER_INVALID`: the columns the header lacks. Empty otherwise. */
  readonly missingColumns: readonly PeopleImportColumn[];
  /** For `HEADER_INVALID`: the headings the file has beyond the nine, as the file writes them. Empty otherwise. */
  readonly unexpectedColumns: readonly string[];
  /** For `TOO_MANY_ROWS`: the limit. `null` otherwise. */
  readonly maxRows: number | null;
}

/** Details of `IMPORT_PREVIEW_CHANGED`: the fresh outcome of every row, to be shown in place of the preview that was confirmed. */
export interface ImportPreviewChangedDetails {
  readonly preview: PeopleImportPreview;
}

/** The details each code carries; `undefined` where it carries none. */
export interface AdmErrorDetails {
  readonly PERSON_EMAIL_TAKEN: PersonEmailTakenDetails;
  readonly PERSON_MANAGER_NOT_ACTIVE: PersonManagerNotActiveDetails;
  readonly PERSON_MANAGER_LOOP: PersonManagerLoopDetails;
  readonly PERSON_CHANGED: undefined;
  readonly IMPORT_FILE_INVALID: ImportFileInvalidDetails;
  readonly IMPORT_PREVIEW_CHANGED: ImportPreviewChangedDetails;
  readonly PERSON_ORG_NOT_VALID: PersonOrgNotValidDetails;
  readonly ORG_UNIT_TAKEN: OrgUnitTakenDetails;
  readonly ORG_UNIT_IN_USE: undefined;
  readonly ORG_STRUCTURE_STALE: OrgStructureStaleDetails;
  readonly ORG_LEVEL_TAKEN: OrgLevelTakenDetails;
  readonly ORG_LEVEL_IN_USE: OrgLevelInUseDetails;
  readonly ORG_LEVEL_FIXED: undefined;
  readonly ORG_LEVEL_NEEDS_FILL: OrgLevelNeedsFillDetails;
  readonly ORG_LEVEL_CLASH: OrgLevelClashDetails;
}

/** The error of any refusal. */
export type AdmError = ErrorBodies<AdmErrorCode, AdmErrorDetails>;
