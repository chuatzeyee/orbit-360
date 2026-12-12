import {
  isCyclePurpose,
  type DataProtectionBlocker,
  isCycleStatus,
  isId,
  isRaterGroupType,
  isResultsStatus,
  toIsoDateTime,
  type CycleDetail,
  type CycleId,
  type CycleRaterGroup,
  type CycleReadiness,
  type CycleSummary,
  type DateOnly,
  type DirectoryPersonRef,
  type InvalidAssignmentFinding,
  type IsoDateTime,
  type PersonRef,
  type RaterGroupType,
  type SmallGroupFinding,
  type SurveyVersionId,
  type SurveyVersionRef,
} from '@orbit360/contract';
import { narrow } from '../../common/contract/enum-guard';
import { inFixedOrder, type GroupInUse } from './cycle-configuration';
import { hasPassed, toDateOnly } from './cycle-dates';
import {
  PERSON_REF_SELECT,
  toPersonRef,
  type PersonRefRow,
} from './person-ref';

/**
 * From stored cycles to the contract's types, field by field. Each read names its columns in a selection below, and a
 * mapper writes every field of its type, to a value or to `null`: nothing is
 * spread and nothing is passed through. Counts and derived facts are worked
 * out when the request is handled and are never stored.
 */

const SURVEY_VERSION_REF_SELECT = {
  id: true,
  title: true,
  versionNumber: true,
} as const;

/** The columns `toCycleSummary` reads: one row of the cycle list. */
export const CYCLE_SUMMARY_SELECT = {
  id: true,
  name: true,
  status: true,
  startDate: true,
  endDate: true,
  resultsStatus: true,
  resultsComputedAt: true,
  resultsReleased: true,
  createdAt: true,
  surveyVersion: { select: SURVEY_VERSION_REF_SELECT },
} as const;

/** The columns `toCycleDetail` reads: the cycle, its groups and the people who acted on it. */
export const CYCLE_DETAIL_SELECT = {
  ...CYCLE_SUMMARY_SELECT,
  description: true,
  activatedAt: true,
  closedAt: true,
  archivedAt: true,
  resultsReleaseChangedAt: true,
  raterGroups: {
    select: { groupType: true, isAnonymous: true, minResponses: true },
  },
  createdBy: { select: PERSON_REF_SELECT },
  activatedBy: { select: PERSON_REF_SELECT },
  closedBy: { select: PERSON_REF_SELECT },
  archivedBy: { select: PERSON_REF_SELECT },
  resultsReleaseChangedBy: { select: PERSON_REF_SELECT },
} as const;

interface SurveyVersionRefRow {
  readonly id: string;
  readonly title: string;
  readonly versionNumber: number;
}

export interface CycleSummaryRow {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly startDate: Date;
  readonly endDate: Date;
  readonly resultsStatus: string | null;
  readonly resultsComputedAt: Date | null;
  readonly resultsReleased: boolean;
  readonly createdAt: Date;
  readonly surveyVersion: SurveyVersionRefRow;
  /** What the feedback is for; absent or `null` until it is said. */
  readonly purpose?: string | null;
  /** The date a closed cycle is deleted, worked out by the caller; absent where there is none. */
  readonly deleteOn?: DateOnly | null;
  /** Whether readers of the cycle's reports may use the AI coach; absent or `null` reads as not. */
  readonly coach?: boolean | null;
}

export interface RaterGroupRow {
  readonly groupType: string;
  readonly isAnonymous: boolean;
  readonly minResponses: number | null;
}

export interface CycleDetailRow extends CycleSummaryRow {
  readonly description: string | null;
  readonly activatedAt: Date | null;
  readonly closedAt: Date | null;
  readonly archivedAt: Date | null;
  readonly resultsReleaseChangedAt: Date | null;
  readonly raterGroups: readonly RaterGroupRow[];
  readonly createdBy: PersonRefRow;
  readonly activatedBy: PersonRefRow | null;
  readonly closedBy: PersonRefRow | null;
  readonly archivedBy: PersonRefRow | null;
  readonly resultsReleaseChangedBy: PersonRefRow | null;
}

/** The assignments of a cycle, counted when the request is handled. */
export interface AssignmentCounts {
  readonly assignmentCount: number;
  readonly submittedAssignmentCount: number;
}

/** The further counts of one cycle in full. */
export interface CycleDetailCounts extends AssignmentCounts {
  readonly rateeCount: number;
  readonly rateesWithoutAssignmentsCount: number;
  /** The assignments in each rater group; a group that is absent has none. */
  readonly assignmentCountByGroup: ReadonlyMap<RaterGroupType, number>;
}

const moment = (value: Date | null): IsoDateTime | null =>
  value === null ? null : toIsoDateTime(value);

const person = (row: PersonRefRow | null): PersonRef | null =>
  row === null ? null : toPersonRef(row);

export function toSurveyVersionRef(row: SurveyVersionRefRow): SurveyVersionRef {
  return {
    id: narrow(isId<SurveyVersionId>, row.id, 'survey_versions.id', row.id),
    title: row.title,
    versionNumber: row.versionNumber,
  };
}

/** A rater group as stored, with its type held to the contract's set. */
export function raterGroupTypeOf(
  row: Pick<RaterGroupRow, 'groupType'>,
): RaterGroupType {
  return narrow(
    isRaterGroupType,
    row.groupType,
    'cycle_rater_groups.group_type',
  );
}

/** A stored group as the counts of a group are judged against it. */
export function toGroupInUse(
  row: Pick<RaterGroupRow, 'groupType' | 'minResponses'>,
): GroupInUse {
  return { raterGroupType: raterGroupTypeOf(row), minimum: row.minResponses };
}

export function toCycleRaterGroup(
  row: RaterGroupRow,
  assignmentCount: number,
): CycleRaterGroup {
  return {
    raterGroupType: raterGroupTypeOf(row),
    isAnonymous: row.isAnonymous,
    minimum: row.minResponses,
    assignmentCount,
  };
}

export function toCycleSummary(
  row: CycleSummaryRow,
  counts: AssignmentCounts,
  today: DateOnly,
): CycleSummary {
  const status = narrow(isCycleStatus, row.status, 'cycles.status', row.id);
  const endDate = toDateOnly(row.endDate);
  return {
    id: narrow(isId<CycleId>, row.id, 'cycles.id', row.id),
    name: row.name,
    surveyVersion: toSurveyVersionRef(row.surveyVersion),
    status,
    startDate: toDateOnly(row.startDate),
    endDate,
    isPastEndDate: status === 'ACTIVE' && hasPassed(endDate, today),
    assignmentCount: counts.assignmentCount,
    submittedAssignmentCount: counts.submittedAssignmentCount,
    resultsStatus:
      row.resultsStatus === null
        ? null
        : narrow(
            isResultsStatus,
            row.resultsStatus,
            'cycles.results_status',
            row.id,
          ),
    resultsComputedAt: moment(row.resultsComputedAt),
    resultsReleased: row.resultsReleased,
    createdAt: toIsoDateTime(row.createdAt),
    purpose: isCyclePurpose(row.purpose) ? row.purpose : null,
    deleteOn: row.deleteOn ?? null,
    coach: row.coach === true,
  };
}

export function toCycleDetail(
  row: CycleDetailRow,
  counts: CycleDetailCounts,
  today: DateOnly,
): CycleDetail {
  const summary = toCycleSummary(row, counts, today);
  const raterGroups = inFixedOrder(
    row.raterGroups.map((group) =>
      toCycleRaterGroup(
        group,
        counts.assignmentCountByGroup.get(raterGroupTypeOf(group)) ?? 0,
      ),
    ),
    (group) => group.raterGroupType,
  );
  return {
    id: summary.id,
    name: summary.name,
    description: row.description,
    surveyVersion: summary.surveyVersion,
    status: summary.status,
    startDate: summary.startDate,
    endDate: summary.endDate,
    isPastEndDate: summary.isPastEndDate,
    raterGroups,
    // The one minimum of the anonymous groups; none where the cycle uses none.
    minimum: raterGroups.find((group) => group.isAnonymous)?.minimum ?? null,
    rateeCount: counts.rateeCount,
    rateesWithoutAssignmentsCount: counts.rateesWithoutAssignmentsCount,
    assignmentCount: summary.assignmentCount,
    submittedAssignmentCount: summary.submittedAssignmentCount,
    createdBy: toPersonRef(row.createdBy),
    createdAt: summary.createdAt,
    activatedBy: person(row.activatedBy),
    activatedAt: moment(row.activatedAt),
    closedBy: person(row.closedBy),
    closedAt: moment(row.closedAt),
    archivedBy: person(row.archivedBy),
    archivedAt: moment(row.archivedAt),
    resultsStatus: summary.resultsStatus,
    resultsComputedAt: summary.resultsComputedAt,
    resultsReleased: summary.resultsReleased,
    resultsReleaseChangedBy: person(row.resultsReleaseChangedBy),
    resultsReleaseChangedAt: moment(row.resultsReleaseChangedAt),
    purpose: summary.purpose,
    deleteOn: summary.deleteOn,
    coach: summary.coach,
  };
}

/** What the readiness check found, before it is laid out as the contract has it. */
export interface ReadinessFindings {
  readonly assignmentCount: number;
  readonly raterCount: number;
  readonly rateeCount: number;
  readonly endDateHasPassed: boolean;
  readonly isBeforeStartDate: boolean;
  readonly invalidAssignments: readonly InvalidAssignmentFinding[];
  readonly smallGroups: readonly SmallGroupFinding[];
  readonly rateesWithoutAssignments: readonly DirectoryPersonRef[];
  readonly isSurveyArchived: boolean;
  readonly isSurveyVersionWithdrawn: boolean;
  /** What is missing of the purpose, the officer and the agreement; absent: nothing. */
  readonly missing?: readonly DataProtectionBlocker[];
}

/** The readiness check as the contract sends it: what stops activation, what must be confirmed, what is only a warning. */
export function toCycleReadiness(findings: ReadinessFindings): CycleReadiness {
  const hasNoAssignments = findings.assignmentCount === 0;
  const missing = findings.missing ?? [];
  return {
    canActivate:
      missing.length === 0 &&
      !hasNoAssignments &&
      !findings.endDateHasPassed &&
      findings.invalidAssignments.length === 0,
    blockers: {
      hasNoAssignments,
      endDateHasPassed: findings.endDateHasPassed,
      invalidAssignments: findings.invalidAssignments,
      missing,
    },
    smallGroups: findings.smallGroups,
    warnings: {
      rateesWithoutAssignments: findings.rateesWithoutAssignments,
      isBeforeStartDate: findings.isBeforeStartDate,
      isSurveyArchived: findings.isSurveyArchived,
      isSurveyVersionWithdrawn: findings.isSurveyVersionWithdrawn,
    },
    raterCount: findings.raterCount,
    rateeCount: findings.rateeCount,
    assignmentCount: findings.assignmentCount,
  };
}
