/**
 * Orbit 360 wire contract: where the stored enumerations are held.
 * Re-exported by enums.ts.
 */

import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from './audit';
import {
  ASSIGNMENT_STATUSES,
  CYCLE_STATUSES,
  RATER_GROUP_TYPES,
} from './cycle';
import {
  EXPORT_FAILURE_REASONS,
  EXPORT_FORMATS,
  EXPORT_JOB_STATUSES,
} from './export';
import { ORG_UNIT_LEVELS, USER_ROLES } from './identity';
import { RESULT_GROUP_OUTCOMES, RESULTS_STATUSES } from './reporting';
import {
  QUESTION_TYPES,
  RATING_DISPLAYS,
  SURVEY_DISPLAY_MODES,
  SURVEY_IMAGE_CONTENT_TYPES,
  SURVEY_IMAGE_TARGET_KINDS,
  SURVEY_STATUSES,
} from './survey';

/**
 * Every stored enumeration with the database columns that hold it, as
 * the data model lists them. A column's check
 * constraint is written from the array named here, and the database-backed
 * test compares the two, so that the contract and the constraint
 * cannot drift apart. An enumeration that is not in this list is
 * derived and has no column.
 */
export const STORED_ENUMERATIONS = [
  { name: 'UserRole', values: USER_ROLES, columns: ['users.role'] },
  {
    name: 'SurveyStatus',
    values: SURVEY_STATUSES,
    columns: ['surveys.status'],
  },
  {
    name: 'SurveyDisplayMode',
    values: SURVEY_DISPLAY_MODES,
    columns: ['surveys.display_mode'],
  },
  {
    name: 'QuestionType',
    values: QUESTION_TYPES,
    columns: ['survey_questions.type'],
  },
  {
    name: 'RatingDisplay',
    values: RATING_DISPLAYS,
    columns: ['survey_questions.rating_display'],
  },
  {
    name: 'SurveyImageTargetKind',
    values: SURVEY_IMAGE_TARGET_KINDS,
    columns: ['survey_images.target_kind'],
  },
  {
    name: 'SurveyImageContentType',
    values: SURVEY_IMAGE_CONTENT_TYPES,
    columns: ['survey_images.content_type'],
  },
  {
    name: 'OrgUnitLevel',
    values: ORG_UNIT_LEVELS,
    columns: ['org_units.level'],
  },
  { name: 'CycleStatus', values: CYCLE_STATUSES, columns: ['cycles.status'] },
  {
    name: 'RaterGroupType',
    values: RATER_GROUP_TYPES,
    columns: [
      'cycle_rater_groups.group_type',
      'assignments.rater_group_type',
      'result_groups.rater_group_type',
      'aggregated_results.rater_group_type',
    ],
  },
  {
    name: 'AssignmentStatus',
    values: ASSIGNMENT_STATUSES,
    columns: ['assignments.status'],
  },
  {
    name: 'ResultsStatus',
    values: RESULTS_STATUSES,
    columns: ['cycles.results_status'],
  },
  {
    name: 'ResultGroupOutcome',
    values: RESULT_GROUP_OUTCOMES,
    columns: ['result_groups.outcome'],
  },
  {
    name: 'ExportFormat',
    values: EXPORT_FORMATS,
    columns: ['export_jobs.format'],
  },
  {
    name: 'ExportJobStatus',
    values: EXPORT_JOB_STATUSES,
    columns: ['export_jobs.status'],
  },
  {
    name: 'ExportFailureReason',
    values: EXPORT_FAILURE_REASONS,
    columns: ['export_jobs.failure_reason'],
  },
  {
    name: 'AuditEntityType',
    values: AUDIT_ENTITY_TYPES,
    columns: ['audit_logs.entity_type'],
  },
  {
    name: 'AuditAction',
    values: AUDIT_ACTIONS,
    columns: ['audit_logs.action_type'],
  },
] as const;
