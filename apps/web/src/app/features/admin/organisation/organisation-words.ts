// Every word the Organisation page says of its own: its heading, its buttons,
// the sentences of its dialog and its states. The names of the levels are the
// organisation's, read through the one lookup (`structureWords`). Each
// function is given plain names and figures read from the server.

import { counted } from '../users/stand-ins';

export const ORGANISATION = {
  title: 'Organisation',
  caption: 'The organisation list',
  /** An organisation that has no levels has no list to keep. */
  noLevels: 'No levels',
  addLevel: 'Add level',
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
} as const;
