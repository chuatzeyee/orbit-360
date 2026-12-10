import type { CanMatchFn } from '@angular/router';
import { backendMode, type BackendMode } from './backend-mode';

/** What a backend can do that the other cannot. A control is drawn only where its capability is held. */
export const CAPABILITIES = [
  /** The demonstration's footer line, its reset, the list of invented people. */
  'demoTools',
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
  /** The workspace switcher, invitations, unlinking, the workspace part of settings. */
  'workspaces',
] as const;
export type Capability = (typeof CAPABILITIES)[number];

const DEMO: ReadonlySet<Capability> = new Set<Capability>([
  'demoTools',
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
]);

export function capabilitiesOf(mode: BackendMode): ReadonlySet<Capability> {
  return mode === 'platform' ? PLATFORM : DEMO;
}

/** Whether this tab's backend holds the capability. */
export function can(capability: Capability): boolean {
  return capabilitiesOf(backendMode()).has(capability);
}

/** A route that exists only where the capability is held. */
export function has(capability: Capability): CanMatchFn {
  return () => can(capability);
}
