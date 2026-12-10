// STAND-IN for two shared parts: the labels of enumerated values and the status
// vocabulary, which belong in `shared/ui/labels/`. The words and shapes are those of
// the design, and of the stand-in for the same parts
// (`features/admin/users/stand-ins.ts`). When the shared parts exist, every import of
// this file is pointed at them, and nothing else changes.

import type {
  AssignmentStatus,
  CycleStatus,
  RaterGroupType,
} from '@orbit360/contract';
import type { Group, StatusKind, StatusShape } from '../../../shared/ui';

/** A status as the one vocabulary draws it: a shape and a word. */
export interface StatusWord {
  readonly shape: StatusShape;
  readonly word: string;
}

export const CYCLE_STATUS_WORD: Readonly<Record<CycleStatus, StatusWord>> = {
  DRAFT: { shape: 'hollow', word: 'Draft' },
  ACTIVE: { shape: 'half', word: 'Active' },
  CLOSED: { shape: 'filled', word: 'Closed' },
  ARCHIVED: { shape: 'plain', word: 'Archived' },
};

export const ASSIGNMENT_STATUS_WORD: Readonly<
  Record<AssignmentStatus, StatusWord>
> = {
  PENDING: { shape: 'hollow', word: 'Not started' },
  IN_PROGRESS: { shape: 'half', word: 'In progress' },
  SUBMITTED: { shape: 'filled', word: 'Submitted' },
};

/** A rater group as an administration screen names it. */
export const RATER_GROUP_WORD: Readonly<Record<RaterGroupType, string>> = {
  SELF: 'Self',
  MANAGER: 'Manager',
  PEER: 'Peers',
  DIRECT_REPORT: 'Direct reports',
};

// ─── Luminous: each status by name, with its hue and glyph ──

/** The cycle's state as a named status pill: Active carries the live dot. */
export const CYCLE_STATUS_KIND: Readonly<Record<CycleStatus, StatusKind>> = {
  DRAFT: 'draft',
  ACTIVE: 'active',
  CLOSED: 'closed',
  ARCHIVED: 'archived',
};

export const ASSIGNMENT_STATUS_KIND: Readonly<
  Record<AssignmentStatus, StatusKind>
> = {
  PENDING: 'not-started',
  IN_PROGRESS: 'in-progress',
  SUBMITTED: 'submitted',
};

/** A rater group as the shared marks name it: one hue and one glyph each, everywhere. */
export const RATER_GROUP_MARK: Readonly<Record<RaterGroupType, Group>> = {
  SELF: 'self',
  MANAGER: 'manager',
  PEER: 'peer',
  DIRECT_REPORT: 'report',
};
