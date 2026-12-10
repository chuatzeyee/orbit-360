import type { AssignmentId, ReviewSessionId, UserId } from '@orbit360/contract';
import type { AnswerColumns } from '../../answers/stored-answer';
import { assignmentRecord } from '../../testing/records';
import type {
  MemberRecord,
  ReviewSessionRecord,
  SavedAnswerRow,
} from '../review-session.mapper';

/**
 * TEST DATA ONLY: stored rows as the review session's query selects them.
 * The people are those of the worked example: Koh Jun Wei
 * rates Lim Jia Hui, who reports to him, and three peers. Their positions
 * are those of the rule: the ratee he manages first, then the peers by name.
 */

export const KOH = 'e2000000-0000-4000-8000-000000000010' as UserId;
export const SESSION_ID =
  'ab000000-0000-4000-8000-000000000001' as ReviewSessionId;

const memberId = (position: number) =>
  `f0000000-0000-4000-8000-00000000001${position}` as AssignmentId;

/** The four members, by the ratee's given name. */
export const MEMBERS = {
  lim: memberId(1),
  nurul: memberId(2),
  rajesh: memberId(3),
  tan: memberId(4),
} as const;

type Given = Parameters<typeof assignmentRecord>[0];

const PEER = {
  raterGroupType: 'PEER',
  raterGroup: { isAnonymous: true, minResponses: 3 },
} as const;

/** One member, not started, at the position given. */
export function memberRecord(
  position: number,
  given: Given = {},
): MemberRecord {
  return {
    ...assignmentRecord({ id: memberId(position), ...given }),
    sessionPosition: position,
  };
}

/** The four members of the worked example, each changed as `given` says. */
export function fourMembers(
  given: Partial<Record<keyof typeof MEMBERS, Given>> = {},
  cycle: NonNullable<Given>['cycle'] = {},
): MemberRecord[] {
  return [
    memberRecord(1, {
      ratee: { displayName: 'Lim Jia Hui' },
      cycle,
      ...given.lim,
    }),
    memberRecord(2, {
      ...PEER,
      ratee: { displayName: 'Nurul Huda' },
      cycle,
      ...given.nurul,
    }),
    memberRecord(3, {
      ...PEER,
      ratee: { displayName: 'Rajesh Kumar' },
      cycle,
      ...given.rajesh,
    }),
    memberRecord(4, {
      ...PEER,
      ratee: { displayName: 'Tan Wei Ling' },
      cycle,
      ...given.tan,
    }),
  ];
}

/** Koh's review session of four, in an active cycle due on 4 Dec 2026. */
export function sessionRecord(
  assignments: readonly MemberRecord[] = fourMembers(),
): ReviewSessionRecord {
  return { id: SESSION_ID, cycle: assignments[0].cycle, assignments };
}

/** One stored answer with the time it was saved. */
export function savedRow(
  questionId: string,
  given: Partial<AnswerColumns>,
  savedAt = '2026-11-26T02:42:00.000Z',
): SavedAnswerRow {
  return {
    questionId,
    numericValue: null,
    textValue: null,
    selectedOptionIds: null,
    ...given,
    savedAt: new Date(savedAt),
  };
}
