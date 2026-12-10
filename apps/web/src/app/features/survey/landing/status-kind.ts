import type { AssignmentStatus } from '@orbit360/contract';
import type { StatusKind } from '../../../shared/ui';

/** The status pill each assignment status is drawn as. */
export const STATUS_KIND: Readonly<Record<AssignmentStatus, StatusKind>> = {
  PENDING: 'not-started',
  IN_PROGRESS: 'in-progress',
  SUBMITTED: 'submitted',
};
