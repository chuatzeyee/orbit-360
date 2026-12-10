import type {
  AssignmentInvalidReason,
  RaterGroupType,
} from '@orbit360/contract';
import {
  byPair,
  pairKey,
  stillValid,
  type Candidate,
  type ExistingAssignment,
  type PeopleForRules,
} from './assignment-rules';
import { inFixedOrder } from './cycle-configuration';

/**
 * The rule, generation, as a pure plan: from the groups
 * a cycle uses, its ratee list, the reporting line and the assignments it
 * holds, what to create, what to remove, what stays, and what no longer
 * satisfies the rules. No database and no clock; the service applies it.
 */

export interface GenerationInput {
  readonly groupsInUse: ReadonlySet<RaterGroupType>;
  /** The cycle's ratee list. */
  readonly rateeIds: readonly string[];
  /**
   * The directory as it stands: every ratee, every ratee's recorded manager,
   * every person whose recorded manager is a ratee, and the rater of every
   * assignment the cycle holds.
   */
  readonly people: PeopleForRules;
  readonly existing: readonly ExistingAssignment[];
}

/** What generation does in one rater group. */
export interface GroupPlan {
  readonly raterGroupType: RaterGroupType;
  readonly addedCount: number;
  readonly removedCount: number;
  readonly unchangedCount: number;
}

/** An assignment that stays and no longer satisfies the rules, with every reason. */
export interface InvalidAssignment {
  readonly assignment: ExistingAssignment;
  readonly reasons: readonly AssignmentInvalidReason[];
}

export interface GenerationPlan {
  readonly toCreate: readonly Candidate[];
  /** Removed before anything is created, so that a pair is free for its new group. */
  readonly toRemove: readonly ExistingAssignment[];
  /** One entry for each rater group the cycle uses, in the fixed order. */
  readonly groups: readonly GroupPlan[];
  /** The active ratees with no recorded manager, where the cycle uses the manager group. */
  readonly rateesWithoutManagerCount: number;
  readonly invalid: readonly InvalidAssignment[];
}

const sameGroupKey = ({ raterId, rateeId, raterGroupType }: Candidate) =>
  `${pairKey(raterId, rateeId)}:${raterGroupType}`;

/** The self, manager and direct-report assignments that should exist. `PEER` is never among them. */
function called(input: GenerationInput): Candidate[] {
  const { groupsInUse, people } = input;
  const activeRatees = input.rateeIds.filter(
    (rateeId) => people.get(rateeId)?.isActive === true,
  );
  const reportsByManager = new Map<string, string[]>();
  for (const [id, person] of people) {
    if (person.isActive && person.managerId !== null) {
      reportsByManager.set(person.managerId, [
        ...(reportsByManager.get(person.managerId) ?? []),
        id,
      ]);
    }
  }

  return activeRatees.flatMap((rateeId) => {
    const managerId = people.get(rateeId)?.managerId ?? null;
    const hasActiveManager =
      managerId !== null && people.get(managerId)?.isActive === true;
    return [
      ...(groupsInUse.has('SELF')
        ? [{ raterId: rateeId, rateeId, raterGroupType: 'SELF' as const }]
        : []),
      ...(groupsInUse.has('MANAGER') && hasActiveManager
        ? [{ raterId: managerId, rateeId, raterGroupType: 'MANAGER' as const }]
        : []),
      ...(groupsInUse.has('DIRECT_REPORT')
        ? (reportsByManager.get(rateeId) ?? []).map((raterId) => ({
            raterId,
            rateeId,
            raterGroupType: 'DIRECT_REPORT' as const,
          }))
        : []),
    ];
  });
}

/** How many of the assignments are of the group. */
const countOf = (
  assignments: readonly Candidate[],
  raterGroupType: RaterGroupType,
): number =>
  assignments.filter((each) => each.raterGroupType === raterGroupType).length;

/** Active ratees with no manager on record, where the manager group is in use. */
function rateesWithoutManager(input: GenerationInput): number {
  return input.groupsInUse.has('MANAGER')
    ? input.rateeIds.filter((rateeId) => {
        const ratee = input.people.get(rateeId);
        return ratee?.isActive === true && ratee.managerId === null;
      }).length
    : 0;
}

export function planGeneration(input: GenerationInput): GenerationPlan {
  const wanted = called(input);
  const wantedKeys = new Set(wanted.map(sameGroupKey));

  // A peer is the administrator's choice and is never removed.
  const toRemove = input.existing.filter(
    (assignment) =>
      assignment.raterGroupType !== 'PEER' &&
      !wantedKeys.has(sameGroupKey(assignment)),
  );
  const removed = new Set(toRemove.map((assignment) => assignment.id));
  const staying = input.existing.filter(
    (assignment) => !removed.has(assignment.id),
  );
  // A pair that keeps an assignment gets no second one: where that one is a
  // peer in the way, it is reported below as no longer valid.
  const stayingPairs = byPair(staying);
  const toCreate = wanted.filter(
    ({ raterId, rateeId }) => !stayingPairs.has(pairKey(raterId, rateeId)),
  );

  return {
    toCreate,
    toRemove,
    groups: inFixedOrder([...input.groupsInUse], (group) => group).map(
      (raterGroupType) => ({
        raterGroupType,
        addedCount: countOf(toCreate, raterGroupType),
        removedCount: countOf(toRemove, raterGroupType),
        unchangedCount: countOf(staying, raterGroupType),
      }),
    ),
    rateesWithoutManagerCount: rateesWithoutManager(input),
    invalid: staying
      .map((assignment) => ({
        assignment,
        reasons: stillValid(assignment, input.people),
      }))
      .filter(({ reasons }) => reasons.length > 0),
  };
}
