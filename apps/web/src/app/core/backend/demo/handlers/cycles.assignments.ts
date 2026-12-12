import {
  ASSIGNMENT_STATUSES,
  RATER_GROUP_TYPES,
  type AddAssignmentRequest,
  type AddCycleRateesRequest,
  type AddCycleRateesResult,
  type AssignmentGenerationResult,
  type AssignmentId,
  type CycleAssignmentSummary,
  type CycleId,
  type CycleRateeSummary,
  type IsoDateTime,
  type NoContent,
  type OrgUnitId,
  type Page,
  type ReviewSessionId,
  type UserId,
} from '@orbit360/contract';
import {
  cycleAssignmentMapper,
  cycleAssignmentRules,
  cycleGenerationPlan,
  cycleMapper,
  cycleState,
  userPersonPlaceRules,
} from '@orbit360/engine';
import { notFound } from '../../answers';
import { read, write, type WriteContext } from '../context';
import {
  assignmentSummaryOf,
  countByGroup,
  cycleOf,
  cycleRefusal,
  groupsInUseOf,
  invalidFindingsOf,
  peopleForRules,
  rateeIdsOf,
  rateesOf,
  requireState,
} from '../logic/cycle-reads';
import { assignmentsOf } from '../logic/cycles';
import { bringIntoLine } from '../logic/grouping';
import { personRowOf, userOf } from '../logic/people';
import {
  aListOf,
  anId,
  oneOfThese,
  readBody,
  readNoBody,
} from '../logic/request-body';
import {
  PAGING,
  byName,
  byText,
  holds,
  identifier,
  oneOf,
  pageOf,
  pageWindow,
  readQuery,
  searchText,
} from '../../query';
import type { ModuleRoutes } from '../registry';
import type { AssignmentRow, CycleRow, ReadState } from '../state';

/**
 * Who is reviewed in a cycle and who reviews them. The list of reviewees and
 * the assignments change only while the cycle is a draft: once it is active
 * the set of raters is fixed. An assignment is shown with its status and
 * nothing else of the rater's work.
 */

const iso = (moment: Date): IsoDateTime => moment.toISOString() as IsoDateTime;

/** The draft an address names, or the refusal for a cycle that is no longer one. */
function draftOf(state: ReadState, cycleId: string): CycleRow {
  const cycle = cycleOf(state, cycleId);
  requireState(cycle, cycleState.A_DRAFT_TO_CHANGE);
  return cycle;
}

/** The refusal for the first point of the assignment rule a candidate breaks, with the details its code defines. */
function breachRefusal(
  breach: cycleAssignmentRules.RuleBreach,
  { raterId, rateeId }: AddAssignmentRequest,
  facts: cycleAssignmentRules.CycleFactsForRules,
) {
  switch (breach) {
    case 'PERSON_NOT_AVAILABLE': {
      const named = [...new Set([raterId, rateeId])];
      return cycleRefusal('CYCLE_PERSON_NOT_AVAILABLE', {
        notFoundUserIds: named.filter((id) => !facts.people.has(id)),
        deactivatedUserIds: named.filter(
          (id) => facts.people.get(id)?.isActive === false,
        ),
      });
    }
    case 'GROUP_NOT_IN_USE':
      return cycleRefusal('ASSIGNMENT_RATER_GROUP_NOT_IN_USE');
    case 'RATEE_NOT_IN_CYCLE':
      return cycleRefusal('ASSIGNMENT_RATEE_NOT_IN_CYCLE');
    case 'SELF_RULE_BROKEN':
      return cycleRefusal('ASSIGNMENT_SELF_RULE_BROKEN');
    case 'RELATIONSHIP_NOT_HELD':
      return cycleRefusal('ASSIGNMENT_RELATIONSHIP_NOT_HELD', {
        recordedRaterGroupType: cycleAssignmentRules.recordedRelationship(
          raterId,
          rateeId,
          facts.people,
        ),
      });
    case 'ALREADY_ASSIGNED': {
      const existing = facts.existing.get(
        cycleAssignmentRules.pairKey(raterId, rateeId),
      );
      if (!existing) {
        throw new Error('An assignment said to exist is not kept.');
      }
      return cycleRefusal('ASSIGNMENT_ALREADY_EXISTS', {
        assignmentId: existing.id as AssignmentId,
        raterGroupType: existing.raterGroupType,
      });
    }
  }
}

/** A new assignment of a draft: nothing saved, nothing submitted, in no review session yet. */
function newAssignment(
  context: WriteContext,
  cycleId: CycleId,
  candidate: cycleAssignmentRules.Candidate,
): AssignmentRow {
  return {
    id: context.newId<AssignmentId>(),
    cycleId,
    raterId: candidate.raterId as UserId,
    rateeId: candidate.rateeId as UserId,
    raterGroupType: candidate.raterGroupType,
    status: 'PENDING',
    submittedAt: null,
    saveCounter: 0,
    reviewSessionId: null,
    sessionPosition: null,
    createdAt: iso(context.now),
  };
}

const groupOrder = (assignment: AssignmentRow): number =>
  RATER_GROUP_TYPES.indexOf(assignment.raterGroupType);

export const assignmentRoutes: ModuleRoutes = {
  // The reviewees by display name, each with their recorded manager and the
  // raters assigned in each rater group the cycle uses. It holds raters
  // assigned and never what has been submitted.
  'GET /cycles/:cycleId/ratees': read(
    'HR_ADMIN',
    ({ state, params, query }): Page<CycleRateeSummary> => {
      const asked = readQuery(query, {
        ...PAGING,
        search: searchText,
        unitId: identifier<OrgUnitId>(),
      });
      const cycle = cycleOf(state, params['cycleId']);
      const groups = cycle.raterGroups.map(cycleMapper.toGroupInUse);
      const assignments = assignmentsOf(state, cycle.id);
      const within =
        asked.unitId === undefined
          ? null
          : userPersonPlaceRules.treeOf(asked.unitId, state.orgUnits);
      const rows = rateesOf(state, cycle.id)
        .filter((ratee) => holds(ratee.displayName, asked.search))
        .filter(
          (ratee) =>
            within === null ||
            (ratee.unitId !== null && within.has(ratee.unitId)),
        )
        .map((ratee) => {
          const manager = userOf(state, ratee.managerId);
          return cycleAssignmentMapper.toCycleRateeSummary(
            {
              user: {
                ...personRowOf(state, ratee),
                manager: manager ? personRowOf(state, manager) : null,
              },
            },
            groups,
            countByGroup(
              assignments.filter(({ rateeId }) => rateeId === ratee.id),
            ),
          );
        });
      return pageOf(rows, pageWindow(asked));
    },
  ),

  // Adds named people to a draft's list, all or none. A person already on
  // the list is counted and left alone. Adding a reviewee makes no assignment.
  'POST /cycles/:cycleId/ratees': write(
    'HR_ADMIN',
    (context): AddCycleRateesResult => {
      const { state, params } = context;
      const { userIds } = readBody<AddCycleRateesRequest>(context.body, {
        userIds: aListOf(anId, { min: 1, distinctBy: (id) => id }),
      });
      const cycle = draftOf(state, params['cycleId']);
      const notFoundUserIds = userIds.filter((id) => !userOf(state, id));
      const deactivatedUserIds = userIds.filter(
        (id) => userOf(state, id)?.isActive === false,
      );
      if (notFoundUserIds.length > 0 || deactivatedUserIds.length > 0) {
        throw cycleRefusal('CYCLE_PERSON_NOT_AVAILABLE', {
          notFoundUserIds,
          deactivatedUserIds,
        });
      }
      const onList = new Set(rateeIdsOf(state, cycle.id));
      const toAdd = userIds.filter((id) => !onList.has(id));
      if (toAdd.length > 0) {
        state.cycleRatees = [
          ...state.cycleRatees,
          ...toAdd.map((userId) => ({ cycleId: cycle.id, userId })),
        ];
        context.audit({
          action: 'CYCLE_RATEES_CHANGED',
          entityType: 'CYCLE',
          entityId: cycle.id,
          entityLabel: cycle.name,
          facts: { addedCount: toAdd.length, removedCount: 0 },
        });
      }
      return {
        addedCount: toAdd.length,
        alreadyOnListCount: userIds.length - toAdd.length,
      };
    },
  ),

  // By the reviewee's name, then the rater group in its fixed order, then
  // the reviewer's name. Each assignment is shown with its status only.
  'GET /cycles/:cycleId/assignments': read(
    'HR_ADMIN',
    ({ state, params, query }): Page<CycleAssignmentSummary> => {
      const asked = readQuery(query, {
        ...PAGING,
        search: searchText,
        rateeId: identifier<UserId>(),
        raterId: identifier<UserId>(),
        raterGroupType: oneOf(RATER_GROUP_TYPES),
        status: oneOf(ASSIGNMENT_STATUSES),
      });
      const cycle = cycleOf(state, params['cycleId']);
      const nameOf = (id: string) => userOf(state, id)?.displayName ?? '';
      const rows = assignmentsOf(state, cycle.id)
        .filter(
          (each) =>
            (asked.rateeId === undefined || each.rateeId === asked.rateeId) &&
            (asked.raterId === undefined || each.raterId === asked.raterId) &&
            (asked.raterGroupType === undefined ||
              each.raterGroupType === asked.raterGroupType) &&
            (asked.status === undefined || each.status === asked.status) &&
            (holds(nameOf(each.rateeId), asked.search) ||
              holds(nameOf(each.raterId), asked.search)),
        )
        .sort(
          (a, b) =>
            byName(nameOf(a.rateeId), nameOf(b.rateeId)) ||
            groupOrder(a) - groupOrder(b) ||
            byName(nameOf(a.raterId), nameOf(b.raterId)) ||
            byText(a.id, b.id),
        )
        .map((each) => assignmentSummaryOf(state, each));
      return pageOf(rows, pageWindow(asked));
    },
  ),

  // Adds one assignment to a draft. The points of the rule are tested in
  // their fixed order and the first that fails is given.
  'POST /cycles/:cycleId/assignments': write(
    'HR_ADMIN',
    (context): CycleAssignmentSummary => {
      const { state, params } = context;
      const request = readBody<AddAssignmentRequest>(context.body, {
        raterId: anId,
        rateeId: anId,
        raterGroupType: oneOfThese(RATER_GROUP_TYPES),
      });
      const cycle = draftOf(state, params['cycleId']);
      const facts: cycleAssignmentRules.CycleFactsForRules = {
        groupsInUse: groupsInUseOf(cycle),
        rateeIds: new Set(rateeIdsOf(state, cycle.id)),
        people: peopleForRules(state),
        existing: cycleAssignmentRules.byPair(assignmentsOf(state, cycle.id)),
      };
      const [breach] = cycleAssignmentRules.judge(request, facts);
      if (breach !== undefined) {
        throw breachRefusal(breach, request, facts);
      }
      const added = newAssignment(context, cycle.id, request);
      state.assignments = [...state.assignments, added];
      bringIntoLine(state, cycle.id, [request.raterId], () =>
        context.newId<ReviewSessionId>(),
      );
      // Named by its group and never by its two people: the trail does not
      // put a reviewer beside a reviewee.
      context.audit({
        action: 'ASSIGNMENT_ADDED',
        entityType: 'CYCLE',
        entityId: cycle.id,
        entityLabel: cycle.name,
        facts: { raterGroupType: request.raterGroupType },
      });
      const stored = state.assignments.find(({ id }) => id === added.id);
      return assignmentSummaryOf(state, stored ?? added);
    },
  ),

  // Removes one assignment of a draft, found by its identifier and its cycle
  // together: one reached through another cycle's address is not found.
  'DELETE /cycles/:cycleId/assignments/:assignmentId': write(
    'HR_ADMIN',
    (context): NoContent => {
      const { state, params } = context;
      const cycle = draftOf(state, params['cycleId']);
      const found = state.assignments.find(
        (each) =>
          each.id === params['assignmentId'] && each.cycleId === cycle.id,
      );
      if (!found) {
        throw notFound();
      }
      state.assignments = state.assignments.filter(({ id }) => id !== found.id);
      state.responses = state.responses.filter(
        ({ assignmentId }) => assignmentId !== found.id,
      );
      bringIntoLine(state, cycle.id, [found.raterId], () =>
        context.newId<ReviewSessionId>(),
      );
      context.audit({
        action: 'ASSIGNMENT_REMOVED',
        entityType: 'CYCLE',
        entityId: cycle.id,
        entityLabel: cycle.name,
        facts: { raterGroupType: found.raterGroupType },
      });
      return null;
    },
  ),

  // The self, manager and direct-report assignments of a draft, worked out
  // from its reviewees and the reporting line as they stand. Peers are the
  // administrator's choice: none is made and none is removed.
  'POST /cycles/:cycleId/assignments/generate': write(
    'HR_ADMIN',
    (context): AssignmentGenerationResult => {
      const { state, params } = context;
      readNoBody(context.body);
      const cycle = draftOf(state, params['cycleId']);
      const rateeIds = rateeIdsOf(state, cycle.id);
      if (rateeIds.length === 0) {
        throw cycleRefusal('CYCLE_HAS_NO_RATEES');
      }
      const plan = cycleGenerationPlan.planGeneration({
        groupsInUse: groupsInUseOf(cycle),
        rateeIds,
        people: peopleForRules(state),
        existing: assignmentsOf(state, cycle.id),
      });
      // Removal comes first, so that a pair whose relationship changed is
      // free before its new assignment is written.
      const removed = new Set(plan.toRemove.map(({ id }) => id));
      state.assignments = [
        ...state.assignments.filter(({ id }) => !removed.has(id)),
        ...plan.toCreate.map((candidate) =>
          newAssignment(context, cycle.id, candidate),
        ),
      ];
      state.responses = state.responses.filter(
        ({ assignmentId }) => !removed.has(assignmentId),
      );
      const sessions = bringIntoLine(state, cycle.id, 'EVERY_RATER', () =>
        context.newId<ReviewSessionId>(),
      );
      const sum = (part: (group: cycleGenerationPlan.GroupPlan) => number) =>
        plan.groups.reduce((total, group) => total + part(group), 0);
      context.audit({
        action: 'ASSIGNMENTS_GENERATED',
        entityType: 'CYCLE',
        entityId: cycle.id,
        entityLabel: cycle.name,
        facts: {
          addedCount: sum((group) => group.addedCount),
          removedCount: sum((group) => group.removedCount),
          unchangedCount: sum((group) => group.unchangedCount),
          rateesWithoutManagerCount: plan.rateesWithoutManagerCount,
          invalidCount: plan.invalid.length,
        },
      });
      context.audit({
        action: 'REVIEW_SESSIONS_GENERATED',
        entityType: 'CYCLE',
        entityId: cycle.id,
        entityLabel: cycle.name,
        facts: { ...sessions },
      });
      return {
        groups: plan.groups,
        rateesWithoutManagerCount: plan.rateesWithoutManagerCount,
        invalidAssignments: invalidFindingsOf(state, plan.invalid),
      };
    },
  ),
};
