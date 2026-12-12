import type {
  AssignmentGenerationResult,
  CompletionFigures,
  CycleAssignmentSummary,
  CycleCompletionSummary,
  CycleDetail,
  CycleRateeSummary,
  CycleReadiness,
  CycleSummary,
  DirectoryPersonRef,
  InvalidAssignmentFinding,
  OrgUnitRef,
  PersonRef,
  SmallGroupFinding,
  SurveyVersionRef,
} from '@orbit360/contract';
import type { Shape } from '../../../test/expect-shape';

/**
 * TEST SUPPORT ONLY. The exact keys of every type this feature sends, written
 * out once for `expectShape`: the compiler refuses a key the contract does
 * not have and notices one left out.
 */

export const PERSON_REF: Shape<PersonRef> = { id: true, displayName: true };

export const ORG_UNIT_REF: Shape<OrgUnitRef> = {
  id: true,
  name: true,
  code: true,
  isActive: true,
  levelId: true,
};

export const DIRECTORY_PERSON_REF: Shape<DirectoryPersonRef> = {
  id: true,
  displayName: true,
  username: true,
  unit: ORG_UNIT_REF,
  isActive: true,
};

const SURVEY_VERSION_REF: Shape<SurveyVersionRef> = {
  id: true,
  title: true,
  versionNumber: true,
};

export const CYCLE_SUMMARY: Shape<CycleSummary> = {
  id: true,
  name: true,
  surveyVersion: SURVEY_VERSION_REF,
  status: true,
  startDate: true,
  endDate: true,
  isPastEndDate: true,
  assignmentCount: true,
  submittedAssignmentCount: true,
  resultsStatus: true,
  resultsComputedAt: true,
  resultsReleased: true,
  createdAt: true,
  purpose: true,
  deleteOn: true,
  coach: true,
};

export const CYCLE_DETAIL: Shape<CycleDetail> = {
  id: true,
  name: true,
  description: true,
  surveyVersion: SURVEY_VERSION_REF,
  status: true,
  startDate: true,
  endDate: true,
  isPastEndDate: true,
  raterGroups: {
    raterGroupType: true,
    isAnonymous: true,
    minimum: true,
    assignmentCount: true,
  },
  minimum: true,
  rateeCount: true,
  rateesWithoutAssignmentsCount: true,
  assignmentCount: true,
  submittedAssignmentCount: true,
  createdBy: PERSON_REF,
  createdAt: true,
  activatedBy: PERSON_REF,
  activatedAt: true,
  closedBy: PERSON_REF,
  closedAt: true,
  archivedBy: PERSON_REF,
  archivedAt: true,
  resultsStatus: true,
  resultsComputedAt: true,
  resultsReleased: true,
  resultsReleaseChangedBy: PERSON_REF,
  resultsReleaseChangedAt: true,
  purpose: true,
  deleteOn: true,
  coach: true,
};

export const CYCLE_ASSIGNMENT_SUMMARY: Shape<CycleAssignmentSummary> = {
  id: true,
  rater: DIRECTORY_PERSON_REF,
  ratee: DIRECTORY_PERSON_REF,
  raterGroupType: true,
  status: true,
  reviewSessionId: true,
};

export const CYCLE_RATEE_SUMMARY: Shape<CycleRateeSummary> = {
  ratee: DIRECTORY_PERSON_REF,
  manager: PERSON_REF,
  assignmentCount: true,
  groups: {
    raterGroupType: true,
    assignedCount: true,
    cannotReachMinimum: true,
  },
};

const INVALID_ASSIGNMENT_FINDING: Shape<InvalidAssignmentFinding> = {
  assignment: CYCLE_ASSIGNMENT_SUMMARY,
  reasons: true,
};

const SMALL_GROUP_FINDING: Shape<SmallGroupFinding> = {
  ratee: DIRECTORY_PERSON_REF,
  raterGroupType: true,
  assignedCount: true,
  minimum: true,
};

export const CYCLE_READINESS: Shape<CycleReadiness> = {
  canActivate: true,
  blockers: {
    hasNoAssignments: true,
    endDateHasPassed: true,
    invalidAssignments: INVALID_ASSIGNMENT_FINDING,
    missing: true,
  },
  smallGroups: SMALL_GROUP_FINDING,
  warnings: {
    rateesWithoutAssignments: DIRECTORY_PERSON_REF,
    isBeforeStartDate: true,
    isSurveyArchived: true,
    isSurveyVersionWithdrawn: true,
  },
  raterCount: true,
  rateeCount: true,
  assignmentCount: true,
};

export const ASSIGNMENT_GENERATION_RESULT: Shape<AssignmentGenerationResult> = {
  groups: {
    raterGroupType: true,
    addedCount: true,
    removedCount: true,
    unchangedCount: true,
  },
  rateesWithoutManagerCount: true,
  invalidAssignments: INVALID_ASSIGNMENT_FINDING,
};

const COMPLETION_FIGURES: Shape<CompletionFigures> = {
  totalCount: true,
  submittedCount: true,
  inProgressCount: true,
  notStartedCount: true,
  outstandingCount: true,
  percentComplete: true,
};

export const CYCLE_COMPLETION_SUMMARY: Shape<CycleCompletionSummary> = {
  overall: COMPLETION_FIGURES,
  groups: { ...COMPLETION_FIGURES, raterGroupType: true },
  rateesBelowMinimumCount: true,
  isFinal: true,
};
