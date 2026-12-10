import {
  REVIEW_SESSION_MAX_MEMBERS,
  REVIEW_SESSION_MIN_MEMBERS,
  type RaterGroupType,
} from '@orbit360/contract';

/**
 * The rules as pure functions: how one rater's
 * non-self assignments are divided into review sessions, in what order, and
 * what a change to a grouping keeps, removes and makes. No database.
 */

/** A non-self assignment of one rater, with what the order of the rule reads. */
export interface GroupableAssignment {
  readonly id: string;
  readonly raterGroupType: RaterGroupType;
  /** The ratee's display name. */
  readonly rateeName: string;
  readonly createdAt: Date;
}

/** A review session as it is stored: its members with their positions. */
export interface StoredSession {
  readonly id: string;
  readonly members: ReadonlyArray<{
    readonly assignmentId: string;
    readonly position: number;
  }>;
}

/** A review session as a grouping proposes it: its members' assignments, the first in position 1. */
export type SessionMembers = readonly string[];

/**
 * The sizes of the review sessions of a rater with `count` non-self
 * assignments. The fewest that hold at most five each, differing in size by
 * at most one, the larger first; none for nought or one.
 */
export function sessionSizes(count: number): number[] {
  if (count < REVIEW_SESSION_MIN_MEMBERS) {
    return [];
  }
  const sessions = Math.ceil(count / REVIEW_SESSION_MAX_MEMBERS);
  const larger = count % sessions;
  return Array.from({ length: sessions }, (_, index) =>
    index < larger ? Math.ceil(count / sessions) : Math.floor(count / sessions),
  );
}

/** Those the rater rates as manager, then as peer, then as direct report. */
const GROUP_ORDER: readonly RaterGroupType[] = [
  'MANAGER',
  'PEER',
  'DIRECT_REPORT',
];

/**
 * By rater group; then by the ratee's name without regard to letter
 * case; then by the time the assignment was created; then by identifier, so
 * that the order is total.
 */
export function compareForGrouping(
  a: GroupableAssignment,
  b: GroupableAssignment,
): number {
  return (
    GROUP_ORDER.indexOf(a.raterGroupType) -
      GROUP_ORDER.indexOf(b.raterGroupType) ||
    a.rateeName.localeCompare(b.rateeName, 'en', { sensitivity: 'accent' }) ||
    a.createdAt.getTime() - b.createdAt.getTime() ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

/** A rater's assignments in the order of the rule. A self-assessment passed in is left out: it is in no review session. */
export function orderForGrouping(
  assignments: readonly GroupableAssignment[],
): GroupableAssignment[] {
  return assignments
    .filter((assignment) => assignment.raterGroupType !== 'SELF')
    .sort(compareForGrouping);
}

/** Generation: consecutive runs of the order of the rule, of the sizes of the rule. */
export function generateGrouping(
  assignments: readonly GroupableAssignment[],
): SessionMembers[] {
  const ordered = orderForGrouping(assignments).map(({ id }) => id);
  let taken = 0;
  return sessionSizes(ordered.length).map((size) =>
    ordered.slice(taken, (taken += size)),
  );
}

/** The members of one review session in the order of the rule: the first takes position 1. */
export function positionsOf(
  members: readonly GroupableAssignment[],
): SessionMembers {
  return orderForGrouping(members).map(({ id }) => id);
}

/** One rater's review sessions in the order of each one's first member by the rule. */
export function orderSessions(
  sessions: ReadonlyArray<readonly GroupableAssignment[]>,
): GroupableAssignment[][] {
  return sessions
    .map((members) => orderForGrouping(members))
    .filter((members) => members.length > 0)
    .sort((a, b) => compareForGrouping(a[0], b[0]));
}

/**
 * What a change to one rater's grouping does. A review session is kept when
 * the target holds the same members in the same positions, and is then not
 * touched at all; every other stored one is removed and every other target
 * is made anew.
 */
export function diffGrouping(
  current: readonly StoredSession[],
  target: readonly SessionMembers[],
): {
  readonly kept: StoredSession[];
  readonly removed: StoredSession[];
  readonly created: SessionMembers[];
} {
  const asStored = (session: StoredSession) =>
    [...session.members]
      .sort((a, b) => a.position - b.position)
      .map(({ assignmentId, position }) => `${position}:${assignmentId}`)
      .join(',');
  const asTarget = (members: SessionMembers) =>
    members
      .map((assignmentId, index) => `${index + 1}:${assignmentId}`)
      .join(',');

  const wanted = new Set(target.map(asTarget));
  const held = new Set(current.map(asStored));
  return {
    kept: current.filter((session) => wanted.has(asStored(session))),
    removed: current.filter((session) => !wanted.has(asStored(session))),
    created: target.filter((members) => !held.has(asTarget(members))),
  };
}
