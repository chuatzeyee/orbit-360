// Every word the Organisation page says: its heading, the names of
// the three levels, its buttons, the sentences of its dialog and its states. Each
// function is given plain names and figures read from the server.

import type { OrgUnitLevel } from '@orbit360/contract';
import { counted } from '../users/stand-ins';

export const ORGANISATION = {
  title: 'Organisation',
  caption: 'The organisation list',
  level: {
    DIVISION: 'Division',
    BRANCH: 'Branch',
    UNIT: 'Unit',
  } satisfies Record<OrgUnitLevel, string>,
  add: {
    DIVISION: 'Add Division',
    BRANCH: 'Add Branch',
    UNIT: 'Add Unit',
  } satisfies Record<OrgUnitLevel, string>,
  /** Where the new entry goes: "Add Branch to DELIVERY". */
  addTo: (level: OrgUnitLevel, parent: string): string =>
    `${ORGANISATION.add[level]} to ${parent}`,
  name: 'Name',
  code: 'Code',
  save: 'Save',
  cancel: 'Cancel',
  edit: 'Rename',
  retire: 'Retire',
  restore: 'Restore',
  remove: 'Remove',
  retired: 'Retired',
  people: (count: number): string => counted(count, 'person', 'people'),
  required: {
    name: 'Enter a name.',
    code: 'Enter a code.',
  },
  tooLong: (most: number): string => `Use no more than ${most} characters.`,
  codeInvalid: 'Use letters, digits, & or - only.',
  removeHeading: (label: string): string => `Remove ${label}?`,
  removeConsequence: 'It cannot be brought back.',
  keep: 'Keep it',
  added: (label: string): string => `${label} added`,
  saved: 'Changes saved',
  retiredDone: (label: string): string => `${label} retired`,
  restoredDone: (label: string): string => `${label} restored`,
  removed: (label: string): string => `${label} removed`,
  addFailed: 'The entry could not be added.',
  saveFailed: 'The changes could not be saved.',
  removeFailed: 'The entry could not be removed.',
  loading: 'Loading the organisation',
  failed: 'The organisation could not be loaded.',
  tryAgain: 'Try again',
  nothingYet: 'No Divisions yet',
  nothingInside: {
    DIVISION: 'No Branches yet',
    BRANCH: 'No Units yet',
    UNIT: '',
  } satisfies Record<OrgUnitLevel, string>,
} as const;
