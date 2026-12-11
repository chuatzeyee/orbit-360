import type {
  CyclePurpose,
  DataRequest,
  DataRequestKind,
  DataRequestOutcome,
} from '@orbit360/contract';
import { formatDateOnly } from '../../shared/ui';

// The fixed words of personal data, written once. Labels only: a sentence is kept
// for a refusal and for the notice, which is a legal notice.

export const DATA_PROTECTION = {
  title: 'Data protection',
  officer: 'Officer',
  noOfficer: 'Not named yet',
  nameOfficer: 'Name one in Organisation settings',
  saveSettings: 'Save data protection',
  retentionRule:
    'A cycle keeps the period it started with. A shorter period also shortens cycles already started.',
  keptFor: 'Kept for',
  database: 'Database',
  singapore: 'Singapore',
  download: 'Download my data',
  access: 'Ask for access',
  correction: 'Ask for a correction',
  send: 'Send',
  cancel: 'Cancel',
  mine: 'My requests',
  all: 'Requests',
  none: 'None',
  note: 'Note',
  save: 'Save',
  saved: 'Saved',
  retention: 'Keep closed cycles for',
  officerName: 'Data protection officer',
  officerEmail: 'Officer e-mail',
  officerPhone: 'Officer telephone',
  inSingapore: 'This organisation is in Singapore',
  accept: 'Accept',
  failed: 'That could not be done. Try again in a moment',
  loadFailed: 'This page could not be loaded',
  tryAgain: 'Try again',
} as const;

export const REQUEST_KIND: Readonly<Record<DataRequestKind, string>> = {
  ACCESS: 'Access',
  CORRECTION: 'Correction',
};

export const OUTCOME_ACTION: Readonly<Record<DataRequestOutcome, string>> = {
  DONE: 'Answered',
  PARTLY: 'Partly',
  REFUSED: 'Refused',
};

export const PURPOSE_LABEL: Readonly<Record<CyclePurpose, string>> = {
  DEVELOPMENT: 'Development',
  APPRAISAL: 'Appraisal',
  BOTH: 'Development and appraisal',
};

export const months = (count: number): string => `${count} months`;

/** "Open, due 12 Jan", "Answered", "Partly answered" or "Refused". */
export function requestStatus(
  request: Pick<DataRequest, 'status' | 'dueOn'>,
): string {
  switch (request.status) {
    case 'OPEN':
      return `Open, due ${formatDateOnly(request.dueOn)}`;
    case 'DONE':
      return 'Answered';
    case 'PARTLY':
      return 'Partly answered';
    case 'REFUSED':
      return 'Refused';
  }
}
