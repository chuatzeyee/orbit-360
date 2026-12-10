import {
  REVIEW_SESSION_MIN_MEMBERS,
  type ReviewSessionId,
  type UserId,
} from '@orbit360/contract';
import { cycleGroupingRules } from '@orbit360/engine';
import type {
  AssignmentRow,
  DemoState,
  ReadState,
  ReviewSessionRow,
} from '../state';
import { userOf } from './people';

/**
 * Review sessions follow assignments: whenever a draft's assignments change,
 * each rater's assignments about other people are divided again by the
 * engine's rule, in the same change. This is the one writer of review
 * sessions and of an assignment's place in one. It reads no status, no time
 * and no answer.
 */

/** How many review sessions a change made, removed and left as they were. */
export interface GroupingCounts {
  readonly created: number;
  readonly removed: number;
  readonly unchanged: number;
}

function groupableOf(
  state: ReadState,
  assignment: AssignmentRow,
): cycleGroupingRules.GroupableAssignment {
  const cycle = state.cycles.find(({ id }) => id === assignment.cycleId);
  return {
    id: assignment.id,
    raterGroupType: assignment.raterGroupType,
    rateeName: userOf(state, assignment.rateeId)?.displayName ?? '',
    createdAt: new Date(assignment.createdAt ?? cycle?.createdAt ?? 0),
  };
}

/**
 * The grouping one rater is to have. An automatic one is generated again; one
 * arranged by hand keeps its review sessions, renumbered, and loses any that
 * would be left with a single member.
 */
function targetOf(
  state: ReadState,
  mine: readonly AssignmentRow[],
  held: readonly ReviewSessionRow[],
): cycleGroupingRules.SessionMembers[] {
  if (!held.some((session) => session.adjustedByHand)) {
    return cycleGroupingRules.generateGrouping(
      mine.map((each) => groupableOf(state, each)),
    );
  }
  return held
    .map((session) =>
      cycleGroupingRules.positionsOf(
        mine
          .filter((each) => each.reviewSessionId === session.id)
          .map((each) => groupableOf(state, each)),
      ),
    )
    .filter((members) => members.length >= REVIEW_SESSION_MIN_MEMBERS);
}

/**
 * Brings the review sessions of these raters, or of every rater of the cycle,
 * into line with their assignments. A review session that is kept is not
 * touched, so a second call with nothing changed writes nothing.
 */
export function bringIntoLine(
  draft: DemoState,
  cycleId: string,
  raters: readonly string[] | 'EVERY_RATER',
  newId: () => ReviewSessionId,
): GroupingCounts {
  const inScope = (raterId: string): boolean =>
    raters === 'EVERY_RATER' || raters.includes(raterId);
  const assignments = draft.assignments.filter(
    (each) =>
      each.cycleId === cycleId &&
      each.raterGroupType !== 'SELF' &&
      inScope(each.raterId),
  );
  const sessions = draft.reviewSessions.filter(
    (each) => each.cycleId === cycleId && inScope(each.raterId),
  );

  const removed = new Set<string>();
  const placed = new Map<string, { id: ReviewSessionId; position: number }>();
  const created: ReviewSessionRow[] = [];
  let unchanged = 0;

  const raterIds = new Set<UserId>([
    ...assignments.map(({ raterId }) => raterId),
    ...sessions.map(({ raterId }) => raterId),
  ]);
  for (const raterId of raterIds) {
    const mine = assignments.filter((each) => each.raterId === raterId);
    const held = sessions.filter((each) => each.raterId === raterId);
    const diff = cycleGroupingRules.diffGrouping(
      held.map((session) => ({
        id: session.id,
        members: mine
          .filter((each) => each.reviewSessionId === session.id)
          .map((each) => ({
            assignmentId: each.id,
            position: each.sessionPosition ?? 0,
          })),
      })),
      targetOf(draft, mine, held),
    );
    diff.removed.forEach(({ id }) => removed.add(id));
    unchanged += diff.kept.length;
    for (const members of diff.created) {
      const id = newId();
      created.push({
        id,
        cycleId: cycleId as ReviewSessionRow['cycleId'],
        raterId,
        adjustedByHand: held.some((session) => session.adjustedByHand),
      });
      members.forEach((assignmentId, index) =>
        placed.set(assignmentId, { id, position: index + 1 }),
      );
    }
  }

  if (removed.size > 0 || created.length > 0) {
    draft.reviewSessions = [
      ...draft.reviewSessions.filter(({ id }) => !removed.has(id)),
      ...created,
    ];
    draft.assignments = draft.assignments.map((each) => {
      const place = placed.get(each.id);
      if (place) {
        return {
          ...each,
          reviewSessionId: place.id,
          sessionPosition: place.position,
        };
      }
      return each.reviewSessionId !== null && removed.has(each.reviewSessionId)
        ? { ...each, reviewSessionId: null, sessionPosition: null }
        : each;
    });
  }
  return { created: created.length, removed: removed.size, unchanged };
}
