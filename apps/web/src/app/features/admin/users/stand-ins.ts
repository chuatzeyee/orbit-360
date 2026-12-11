// STAND-INS for shared parts: the labels of enumerated values, the status
// vocabulary and the words for counts, which belong in `shared/ui/labels/` and
// `shared/ui/words/`. When the shared parts exist, every import of this file is
// pointed at them, and nothing else changes.

import type {
  CycleStatus,
  RaterGroupType,
  RaterProgressState,
  UserRole,
} from '@orbit360/contract';
import type { StatusShape } from '../../../shared/ui';

/** A role in words: plain text, never a colour. */
export const ROLE_WORD: Readonly<Record<UserRole, string>> = {
  SUPER_ADMIN: 'Super administrator',
  HR_ADMIN: 'HR administrator',
  MANAGER: 'Manager',
  STAFF: 'Staff',
};

/** A rater group as an administration screen names it. */
export const RATER_GROUP_WORD: Readonly<Record<RaterGroupType, string>> = {
  SELF: 'Self',
  MANAGER: 'Manager',
  PEER: 'Peers',
  DIRECT_REPORT: 'Direct reports',
};

/** How far a reviewer has got ("Part-way" is the accepted design's word). */
export const RATER_PROGRESS_WORD: Readonly<Record<RaterProgressState, string>> =
  {
    FINISHED: 'Finished',
    PART_DONE: 'Part-way',
    NOT_STARTED: 'Not started',
  };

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

/**
 * A person's account: active, or deactivated. On the platform a person who
 * was added and has not yet accepted the invitation is pending: that is all
 * an administrator is told, whether or not the address has signed in.
 */
export function personStatusWord(
  isActive: boolean,
  isPending = false,
): StatusWord {
  if (!isActive) {
    return { shape: 'hollow', word: 'Deactivated' };
  }
  return isPending
    ? { shape: 'half', word: 'Pending' }
    : { shape: 'filled', word: 'Active' };
}

/** Whether the platform says this person has not accepted yet. A backend without accounts never says so. */
export function isPending(person: object | null | undefined): boolean {
  return (person as { isPending?: unknown } | null)?.isPending === true;
}

const UP_TO_TEN = [
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
];

/** A count that opens a sentence: a word from one to ten, a figure otherwise. */
export function countWord(count: number): string {
  return UP_TO_TEN[count - 1] ?? String(count);
}

/** "1 person", "154 people": the figure with the singular for one and the plural otherwise. */
export function counted(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

const NO_BREAK_SPACE = '\u00a0';

/** "604 of 956", bound so that it is never broken across two lines. */
export function outOf(part: number, whole: number): string {
  return [part, 'of', whole].join(NO_BREAK_SPACE);
}
