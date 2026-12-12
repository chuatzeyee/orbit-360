/**
 * Orbit wire contract: enumerations of the audit trail (the platform, with every
 * feature). Re-exported by enums.ts, whose comment gives the rules every
 * enumeration follows.
 */

/**
 * Kind of record an audit entry is about. An entry about an assignment, a
 * review session, a report or a survey version is recorded against its cycle
 * or its survey, with the particulars in the summary; an entry about many
 * records, and the one failed sign-in that matched no account, name no record
 * at all. Stored.
 */
export const AUDIT_ENTITY_TYPES = [
  'USER',
  'SURVEY',
  'CYCLE',
  'EXPORT_JOB',
  'ORG_UNIT',
  // Report templates, the rule: a report template and its versions.
  'REPORT_TEMPLATE',
  // Site settings: the one record of what the site says about whose it is.
  'SITE_SETTINGS',
] as const;
export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];
export function isAuditEntityType(value: unknown): value is AuditEntityType {
  return (
    typeof value === 'string' &&
    (AUDIT_ENTITY_TYPES as readonly string[]).includes(value)
  );
}

/**
 * Audited action: what an audit entry records was done. The catalogue is
 * closed: recording an action that is not listed here fails the
 * type-check, and the database refuses it. It holds one value for each action
 * the product audits. No action performed in the capacity of a rater is in it:
 * saving and submitting answers write no entry. Stored.
 */
export const AUDIT_ACTIONS = [
  // Identity, the rule: sign-in and account events. `SIGN_IN_FAILED` is the one
  // action whose entry may have no actor, when no account matched.
  'SIGN_IN_SUCCEEDED',
  'SIGN_IN_FAILED',
  'ACCOUNT_LOCKED',
  'ACCOUNT_UNLOCKED',
  'PASSWORD_CHANGED',
  'PASSWORD_RESET',
  'USER_DEACTIVATED',
  'USER_REACTIVATED',
  'ROLE_CHANGED',
  // Identity and administration, the rule: the people directory.
  'USER_CREATED',
  'USER_CHANGED',
  'PEOPLE_IMPORTED',
  // The organisation list: the organisation list.
  'ORG_UNIT_ADDED',
  'ORG_UNIT_CHANGED',
  'ORG_UNIT_REMOVED',
  // The structure: the organisation's own levels.
  'ORG_STRUCTURE_CHANGED',
  'ORG_LEVEL_REMOVED',
  // Survey authoring, the rule: authoring. Saves of a draft are not audited.
  'SURVEY_CREATED',
  'SURVEY_PUBLISHED',
  'SURVEY_DRAFT_DELETED',
  'SURVEY_DRAFT_STARTED',
  'SURVEY_DRAFT_DISCARDED',
  'SURVEY_ARCHIVED',
  'SURVEY_RESTORED',
  'SURVEY_VERSION_WITHDRAWN',
  'SURVEY_VERSION_RETURNED',
  // Survey pictures: pictures, changed at any time, recorded against the survey.
  'SURVEY_IMAGE_ADDED',
  'SURVEY_IMAGE_CHANGED',
  'SURVEY_IMAGES_REORDERED',
  'SURVEY_IMAGE_REMOVED',
  // Cycles, the rule: cycles, ratees, assignments and the release of results.
  'CYCLE_CREATED',
  'CYCLE_DRAFT_DELETED',
  'CYCLE_CONFIGURATION_CHANGED',
  'CYCLE_END_DATE_CHANGED',
  'CYCLE_RATEES_CHANGED',
  'ASSIGNMENTS_GENERATED',
  'ASSIGNMENTS_UPLOAD_APPLIED',
  'ASSIGNMENT_ADDED',
  'ASSIGNMENT_REMOVED',
  'CYCLE_ACTIVATED',
  'CYCLE_CLOSED',
  'CYCLE_ARCHIVED',
  'RESULTS_RELEASED',
  'RESULTS_WITHDRAWN',
  // Review sessions: review sessions, generated or changed by hand.
  'REVIEW_SESSIONS_GENERATED',
  'REVIEW_SESSIONS_CHANGED',
  // Reporting. `REPORT_READ` is optional.
  'RESULTS_RECOMPUTED',
  'REPORT_READ',
  // Exports, the rule.
  'EXPORT_REQUESTED',
  'EXPORT_DOWNLOADED',
  // Report templates, the rule: report templates, against the template; the binding and a
  // preview, against the cycle. Saves of a draft are not audited. Withdrawing,
  // restoring and archiving are listed although they are
  // deferred, so that the catalogue and its constraint need not change when
  // they are built.
  'REPORT_TEMPLATE_CREATED',
  'REPORT_TEMPLATE_PUBLISHED',
  'REPORT_TEMPLATE_VERSION_WITHDRAWN',
  'REPORT_TEMPLATE_VERSION_RESTORED',
  'REPORT_TEMPLATE_ARCHIVED',
  'REPORT_TEMPLATE_RESTORED',
  'CYCLE_REPORT_TEMPLATE_CHANGED',
  'REPORT_PREVIEWED',
  // Site settings: a change of the name, the logo, the copyright line or a policy.
  'SITE_SETTINGS_CHANGED',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
export function isAuditAction(value: unknown): value is AuditAction {
  return (
    typeof value === 'string' &&
    (AUDIT_ACTIONS as readonly string[]).includes(value)
  );
}
