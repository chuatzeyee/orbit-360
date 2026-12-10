import type { AssignmentId } from '@orbit360/contract';

// The addresses of this feature's pages, as router commands, a new list at each call. survey.routes.ts declares
// the same three; a link or a navigation takes its address from here.

export const MY_SURVEYS_ADDRESS = '/survey';

/** The form for one ratee, or the read-only view of a submitted one. */
export function formAddress(assignmentId: AssignmentId): string[] {
  return [MY_SURVEYS_ADDRESS, 'assignments', assignmentId];
}

/** The confirmation of a submitted assignment. */
export function submittedAddress(assignmentId: AssignmentId): string[] {
  return [...formAddress(assignmentId), 'submitted'];
}
