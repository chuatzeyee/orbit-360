import type { CanMatchFn } from '@angular/router';
import { backendMode, type BackendMode } from './backend-mode';

/** What one backend can do that another cannot. A control is drawn only where its capability is held. */
export const CAPABILITIES = [
  /** Reset password, unlock, change password. */
  'passwords',
  /** Several reviewees in one form. */
  'reviewSessions',
  'surveyPictures',
  /** Spreadsheet and PDF files; a CSV file is made by both. */
  'spreadsheetAndPdfExport',
  /** Publishing a design with no block for every comment: the platform shows every comment or publishes nothing. */
  'designsLeavingCommentsOut',
  /** Another report template for a cycle that has started: the platform fixes it at the start. */
  'templateChangeAfterStart',
  /** The report builder: drafts and publication. */
  'templateAuthoring',
  /** The organisation switcher, invitations, unlinking, the organisation part of settings. */
  'workspaces',
  /** Adding several people from a pasted list. */
  'bulkPeople',
  /** Both policies are linked from the footer, written or not. */
  'policiesAlwaysLinked',
] as const;
export type Capability = (typeof CAPABILITIES)[number];

const FIXTURE: ReadonlySet<Capability> = new Set<Capability>([
  'policiesAlwaysLinked',
  'passwords',
  'reviewSessions',
  'surveyPictures',
  'spreadsheetAndPdfExport',
  'designsLeavingCommentsOut',
  'templateChangeAfterStart',
  'templateAuthoring',
]);

// The builder needs the design functions of migrations 0050 to 0054.
const PLATFORM: ReadonlySet<Capability> = new Set<Capability>([
  'workspaces',
  'templateAuthoring',
  'bulkPeople',
]);

/** Nobody is signed in: the account's own pages are the platform's, and nothing else is held. */
const NONE: ReadonlySet<Capability> = new Set<Capability>([]);

export function capabilitiesOf(mode: BackendMode): ReadonlySet<Capability> {
  return mode === 'platform' ? PLATFORM : mode === 'fixture' ? FIXTURE : NONE;
}

/** Whether this tab's backend holds the capability. */
export function can(capability: Capability): boolean {
  return capabilitiesOf(backendMode()).has(capability);
}

/** A route that exists only where the capability is held. */
export function has(capability: Capability): CanMatchFn {
  return () => can(capability);
}
