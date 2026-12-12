import type {
  AuditAction,
  AuditEntityType,
  AuditEntryId,
  AuditValue,
  IsoDateTime,
  OrgStructure,
  UserId,
} from '@orbit360/contract';
import type {
  AssignmentRow,
  CycleRateeRow,
  CycleRow,
  ResponseRow,
  ResultCellRow,
  ResultGroupRow,
  ReviewSessionRow,
} from './cycles';
import type { OrgUnitRow, UserRow } from './people';
import type { SurveyImageRow, SurveyRow, SurveyVersionRow } from './surveys';
import type {
  ExportJobRow,
  ReportTemplateRow,
  ReportTemplateVersionRow,
  SettingsRow,
} from './templates';

export type * from './cycles';
export type * from './people';
export type * from './surveys';
export type * from './templates';

/**
 * The version of the snapshot's shape and of the seed. Raise it whenever a
 * row type changes in a way an older snapshot would not satisfy, or the seed
 * changes: a browser holding an older snapshot then starts again from the
 * seed instead of reading records that no longer fit.
 */
export const STATE_VERSION = 3;

/** Who is signed in, in this browser. There is no credential: the record is the whole session. */
export interface SessionRow {
  readonly userId: UserId;
  readonly signedInAt: IsoDateTime;
}

/** One entry of the audit trail, kept in the store like every other record. */
export interface AuditRow {
  readonly id: AuditEntryId;
  readonly createdAt: IsoDateTime;
  /** Nobody where an action has no actor. */
  readonly actorId: UserId | null;
  readonly action: AuditAction;
  readonly entityType: AuditEntityType | null;
  readonly entityId: string | null;
  /** The record's name at the time, so that the entry reads on after the record is gone. */
  readonly entityLabel: string | null;
  /** Plain facts of the change, by name; never an answer and never a rater beside a ratee. */
  readonly facts: Readonly<Record<string, AuditValue>>;
  readonly requestId: string;
}

/**
 * Everything the demonstration holds: one list for each kind of record, as
 * plain values that survive a round trip through JSON. Rows are never changed
 * in place. A handler that writes puts a new list in place of the old one,
 * which is what lets a refused request leave nothing behind.
 */
export interface DemoState {
  session: SessionRow | null;
  settings: SettingsRow;
  users: readonly UserRow[];
  /** The organisation's own levels, from the top down, and the one written beside a name. */
  structure: OrgStructure;
  orgUnits: readonly OrgUnitRow[];
  surveys: readonly SurveyRow[];
  surveyVersions: readonly SurveyVersionRow[];
  surveyImages: readonly SurveyImageRow[];
  reportTemplates: readonly ReportTemplateRow[];
  reportTemplateVersions: readonly ReportTemplateVersionRow[];
  cycles: readonly CycleRow[];
  cycleRatees: readonly CycleRateeRow[];
  assignments: readonly AssignmentRow[];
  reviewSessions: readonly ReviewSessionRow[];
  responses: readonly ResponseRow[];
  resultGroups: readonly ResultGroupRow[];
  resultCells: readonly ResultCellRow[];
  exportJobs: readonly ExportJobRow[];
  auditEntries: readonly AuditRow[];
}

/** The state as a read is given it: nothing of it can be put in place. */
export type ReadState = Readonly<DemoState>;
