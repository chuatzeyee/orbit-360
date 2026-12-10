/**
 * Orbit 360 wire contract: exports (the exports feature, feature code `EXP`).
 *
 * Four operations, all administrative and all limited to HR administrators
 * and super administrators: request an export, list the export jobs,
 * read one job, and download a completed job's file. The route table, with
 * who may call each operation and what it can be refused with, is in
 * the export route notes.
 *
 * Not here, by design:
 *   - any address of a file. A file is asked for by the web client's access
 *     layer and saved from the answer, so no type has a
 *     field that could carry a link;
 *   - any text of a failure. A failed job carries a reason from the closed
 *     set `ExportFailureReason`, never the server's own words;
 *   - any type for an export of individual answers, of the raters of a ratee,
 *     of who has responded, or of a cycle that is not closed. The product
 *     offers none;
 *   - the layout of the file itself. The columns and rows of a table file are
 *     a file format, fixed by the rules, and a PDF is
 *     the report page's own print layout: neither is a wire shape;
 *   - an enumeration of the scope. Whether a ratee is named is the scope.
 */

import type {
  CycleId,
  ErrorBodies,
  ExportJobId,
  IsoDateTime,
  PersonRef,
  UserId,
} from './common';
import type { CycleRef } from './cycle';
import type {
  ExportFailureReason,
  ExportFormat,
  ExportJobStatus,
} from './enums';

// ─── Limits both applications state ────────────────────────

/**
 * Days a completed export's file stays available, counted from the moment of
 * completion. The API sets `expiresAt` by it and the
 * dialog states it before an export is started.
 */
export const EXPORT_FILE_LIFETIME_DAYS = 7;

/**
 * The most data rows a file may hold. A job that would pass it fails with the
 * reason `TOO_LARGE`, and the interface states the limit with that failure.
 */
export const EXPORT_MAX_DATA_ROWS = 500_000;

/**
 * The greatest size of a file, in bytes: 100 MB, counted as the platform
 * counts its limit on a request body. A job that would pass it fails with the
 * reason `TOO_LARGE`.
 */
export const EXPORT_MAX_FILE_BYTES = 100 * 1024 * 1024;

// ─── The file sent for download (outside the envelope) ──────────────────────

/**
 * The declared type of an exported file: the `Content-Type` header of a
 * successful download, by the job's format. The file is the one
 * answer of this feature outside the envelope; it has no body type here.
 */
export const EXPORT_CONTENT_TYPES: Readonly<Record<ExportFormat, string>> = {
  CSV: 'text/csv; charset=utf-8',
  XLSX: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  PDF: 'application/pdf',
};

// ─── Requesting an export ───────────────────────────────────────────────────

/**
 * The body of a request for an export: `POST /api/v1/exports`. It has no
 * field for the requester, a role, a status or a time: the server takes the
 * requester from the sign-in session and decides the rest.
 */
export interface CreateExportJobRequest {
  /** The cycle whose results are exported. It must be closed or archived, with complete results. */
  readonly cycleId: CycleId;
  /**
   * The scope. A person: that ratee's report in the cycle. `null`: every
   * ratee of the cycle. The field is compulsory and has no default, so that
   * leaving it out can never turn one ratee's export into a whole cycle's.
   * A PDF is of one reviewee, so `null` with `PDF` is refused as
   * `VALIDATION_FAILED`.
   */
  readonly rateeId: UserId | null;
  /** The kind of file wanted. */
  readonly format: ExportFormat;
}

// ─── The export job, as an administrator is sent it ─────────────────────────

// The cycle an export job is about is named by the `CycleRef`; its ratee
// and its requester by the shared `PersonRef`. A job never names a rater.

/**
 * One export job in full: the `data` of a request for an export
 * and of a read of one job, and each item of the list of exports, which shows
 * every one of these fields. It is the same for every
 * administrator, whoever requested the job. It holds no result, no
 * count of responses and nothing about any rater.
 */
export interface ExportJobDetail {
  /** The job's identifier, which is also the reference a person quotes when an export has failed. */
  readonly id: ExportJobId;
  readonly cycle: CycleRef;
  /** The ratee whose report is exported; `null` where the export covers every ratee of the cycle. */
  readonly ratee: PersonRef | null;
  readonly format: ExportFormat;
  /** True at the moment of the answer: a completed job whose expiry time has passed is `EXPIRED`. */
  readonly status: ExportJobStatus;
  /** Why the job failed. A value exactly when `status` is `FAILED`; otherwise `null`. */
  readonly failureReason: ExportFailureReason | null;
  /** The administrator who requested the job, taken from their sign-in session. */
  readonly requestedBy: PersonRef;
  /** When the job was requested. The list of exports is ordered by it, the newest first. */
  readonly requestedAt: IsoDateTime;
  /** When the file was stored. A value exactly when `status` is `COMPLETED` or `EXPIRED`; otherwise `null`. */
  readonly completedAt: IsoDateTime | null;
  /**
   * The moment from which the file can no longer be downloaded: seven days
   * after completion or, where the file was found to have gone sooner, that
   * moment. A value exactly when `status` is
   * `COMPLETED` or `EXPIRED`; otherwise `null`.
   */
  readonly expiresAt: IsoDateTime | null;
}

// ─── Error codes ────────────────────────────────────────────

/**
 * The error codes of this feature: the refusals the platform's codes do not
 * tell apart. The set is closed; the names and statuses are fixed by the rule. The first five refuse a request for an export, in the
 * order in which the conditions are checked; the last two refuse a download.
 */
export const EXP_ERROR_CODES = [
  /** An export is requested of a cycle that is a draft or active. */
  'EXPORT_CYCLE_NOT_CLOSED',
  /** An export is requested while the cycle's results have not been computed or are being recomputed. */
  'EXPORT_RESULTS_NOT_READY',
  /** The person named is not a ratee in the cycle. */
  'EXPORT_RATEE_NOT_IN_CYCLE',
  /** The person asking already has three jobs queued or processing. */
  'EXPORT_LIMIT_REACHED',
  /** A job for the same cycle, scope and format is already queued or processing. */
  'EXPORT_ALREADY_IN_PROGRESS',
  /** A download is asked of a job that is queued, processing or failed. */
  'EXPORT_NOT_READY',
  /** A download is asked of an expired job, or of one whose file has gone. */
  'EXPORT_EXPIRED',
] as const;
export type ExpErrorCode = (typeof EXP_ERROR_CODES)[number];
export function isExpErrorCode(value: unknown): value is ExpErrorCode {
  return (
    typeof value === 'string' &&
    (EXP_ERROR_CODES as readonly string[]).includes(value)
  );
}

/** The one HTTP status each code of this feature is answered with. */
export const EXP_ERROR_STATUS: Readonly<Record<ExpErrorCode, number>> = {
  EXPORT_CYCLE_NOT_CLOSED: 409,
  EXPORT_RESULTS_NOT_READY: 409,
  EXPORT_RATEE_NOT_IN_CYCLE: 409,
  EXPORT_LIMIT_REACHED: 409,
  EXPORT_ALREADY_IN_PROGRESS: 409,
  EXPORT_NOT_READY: 409,
  EXPORT_EXPIRED: 410,
};

/** Details of `EXPORT_ALREADY_IN_PROGRESS`: the job already under way, which the interface then shows. Always present. */
export interface ExportAlreadyInProgressDetails {
  readonly jobId: ExportJobId;
}

/** The details each code of this feature carries; `undefined` where it carries none. */
export interface ExpErrorDetails {
  readonly EXPORT_CYCLE_NOT_CLOSED: undefined;
  readonly EXPORT_RESULTS_NOT_READY: undefined;
  readonly EXPORT_RATEE_NOT_IN_CYCLE: undefined;
  readonly EXPORT_LIMIT_REACHED: undefined;
  readonly EXPORT_ALREADY_IN_PROGRESS: ExportAlreadyInProgressDetails;
  readonly EXPORT_NOT_READY: undefined;
  readonly EXPORT_EXPIRED: undefined;
}

/** The error of any refusal this feature itself gives. An operation's failures are `FailureEnvelope<PlatformError | ExpError>`. */
export type ExpError = ErrorBodies<ExpErrorCode, ExpErrorDetails>;
