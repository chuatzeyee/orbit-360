import type {
  AssignmentInvalidReason,
  RaterGroupType,
} from '@orbit360/contract';

/**
 * The rule, the rules of a valid assignment, defined once
 * for every way one is made or judged: adding one, generation, the readiness
 * check and the upload. No database and no clock.
 *
 * The first point, that the cycle is a draft, is the gate's. The
 * database holds some of these rules a second time; a check that fires there
 * is a defect in this file.
 */

/** The points of the rule a candidate can break, in the order in which the route tests them. */
export const RULE_BREACHES = [
  'PERSON_NOT_AVAILABLE',
  'GROUP_NOT_IN_USE',
  'RATEE_NOT_IN_CYCLE',
  'SELF_RULE_BROKEN',
  'RELATIONSHIP_NOT_HELD',
  'ALREADY_ASSIGNED',
] as const;
export type RuleBreach = (typeof RULE_BREACHES)[number];

/** Who gives feedback on whom, in which rater group. */
export interface Candidate {
  readonly raterId: string;
  readonly rateeId: string;
  readonly raterGroupType: RaterGroupType;
}

/** An assignment the cycle holds. */
export interface ExistingAssignment extends Candidate {
  readonly id: string;
}

/** A person as the directory has them now. */
export interface PersonForRules {
  readonly isActive: boolean;
  readonly managerId: string | null;
}

/** Every person the candidates name, by identifier. A person not in the map does not exist. */
export type PeopleForRules = ReadonlyMap<string, PersonForRules>;

export interface CycleFactsForRules {
  readonly groupsInUse: ReadonlySet<RaterGroupType>;
  readonly rateeIds: ReadonlySet<string>;
  readonly people: PeopleForRules;
  /** The assignments the cycle holds, by `pairKey` of rater and ratee. */
  readonly existing: ReadonlyMap<string, ExistingAssignment>;
}

/** The key of an ordered pair of rater and ratee: a cycle holds at most one assignment for it. */
export function pairKey(raterId: string, rateeId: string): string {
  return `${raterId}>${rateeId}`;
}

/** The assignments of a cycle by `pairKey`. */
export function byPair(
  assignments: readonly ExistingAssignment[],
): Map<string, ExistingAssignment> {
  return new Map(
    assignments.map((assignment) => [
      pairKey(assignment.raterId, assignment.rateeId),
      assignment,
    ]),
  );
}

/**
 * What the reporting line records between two people: `MANAGER` where the
 * rater is the ratee's recorded manager, `DIRECT_REPORT` where the ratee is
 * the rater's, `null` where neither is the other's.
 */
export function recordedRelationship(
  raterId: string,
  rateeId: string,
  people: PeopleForRules,
): 'MANAGER' | 'DIRECT_REPORT' | null {
  if (people.get(rateeId)?.managerId === raterId) {
    return 'MANAGER';
  }
  return people.get(raterId)?.managerId === rateeId ? 'DIRECT_REPORT' : null;
}

/** The relationship the rater group states is the one the reporting line records. `SELF` states none. */
function relationshipHolds(
  { raterId, rateeId, raterGroupType }: Candidate,
  people: PeopleForRules,
): boolean {
  const recorded = recordedRelationship(raterId, rateeId, people);
  switch (raterGroupType) {
    case 'SELF':
      return true;
    case 'PEER':
      return recorded === null;
    default:
      return recorded === raterGroupType;
  }
}

/** In `SELF` the rater is the ratee; in every other group the rater is not the ratee. */
function selfRuleHolds({
  raterId,
  rateeId,
  raterGroupType,
}: Candidate): boolean {
  return (raterGroupType === 'SELF') === (raterId === rateeId);
}

const isActive = (id: string, people: PeopleForRules): boolean =>
  people.get(id)?.isActive === true;

/** Every point of the rule the candidate breaks, in the fixed order; empty when it may be created. */
export function judge(
  candidate: Candidate,
  facts: CycleFactsForRules,
): readonly RuleBreach[] {
  const { raterId, rateeId, raterGroupType } = candidate;
  const broken: Readonly<Record<RuleBreach, boolean>> = {
    PERSON_NOT_AVAILABLE:
      !isActive(raterId, facts.people) || !isActive(rateeId, facts.people),
    GROUP_NOT_IN_USE: !facts.groupsInUse.has(raterGroupType),
    RATEE_NOT_IN_CYCLE: !facts.rateeIds.has(rateeId),
    SELF_RULE_BROKEN: !selfRuleHolds(candidate),
    RELATIONSHIP_NOT_HELD: !relationshipHolds(candidate, facts.people),
    ALREADY_ASSIGNED: facts.existing.has(pairKey(raterId, rateeId)),
  };
  return RULE_BREACHES.filter((breach) => broken[breach]);
}

/**
 * Points 3 and 6 judged again for an assignment that exists: the two that
 * events outside the cycle can undo. Empty when it still
 * satisfies the rules.
 */
export function stillValid(
  assignment: Candidate,
  people: PeopleForRules,
): readonly AssignmentInvalidReason[] {
  const reasons: AssignmentInvalidReason[] = [];
  if (!isActive(assignment.raterId, people)) {
    reasons.push('RATER_DEACTIVATED');
  }
  if (!isActive(assignment.rateeId, people)) {
    reasons.push('RATEE_DEACTIVATED');
  }
  if (!relationshipHolds(assignment, people)) {
    reasons.push('RELATIONSHIP_NOT_HELD');
  }
  return reasons;
}
