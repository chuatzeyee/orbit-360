/**
 * Orbit 360 wire contract: enumerations of exports. Re-exported by enums.ts,
 * whose comment gives the rules every enumeration follows.
 */

/**
 * Export format: the kind of file an export of aggregated results is written
 * as. `CSV`: one table of comma-separated text. `XLSX`: a workbook with the
 * table and an "About this export" sheet. `PDF`: one reviewee's report as the
 * report page prints it. Stored.
 */
export const EXPORT_FORMATS = ['CSV', 'XLSX', 'PDF'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];
export function isExportFormat(value: unknown): value is ExportFormat {
  return (
    typeof value === 'string' &&
    (EXPORT_FORMATS as readonly string[]).includes(value)
  );
}

/**
 * Export job status. `QUEUED`: accepted and waiting its turn.
 * `PROCESSING`: being generated; at most one job at a time.
 * `COMPLETED`: the file is stored and can be downloaded until it expires.
 * `FAILED`: no file was produced and a failure reason is recorded; final.
 * `EXPIRED`: the file is no longer available, seven days after completion; final. Stored.
 */
export const EXPORT_JOB_STATUSES = [
  'QUEUED',
  'PROCESSING',
  'COMPLETED',
  'FAILED',
  'EXPIRED',
] as const;
export type ExportJobStatus = (typeof EXPORT_JOB_STATUSES)[number];
export function isExportJobStatus(value: unknown): value is ExportJobStatus {
  return (
    typeof value === 'string' &&
    (EXPORT_JOB_STATUSES as readonly string[]).includes(value)
  );
}

/**
 * Reason an export failed: exactly one for every failed job.
 * `INTERRUPTED_BY_RESTART`: the service restarted while the job was queued or
 * processing. `RESULTS_NOT_AVAILABLE`: the cycle's results were
 * being recomputed, or were not complete, when generation started.
 * `TOO_LARGE`: the file would pass the limit on rows or on size. `TIMED_OUT`:
 * the job had been processing for longer than allowed. `STORAGE_UNAVAILABLE`:
 * the file could not be stored. `UNEXPECTED_ERROR`: anything else. Not an
 * error code: it describes a job, not a refused request. Stored.
 */
export const EXPORT_FAILURE_REASONS = [
  'INTERRUPTED_BY_RESTART',
  'RESULTS_NOT_AVAILABLE',
  'TOO_LARGE',
  'TIMED_OUT',
  'STORAGE_UNAVAILABLE',
  'UNEXPECTED_ERROR',
] as const;
export type ExportFailureReason = (typeof EXPORT_FAILURE_REASONS)[number];
export function isExportFailureReason(
  value: unknown,
): value is ExportFailureReason {
  return (
    typeof value === 'string' &&
    (EXPORT_FAILURE_REASONS as readonly string[]).includes(value)
  );
}
