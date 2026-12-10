import type { AssignmentStatus, CycleStatus, ErrorCode } from '@orbit360/contract';
import { ApiFailure } from '../../../core/api/api-failure';

/**
 * The modes of the page of a form. The page is in
 * exactly one. Only `EDITABLE` accepts input. "Paused" is not a value of its own: it
 * is `EDITABLE` while the sign-in session has ended, behind the dialog.
 */
export type FormMode =
  | 'LOADING'
  | 'EDITABLE'
  | 'READ_ONLY'
  | 'CYCLE_CLOSED'
  | 'CLOSED_WHILE_EDITING'
  | 'NOT_FOUND'
  | 'CANNOT_BE_SHOWN'
  | 'FAILED_TO_LOAD';

/**
 * The mode of a form that the server has sent (transitions F2 and F3). It can be
 * filled in while its cycle is active and it is not submitted; otherwise it is read.
 */
export function modeOf(
  status: AssignmentStatus,
  cycle: CycleStatus,
): 'EDITABLE' | 'READ_ONLY' {
  return cycle === 'ACTIVE' && status !== 'SUBMITTED'
    ? 'EDITABLE'
    : 'READ_ONLY';
}

// Trying again can cure these, and nothing else.
const MAY_PASS: readonly ErrorCode[] = [
  'INTERNAL_ERROR',
  'SERVICE_UNAVAILABLE',
  'RATE_LIMITED',
];

/** Whether a call failed for a reason that may pass: no answer at all, or one of the three codes. */
export function mayPass(failure: unknown): boolean {
  return !(failure instanceof ApiFailure) || MAY_PASS.includes(failure.code);
}

/**
 * The mode a refusal leads to, chosen by its code and never by its message. While the form is being opened every failure leads to a mode. While
 * it is being edited, `null` means that the form stays as it is: the save is tried
 * again, or the page says that it could not be saved.
 */
export function modeAfter(failure: unknown, during: 'OPENING'): FormMode;
export function modeAfter(failure: unknown, during: 'EDITING'): FormMode | null;
export function modeAfter(
  failure: unknown,
  during: 'OPENING' | 'EDITING',
): FormMode | null {
  const code = failure instanceof ApiFailure ? failure.code : null;
  if (during === 'OPENING') {
    switch (code) {
      // A malformed identifier in the address names no form either.
      case 'NOT_FOUND':
      case 'VALIDATION_FAILED':
        return 'NOT_FOUND';
      case 'ASSIGNMENT_CYCLE_CLOSED':
        return 'CYCLE_CLOSED';
      case 'SURVEY_VERSION_UNREADABLE':
        return 'CANNOT_BE_SHOWN';
      default:
        return 'FAILED_TO_LOAD';
    }
  }
  switch (code) {
    case 'ASSIGNMENT_CYCLE_CLOSED':
      return 'CLOSED_WHILE_EDITING';
    case 'ASSIGNMENT_ALREADY_SUBMITTED':
      return 'READ_ONLY';
    case 'NOT_FOUND':
      return 'NOT_FOUND';
    default:
      return null;
  }
}
