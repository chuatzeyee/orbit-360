import {
  EXPORT_FILE_LIFETIME_DAYS,
  EXPORT_MAX_DATA_ROWS,
  EXPORT_MAX_FILE_BYTES,
  type CycleRef,
  type ExpErrorCode,
  type ExportFailureReason,
  type ExportFormat,
  type ExportJobDetail,
  type ExportJobStatus,
  type PersonRef,
  type PlatformErrorCode,
} from '@orbit360/contract';
import { ApiFailure, NoAnswer } from '../../../core/api/api-failure';
import {
  formatDateTime,
  formatTime,
  type StatusShape,
} from '../../../shared/ui';

// Every word this feature shows that depends on a value.
// Each map is complete over its union of the contract, so a value with no word fails
// the type-check. They move to the shared labels, status vocabulary and error display
// of the design system feature when those exist.

/** What happened, and what to do next where there is something to do. */
export interface Words {
  readonly happened: string;
  readonly next: string | null;
}

/** The one status vocabulary, for an export job. Expired has no shape. */
export const STATUS: Readonly<
  Record<
    ExportJobStatus,
    { readonly shape: StatusShape; readonly word: string }
  >
> = {
  QUEUED: { shape: 'hollow', word: 'Queued' },
  PROCESSING: { shape: 'half', word: 'Processing' },
  COMPLETED: { shape: 'filled', word: 'Completed' },
  FAILED: { shape: 'alert', word: 'Failed' },
  EXPIRED: { shape: 'plain', word: 'Expired' },
};

/** The kinds of file, as they are named on screen. */
export const FORMAT: Readonly<Record<ExportFormat, string>> = {
  CSV: 'CSV',
  XLSX: 'XLSX',
  PDF: 'PDF',
};

/** The formats that are a table of rows: what a control offers unless it is told otherwise. */
export const TABLE_FORMATS = [
  'CSV',
  'XLSX',
] as const satisfies readonly ExportFormat[];

/** How the menu names each file format. */
export const MENU_WORD: Readonly<Record<ExportFormat, string>> = {
  CSV: 'CSV file',
  XLSX: 'XLSX workbook',
  PDF: 'PDF document',
};

/**
 * The control's name, by what it offers: what is shown, and what is added
 * for whoever hears it read. One format is named in full, "Export PDF"; more are
 * "Export", read as "Export as CSV or XLSX".
 */
export function exportLabel(formats: readonly ExportFormat[]): {
  readonly shown: string;
  readonly rest: string;
} {
  const words = formats.map((format) => FORMAT[format]);
  return words.length === 1
    ? { shown: `Export ${words[0]}`, rest: '' }
    : { shown: 'Export', rest: ` as ${words.join(' or ')}` };
}

const ONE_TO_TEN = [
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
];

/** A count inside a sentence: a word up to ten, figures beyond. */
const counted = (count: number): string =>
  ONE_TO_TEN[count - 1] ?? String(count);

const LIFETIME = `${counted(EXPORT_FILE_LIFETIME_DAYS)} days`;
const MOST_ROWS = EXPORT_MAX_DATA_ROWS.toLocaleString('en-GB');
const MOST_MEGABYTES = EXPORT_MAX_FILE_BYTES / (1024 * 1024);

/** Why a job failed: a short label, then the sentences. */
export const FAILURE: Readonly<
  Record<ExportFailureReason, Words & { readonly label: string }>
> = {
  INTERRUPTED_BY_RESTART: {
    label: 'Orbit 360 restarted',
    happened: 'Orbit 360 restarted while this export was being prepared.',
    next: 'Export it again.',
  },
  RESULTS_NOT_AVAILABLE: {
    label: 'Results being updated',
    happened: 'The results of this cycle were being updated.',
    next: 'Wait until they are ready, then export it again.',
  },
  TOO_LARGE: {
    label: 'Export too large',
    happened: `This export is larger than Orbit 360 allows (${MOST_ROWS} rows or ${MOST_MEGABYTES} MB).`,
    next: 'Export reviewees one at a time.',
  },
  TIMED_OUT: {
    label: 'Took too long',
    happened: 'This export took too long and was stopped.',
    next: 'Export it again. If it fails again, export reviewees one at a time and report it.',
  },
  STORAGE_UNAVAILABLE: {
    label: 'File could not be saved',
    happened: 'The file could not be saved.',
    next: 'Export it again in a few minutes. If it fails again, report it.',
  },
  UNEXPECTED_ERROR: {
    label: 'Unexpected failure',
    happened: 'This export stopped unexpectedly.',
    next: 'Export it again. If it fails again, report it.',
  },
};

/** Why a failed job failed. A failed job always carries a reason. */
export function failureOf(
  job: ExportJobDetail,
): (typeof FAILURE)[ExportFailureReason] {
  return FAILURE[job.failureReason ?? 'UNEXPECTED_ERROR'];
}

/** What an export covers. The control's two inputs decide it, and nothing else can. */
export function whatIsExported(
  cycle: CycleRef,
  ratee: PersonRef | null,
): string {
  return ratee
    ? `The report for ${ratee.displayName} in ${cycle.name}`
    : `Every reviewee's report in ${cycle.name}`;
}

/** Said before an export is started. */
export const KEPT_AND_ANONYMOUS = `The file holds only what the report shows. It is kept for ${LIFETIME}.`;

export function downloadLabel(format: ExportFormat): string {
  return `Download ${FORMAT[format]}`;
}

/** The sentence beneath a job's status in the dialog. */
export function standingLine(job: ExportJobDetail): string {
  switch (job.status) {
    case 'QUEUED':
      return 'Exports are prepared one at a time. You can close this.';
    case 'PROCESSING':
      return 'The file is being prepared. You can close this.';
    case 'COMPLETED':
      return `Available until ${formatDateTime(job.expiresAt)}.`;
    case 'FAILED': {
      const { happened, next } = failureOf(job);
      return `${happened} ${next}`;
    }
    case 'EXPIRED':
      return 'This file is no longer available.';
  }
}

/** A reading of the status failed: what is on screen is not current. */
export function staleWords(lastReadAt: Date | null): Words {
  return {
    happened: 'The status could not be loaded.',
    next: lastReadAt ? `Last known at ${formatTime(lastReadAt)}.` : null,
  };
}

// ─── Refusals ────────────────────────────────────────

/** What the person was doing when a call was refused. */
export type RefusedAction = 'REQUEST' | 'DOWNLOAD';

// Null: nobody foresaw it for this action, so the general words with the reference.
type Said = Words | null;

type DownloadCode = Extract<
  ExpErrorCode,
  'EXPORT_NOT_READY' | 'EXPORT_EXPIRED'
>;
type RequestCode = Exclude<ExpErrorCode, DownloadCode>;

const TRY_IN_A_MINUTE = 'Try again in a minute.';

const BY_THE_PLATFORM: Readonly<
  Record<Exclude<PlatformErrorCode, 'NOT_FOUND'>, Said>
> = {
  // The web client sends none of these by construction: a defect if ever seen.
  VALIDATION_FAILED: null,
  MALFORMED_REQUEST: null,
  REQUEST_HEADER_MISSING: null,
  PAYLOAD_TOO_LARGE: null,
  UNSUPPORTED_MEDIA_TYPE: null,
  CONFLICT: null,
  INTERNAL_ERROR: null,
  // The signed-out dialog is this refusal's message; these words are
  // seen only if a call is refused again after the person has signed in again.
  UNAUTHENTICATED: null,
  FORBIDDEN: { happened: 'You no longer have access to exports.', next: null },
  RATE_LIMITED: {
    happened: 'Too many requests.',
    next: TRY_IN_A_MINUTE,
  },
  SERVICE_UNAVAILABLE: {
    happened: 'Orbit 360 is restarting.',
    next: TRY_IN_A_MINUTE,
  },
};

const REQUEST_REFUSED: Readonly<Record<RequestCode | PlatformErrorCode, Said>> =
  {
    ...BY_THE_PLATFORM,
    NOT_FOUND: { happened: 'This cycle could not be found.', next: null },
    EXPORT_CYCLE_NOT_CLOSED: {
      happened: 'Results can be exported once the cycle is closed.',
      next: null,
    },
    EXPORT_RESULTS_NOT_READY: {
      happened: 'The results of this cycle are not ready.',
      next: 'Try again once they are computed.',
    },
    EXPORT_RATEE_NOT_IN_CYCLE: {
      happened: 'This person is not a reviewee in this cycle.',
      next: null,
    },
    EXPORT_LIMIT_REACHED: {
      happened: 'You already have three exports being prepared.',
      next: 'Wait for one to finish, then try again.',
    },
    EXPORT_ALREADY_IN_PROGRESS: {
      happened: 'This export is already being prepared.',
      next: null,
    },
  };

const DOWNLOAD_REFUSED: Readonly<
  Record<DownloadCode | PlatformErrorCode, Said>
> = {
  ...BY_THE_PLATFORM,
  NOT_FOUND: { happened: 'This export could not be found.', next: null },
  EXPORT_NOT_READY: {
    happened: 'This file is not ready to download.',
    next: null,
  },
  EXPORT_EXPIRED: {
    happened: 'This file is no longer available.',
    next: `Files are kept for ${LIFETIME}.`,
  },
};

const REFUSED: Readonly<
  Record<RefusedAction, Readonly<Partial<Record<string, Said>>>>
> = { REQUEST: REQUEST_REFUSED, DOWNLOAD: DOWNLOAD_REFUSED };

const COULD_NOT: Readonly<Record<RefusedAction, string>> = {
  REQUEST: 'The export could not be started.',
  DOWNLOAD: 'The download failed.',
};

/**
 * The words for a refused or failed call, chosen from its code and never from the
 * server's message. A failure nobody foresaw gives the request identifier
 * to quote; it names nobody to report to, since none may be configured.
 */
export function refusalWords(action: RefusedAction, failure: unknown): Words {
  if (failure instanceof NoAnswer) {
    return {
      happened: 'Orbit 360 could not be reached.',
      next: 'Check your connection and try again.',
    };
  }
  const refused = failure instanceof ApiFailure ? failure : null;
  const foreseen = refused ? REFUSED[action][refused.code] : null;
  if (foreseen) {
    return foreseen;
  }
  const reference = refused?.requestId;
  return {
    happened: COULD_NOT[action],
    next: reference
      ? `Try again. If it keeps happening, quote this reference: ${reference}.`
      : 'Try again. If it keeps happening, report it.',
  };
}
