import {
  isAssignmentStatus,
  isId,
  isRaterGroupType,
  type AssignmentId,
  type CycleAssignmentSummary,
  type CycleRateeSummary,
  type RaterGroupType,
  type ReviewSessionId,
} from '@orbit360/contract';
import { narrow } from '../../common/contract/enum-guard';
import { inFixedOrder, type GroupInUse } from './cycle-configuration';
import {
  PERSON_REF_SELECT,
  toDirectoryPersonRef,
  toPersonRef,
  type PersonRefRow,
} from './person-ref';
import { cannotReachMinimum } from './small-groups';

/**
 * From stored assignments and ratee-list entries to the contract's types,
 * field by field. An assignment is selected with its status and nothing
 * else about the rater's work: `submitted_at` and `save_counter` are named by
 * no selection of this feature.
 */

/** The columns `toCycleAssignmentSummary` reads. */
export const ASSIGNMENT_SELECT = {
  id: true,
  raterGroupType: true,
  status: true,
  reviewSessionId: true,
  rater: { select: PERSON_REF_SELECT },
  ratee: { select: PERSON_REF_SELECT },
} as const;

export interface AssignmentRow {
  readonly id: string;
  readonly raterGroupType: string;
  readonly status: string;
  readonly reviewSessionId: string | null;
  readonly rater: PersonRefRow;
  readonly ratee: PersonRefRow;
}

/** The columns `toCycleRateeSummary` reads of a ratee-list entry: the person, and their recorded manager. */
export const CYCLE_RATEE_SELECT = {
  user: {
    select: { ...PERSON_REF_SELECT, manager: { select: PERSON_REF_SELECT } },
  },
} as const;

export interface CycleRateeRow {
  readonly user: PersonRefRow & { readonly manager: PersonRefRow | null };
}

/** The rater group of a stored assignment, held to the contract's set. No record is named in a fault: an assignment points at a rater. */
export function assignmentGroupOf(raterGroupType: string): RaterGroupType {
  return narrow(
    isRaterGroupType,
    raterGroupType,
    'assignments.rater_group_type',
  );
}

export function toCycleAssignmentSummary(
  row: AssignmentRow,
): CycleAssignmentSummary {
  return {
    id: narrow(isId<AssignmentId>, row.id, 'assignments.id'),
    rater: toDirectoryPersonRef(row.rater),
    ratee: toDirectoryPersonRef(row.ratee),
    raterGroupType: assignmentGroupOf(row.raterGroupType),
    status: narrow(isAssignmentStatus, row.status, 'assignments.status'),
    reviewSessionId:
      row.reviewSessionId === null
        ? null
        : narrow(
            isId<ReviewSessionId>,
            row.reviewSessionId,
            'assignments.review_session_id',
          ),
  };
}

/**
 * One row of the ratee list: the ratee, their recorded manager, and one
 * entry for every rater group the cycle uses, nought included. It holds
 * raters assigned and never what has been submitted.
 */
export function toCycleRateeSummary(
  row: CycleRateeRow,
  groupsInUse: readonly GroupInUse[],
  assignedByGroup: ReadonlyMap<RaterGroupType, number>,
): CycleRateeSummary {
  const groups = inFixedOrder(groupsInUse, (group) => group.raterGroupType).map(
    ({ raterGroupType, minimum }) => {
      const assignedCount = assignedByGroup.get(raterGroupType) ?? 0;
      return {
        raterGroupType,
        assignedCount,
        cannotReachMinimum: cannotReachMinimum(assignedCount, minimum),
      };
    },
  );
  return {
    ratee: toDirectoryPersonRef(row.user),
    manager: row.user.manager === null ? null : toPersonRef(row.user.manager),
    assignmentCount: groups.reduce(
      (sum, group) => sum + group.assignedCount,
      0,
    ),
    groups,
  };
}
