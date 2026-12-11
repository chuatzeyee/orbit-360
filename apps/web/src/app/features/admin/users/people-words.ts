import { can } from '../../../core/backend/capabilities';
// Every word the people directory says: headings, ledes, labels, buttons, the
// sentences of its dialogs and its states. The page is called People, and where a
// person works is their Division, Branch and Unit, of which only the
// Division is shown beside a name. Each function is given plain names and figures
// read from the server.

import { type OrgUnitRef, orgUnitLabel } from '@orbit360/contract';
import { counted } from './stand-ins';

// ─── The list ───────────────────────────────────────────────────────────────

export const LIST = {
  title: 'People',
  lede: (total: number, deactivated: number): string =>
    [
      counted(total, 'person', 'people'),
      deactivated > 0 ? `${deactivated} deactivated` : '',
    ]
      .filter(Boolean)
      .join(', '),
  add: 'Add person',
  addSeveral: 'Add several',
  find: 'Find people',
  search: 'Search by name, username or e-mail address',
  searchHint: 'Name, username or e-mail address',
  searchButton: 'Search',
  role: 'Role',
  anyRole: 'All roles',
  status: 'Status',
  statusChoices: {
    ACTIVE: 'Active',
    DEACTIVATED: 'Deactivated',
    ALL: 'All',
  },
  division: 'Division',
  anyDivision: 'All divisions',
  order: 'Order by',
  /** The phone's one control for the three menus, and how many of them narrow the list. */
  filters: 'Filter and order',
  filtersSet: (count: number): string => `${count} set`,
  orders: {
    displayName: 'Name',
    username: 'Username',
    division: 'Division',
  },
  directions: { asc: 'A to Z', desc: 'Z to A' },
  reportsTo: (manager: string | null): string =>
    manager
      ? `People who report to ${manager}`
      : 'People who report to one manager',
  caption: 'People',
  columns: {
    name: 'Name',
    email: 'E-mail address',
    division: 'Division',
    jobTitle: 'Job title',
    manager: 'Manager',
    role: 'Role',
    status: 'Status',
    open: 'Open',
  },
  loading: 'Loading people',
  nobodyMatches: 'No people match',
  nobodyMatchesNext: 'Check the spelling, or include deactivated people.',
  clear: 'Clear search and filters',
  nobodyYet: 'No people yet',
  nobodyYetNext: 'People appear here once they are added.',
  failed: 'People could not be loaded.',
  tryAgain: 'Try again',
} as const;

/** What stands where a person has no Division, job title or manager recorded. */
export const NONE = {
  value: 'None',
  manager: 'No manager',
  deactivated: 'deactivated',
  /** Beside an entry of the organisation list that has been retired. */
  retired: 'retired',
} as const;

/**
 * An entry of the organisation list as an administrator reads it: its
 * label, marked where it has been retired. "Human
 * Resources (HRD)"; "Old Unit (OLD) (retired)".
 */
export function orgUnitWord(unit: OrgUnitRef): string {
  const label = orgUnitLabel(unit);
  return unit.isActive ? label : `${label} (${NONE.retired})`;
}

// ─── One person ─────────────────────────────────────────────────────────────

export const PERSON = {
  loading: 'Loading person',
  details: 'Details',
  reportingLine: 'Reporting line',
  account: 'Account',
  username: 'Username',
  displayName: 'Display name',
  email: 'E-mail address',
  organisation: 'Organisation',
  division: 'Division',
  branch: 'Branch',
  unit: 'Unit',
  jobTitle: 'Job title',
  role: 'Role',
  manager: 'Manager',
  directReports: 'Direct reports',
  status: 'Status',
  nobodyReports: 'None',
  reportCount: (count: number): string => counted(count, 'person', 'people'),
  firstListed: (shown: number): string => `First ${shown} by name`,
  seeAllReports: (count: number): string => `See all ${count} people`,
  locked: 'Locked',
  temporaryPassword: 'Temporary password',
  /** For a person added who has not signed in yet: the link is theirs to be sent. */
  pendingNext: (email: string): string =>
    `They sign in with the Google account for ${email}`,
  copyLink: 'Copy sign-in link',
  linkCopied: 'Sign-in link copied. Send it to them',
  linkNotCopied: (link: string): string =>
    `The link could not be copied. It is ${link}`,
  edit: 'Edit details',
  changeRoleTo: 'Change role to',
  changeRole: 'Change role',
  roleChanged: (person: string, role: string): string =>
    `${person} is now ${role}`,
  roleNotChanged: 'The role could not be changed.',
  resetPassword: 'Reset password',
  deactivate: 'Deactivate',
  withdraw: 'Withdraw invitation',
  reactivate: 'Reactivate',
  /** Asked before a person is taken out: what it does, in one line. */
  askDeactivate: (person: string): string =>
    `Deactivate ${person}? They can no longer sign in here, and what they have answered stays`,
  askWithdraw: (person: string): string =>
    `Withdraw the invitation of ${person}? They can no longer join with it`,
  yesDeactivate: 'Yes, deactivate',
  yesWithdraw: 'Yes, withdraw',
  keep: 'Keep',
  deactivated: (person: string): string => `${person} is deactivated`,
  withdrawn: (person: string): string =>
    `The invitation of ${person} is withdrawn`,
  reactivated: (person: string): string => `${person} is active again`,
  activeNotChanged: 'That could not be done.',
  notManageable: 'Only a super administrator can change this account.',
  ownAccount: 'Your own account.',
  ownManaged:
    'Your own account. Only a super administrator can change it.',
  notFound: 'Person not found',
  notFoundNext: 'Check the address and try again.',
  toPeople: 'Back to People',
  failed: 'This person could not be loaded.',
  tryAgain: 'Try again',
} as const;

// ─── The form: adding a person, and editing details ─────────────────────────

export const FORM = {
  addTitle: 'Add person',
  // On the platform a person joins by their own act, after signing in; a
  // backend without accounts lists them to sign in as at once.
  addLede: can('workspaces')
    ? 'They join once they sign in with that Google address and accept the invitation.'
    : 'They can be chosen on the sign-in page straight away.',
  editTitle: 'Edit details',
  editLede: 'The username cannot be changed.',
  usernameHint:
    '3 to 64 letters, digits, full stops, hyphens or underscores. Cannot be changed later.',
  displayNameHint: 'Full name, as others see it.',
  managerHint: 'Somebody already in the organisation',
  managerPlaceholder: 'Name or username',
  lineSub: 'The manager can read their released reports.',
  organisationSub: 'Only the Division is shown beside their name.',
  noDivision: 'No Division',
  noBranch: 'No Branch',
  noUnit: 'No Unit',
  branchHint: 'Choose a Division first.',
  unitHint: 'Choose a Branch first.',
  organisationFailed:
    'The organisation list could not be loaded. Only what is recorded can be kept.',
  noManager: 'No manager chosen.',
  loading: 'Loading form',
  rolesFailed: 'Roles could not be loaded.',
  chooseRole: 'Choose a role',
  add: 'Add person',
  save: 'Save changes',
  cancel: 'Cancel',
  required: {
    username: 'Enter a username.',
    displayName: 'Enter a display name.',
    email: 'Enter an e-mail address.',
    role: 'Choose a role.',
  },
  problems: (count: number): string =>
    count === 1
      ? 'Fix 1 field, then save again.'
      : `Fix ${count} fields, then save again.`,
  nothingChanged: 'No changes to save.',
  saved: 'Changes saved',
  added: 'Person added',
  nowRecorded: (value: string | null): string =>
    `Now recorded: ${value ?? 'none'}`,
  addFailed: 'The person could not be added.',
  addUnknown: {
    title: 'It is not known whether the person was added.',
    next: 'Check People before you try again.',
  },
  saveFailed: 'The changes could not be saved.',
} as const;

// ─── The dialogs ────────────────────────────────────────────────────────────

export const TEMPORARY_PASSWORD = {
  heading: (person: string): string => `Temporary password for ${person}`,
  username: 'Username',
  password: 'Temporary password',
  copy: 'Copy password',
  copied: 'Password copied',
  notCopied: 'The password could not be copied. Select it and copy it.',
  passedOn: 'I have passed it on',
} as const;

export const MANAGER_CHANGE = {
  heading: (person: string): string => `Change ${person}’s manager?`,
  /** Who can and cannot read the person's released reports from now on. */
  consequence: (
    person: string,
    before: string | null,
    after: string | null,
  ): string =>
    [
      after
        ? `${after} will be able to read ${person}’s released reports.`
        : `${person} will have no manager.`,
      before
        ? after
          ? `${before} can no longer read them.`
          : `${before} can no longer read ${person}’s released reports.`
        : '',
    ]
      .filter(Boolean)
      .join(' '),
  confirm: 'Change manager',
  keep: (before: string | null): string =>
    before ? `Keep ${before}` : 'Keep no manager',
} as const;

export const RESET_PASSWORD = {
  heading: (person: string): string => `Reset ${person}’s password?`,
  consequence: (person: string): string =>
    `${person} is signed out everywhere and the current password stops working. You get a temporary password to pass on.`,
  confirm: 'Reset password',
  keep: 'Keep the current password',
  deactivated: {
    title: 'This account is deactivated, so its password cannot be reset.',
    next: 'Reactivate the account first.',
  },
  failed: 'The password could not be reset.',
  unknown: {
    title: 'It is not known whether the password was reset.',
    next: 'If this page now shows a temporary password, reset it again to see the new one.',
  },
} as const;

// ─── Adding several people ──────────────────────────────────────────────────

const people = (count: number): string =>
  count === 1 ? '1 person' : `${count} people`;

export const BULK = {
  title: 'Add several people',
  lede: 'Paste a list, one person a line. Each joins once they sign in with that Google address and accept the invitation.',
  paste: 'People',
  pasteHint:
    'Name, Google address, role, their manager’s address and job title, separated by tabs or commas. Rows copied from a spreadsheet paste as they are',
  example:
    'Role is Staff unless you write Manager, HR administrator or Super administrator. Someone named as a manager in the list becomes a Manager',
  /** The list is added whole or not at all: rows to correct are said beside the count. */
  read: (count: number, toCorrect = 0): string =>
    toCorrect > 0
      ? `${people(count)} read, ${toCorrect} to correct before any is added`
      : `${people(count)} read`,
  line: 'Line',
  name: 'Name',
  email: 'Google address',
  role: 'Role',
  manager: 'Manager',
  jobTitle: 'Job title',
  room: (have: number, allowed: number, adding: number): string =>
    adding > 0
      ? `Your organisation has ${have} of the ${allowed} people the free service allows. This list adds ${adding}`
      : `Your organisation has ${have} of the ${allowed} people the free service allows`,
  add: (count: number): string =>
    count > 0 ? `Add ${people(count)}` : 'Add people',
  cancel: 'Cancel',
  failed: 'The people could not be added.',
  failedNext: 'Nobody was added. Try again in a moment.',
  addedHeading: (count: number): string => `${people(count)} added`,
  passOn:
    'Pass each person their sign-in link and the Google account to use',
  copy: 'Copy sign-in link',
  copyFor: (name: string): string => `Copy the sign-in link for ${name}`,
  copyAll: 'Copy all',
  copied: (count: number): string =>
    count === 1 ? 'Sign-in link copied' : `${count} sign-in links copied`,
  notCopied: 'That could not be copied. Try again',
  signInLine: (name: string, address: string, email: string): string =>
    `${name}: sign in at ${address} with the Google account ${email}`,
  toPeople: 'Back to People',
  more: 'Add more',
} as const;
