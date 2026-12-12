import { deleteOnOf, purposeOf } from './data-protection';
import type {
  CycErrorCode,
  CycErrorDetails,
  CycleAssignmentSummary,
  CycleDetail,
  DateOnly,
  InvalidAssignmentFinding,
  RaterGroupType,
  UserId,
} from '@orbit360/contract';
import {
  cycleAssignmentMapper,
  cycleAssignmentRules,
  cycleGenerationPlan,
  cycleMapper,
  cycleState,
} from '@orbit360/engine';
import { notFound, refuse, type Refusal } from '../../answers';
import { byName, byText } from '../../query';
import type { AssignmentRow, CycleRow, ReadState, UserRow } from '../state';
import { assignmentsOf } from './cycles';
import { personRowOf, userOf } from './people';

/**
 * What the cycle operations read and say in common: one cycle in full, an
 * assignment as an administrator is shown it, the facts the engine's rules
 * judge by, and each refusal in its one wording. An assignment is read with
 * its status and nothing else of the rater's work: no time of saving or
 * submitting, no counter and no answer has a place here.
 */

const MESSAGES: Readonly<Record<CycErrorCode, string>> = {
  CYCLE_NAME_TAKEN: 'A cycle with this name already exists.',
  CYCLE_SURVEY_VERSION_NOT_AVAILABLE:
    'This survey version cannot be used for a cycle.',
  CYCLE_SURVEY_VERSION_FIXED:
    'The survey version is fixed once the cycle has assignments.',
  CYCLE_NOT_DRAFT: 'This can be changed only while the cycle is a draft.',
  CYCLE_ARCHIVED: 'This cycle is archived and cannot be changed.',
  CYCLE_TRANSITION_NOT_ALLOWED: 'The cycle is not in a state that allows this.',
  CYCLE_HAS_NO_RATEES: 'Choose reviewees before generating assignments.',
  CYCLE_NOT_READY: 'The cycle is not ready to be activated.',
  CYCLE_SMALL_GROUPS_NOT_CONFIRMED:
    'Confirm each group whose feedback can never be shown, then activate again.',
  CYCLE_PERSON_NOT_AVAILABLE:
    'A person named does not exist or is deactivated.',
  ASSIGNMENT_RATEE_NOT_IN_CYCLE: 'That person is not a reviewee of this cycle.',
  ASSIGNMENT_RATER_GROUP_NOT_IN_USE:
    'This cycle does not use that rater group.',
  ASSIGNMENT_SELF_RULE_BROKEN:
    'A self-assessment is given by the reviewee alone, and nobody reviews themselves in another rater group.',
  ASSIGNMENT_RELATIONSHIP_NOT_HELD:
    'The reporting line does not give that relationship between the two people.',
  ASSIGNMENT_ALREADY_EXISTS:
    'The reviewer already has an assignment for this reviewee in the cycle.',
  ASSIGNMENT_UPLOAD_FILE_INVALID: 'The file cannot be used.',
  ASSIGNMENT_UPLOAD_ROWS_IN_ERROR:
    'Nothing was added, because a row of the file is in error.',
  CYCLE_RESULTS_NOT_READY: 'The results of this cycle are not ready.',
  CYCLE_RESULTS_ALREADY_RELEASED: 'The results have already been released.',
  CYCLE_RESULTS_NOT_RELEASED: 'The results are not released.',
};

/** A refusal of the cycle operations: the code, its one message and the details the code defines. */
export function cycleRefusal<Code extends CycErrorCode>(
  code: Code,
  ...details: CycErrorDetails[Code] extends undefined
    ? []
    : [CycErrorDetails[Code]]
): Refusal {
  return (
    refuse as (code: Code, message: string, ...rest: unknown[]) => Refusal
  )(code, MESSAGES[code], ...details);
}

/** The cycle an address names, or `NOT_FOUND`. */
export function cycleOf(state: ReadState, cycleId: string): CycleRow {
  const cycle = state.cycles.find(({ id }) => id === cycleId);
  if (!cycle) {
    throw notFound();
  }
  return cycle;
}

/** Refuses a cycle that is not in the state the operation needs, an archived one as archived before anything else. */
export function requireState(cycle: CycleRow, need: cycleState.Need): void {
  const code = cycleState.codeForWrongState(need, cycle.status);
  if (code === null) {
    return;
  }
  throw code === 'CYCLE_ARCHIVED'
    ? cycleRefusal(code)
    : cycleRefusal(code, { status: cycle.status });
}

/** The cycle's rater groups in use. */
export const groupsInUseOf = (cycle: CycleRow): ReadonlySet<RaterGroupType> =>
  new Set(cycle.raterGroups.map(({ groupType }) => groupType));

/** The identifiers of the cycle's ratees. */
export function rateeIdsOf(state: ReadState, cycleId: string): UserId[] {
  return state.cycleRatees
    .filter((row) => row.cycleId === cycleId)
    .map(({ userId }) => userId);
}

/** The cycle's ratees as people, by display name. */
export function rateesOf(state: ReadState, cycleId: string): UserRow[] {
  return rateeIdsOf(state, cycleId)
    .flatMap((userId) => userOf(state, userId) ?? [])
    .sort((a, b) => byName(a.displayName, b.displayName) || byText(a.id, b.id));
}

/** The directory as the engine's rules read it: who is active and who their recorded manager is. */
export function peopleForRules(
  state: ReadState,
): cycleAssignmentRules.PeopleForRules {
  return new Map(
    state.users.map((user) => [
      user.id,
      { isActive: user.isActive, managerId: user.managerId },
    ]),
  );
}

/** How many assignments each rater group holds. */
export function countByGroup(
  assignments: readonly AssignmentRow[],
): Map<RaterGroupType, number> {
  const counts = new Map<RaterGroupType, number>();
  for (const { raterGroupType } of assignments) {
    counts.set(raterGroupType, (counts.get(raterGroupType) ?? 0) + 1);
  }
  return counts;
}

const personOf = (state: ReadState, id: string | null) => {
  const user = userOf(state, id);
  return user ? personRowOf(state, user) : null;
};

function versionRefOf(state: ReadState, cycle: CycleRow) {
  const version = state.surveyVersions.find(
    ({ id }) => id === cycle.surveyVersionId,
  );
  if (!version) {
    throw new Error('A cycle is bound to a questionnaire version not kept.');
  }
  return {
    id: version.id,
    title: version.definition.title,
    versionNumber: version.versionNumber,
  };
}

const dateOf = (moment: string | null): Date | null =>
  moment === null ? null : new Date(moment);

/** One cycle in full, as every operation that changes a cycle answers: the cycle as it now stands. */
export function detailOf(
  state: ReadState,
  cycle: CycleRow,
  today: DateOnly,
): CycleDetail {
  const assignments = assignmentsOf(state, cycle.id);
  const asked = new Set(assignments.map(({ rateeId }) => rateeId));
  const rateeIds = rateeIdsOf(state, cycle.id);
  const createdBy = personOf(state, cycle.createdById);
  if (!createdBy) {
    throw new Error('A cycle names a creator not kept.');
  }
  return cycleMapper.toCycleDetail(
    {
      id: cycle.id,
      name: cycle.name,
      status: cycle.status,
      startDate: new Date(`${cycle.startDate}T00:00:00.000Z`),
      endDate: new Date(`${cycle.endDate}T00:00:00.000Z`),
      resultsStatus: cycle.resultsStatus,
      resultsComputedAt: dateOf(cycle.resultsComputedAt),
      resultsReleased: cycle.resultsReleased,
      createdAt: new Date(cycle.createdAt),
      surveyVersion: versionRefOf(state, cycle),
      purpose: purposeOf(cycle),
      deleteOn: deleteOnOf(state, cycle),
      coach: cycle.coach === true,
      description: cycle.description,
      activatedAt: dateOf(cycle.activatedAt),
      closedAt: dateOf(cycle.closedAt),
      archivedAt: dateOf(cycle.archivedAt),
      resultsReleaseChangedAt: dateOf(cycle.resultsReleaseChangedAt),
      raterGroups: cycle.raterGroups,
      createdBy,
      activatedBy: personOf(state, cycle.activatedById),
      closedBy: personOf(state, cycle.closedById),
      archivedBy: personOf(state, cycle.archivedById),
      resultsReleaseChangedBy: personOf(state, cycle.resultsReleaseChangedById),
    },
    {
      assignmentCount: assignments.length,
      submittedAssignmentCount: assignments.filter(
        ({ status }) => status === 'SUBMITTED',
      ).length,
      rateeCount: rateeIds.length,
      rateesWithoutAssignmentsCount: rateeIds.filter((id) => !asked.has(id))
        .length,
      assignmentCountByGroup: countByGroup(assignments),
    },
    today,
  );
}

/** An assignment as an administrator is shown it: who, about whom, in which group, and how far along. */
export function assignmentSummaryOf(
  state: ReadState,
  assignment: AssignmentRow,
): CycleAssignmentSummary {
  const rater = personOf(state, assignment.raterId);
  const ratee = personOf(state, assignment.rateeId);
  if (!rater || !ratee) {
    throw new Error('An assignment names a person not kept.');
  }
  return cycleAssignmentMapper.toCycleAssignmentSummary({
    id: assignment.id,
    raterGroupType: assignment.raterGroupType,
    status: assignment.status,
    reviewSessionId: assignment.reviewSessionId,
    rater,
    ratee,
  });
}

/** Each assignment that no longer satisfies the rules, named as the list names it, by ratee and then rater. */
export function invalidFindingsOf(
  state: ReadState,
  invalid: readonly cycleGenerationPlan.InvalidAssignment[],
): InvalidAssignmentFinding[] {
  return invalid
    .flatMap(({ assignment, reasons }) => {
      const row = state.assignments.find(({ id }) => id === assignment.id);
      return row
        ? [{ assignment: assignmentSummaryOf(state, row), reasons }]
        : [];
    })
    .sort(
      (a, b) =>
        byName(
          a.assignment.ratee.displayName,
          b.assignment.ratee.displayName,
        ) ||
        byName(
          a.assignment.rater.displayName,
          b.assignment.rater.displayName,
        ) ||
        byText(a.assignment.id, b.assignment.id),
    );
}
