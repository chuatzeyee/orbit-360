import type { ExportFormat } from '@orbit360/contract';
import { productTimeParts } from './figures';

const CYCLE_LENGTH = 40;
const USERNAME_LENGTH = 30;

export interface NamedExport {
  readonly cycleName: string;
  /** The ratee's username; `null` where the export covers every ratee of the cycle. */
  readonly rateeUsername: string | null;
  readonly format: ExportFormat;
  /** When the job was requested. */
  readonly requestedAt: Date;
}

/**
 * The name a downloaded file is saved under:
 * `orbit360-<cycle>-<scope>-<date>-<time>.<extension>`, as in
 * `orbit360-mid-year-360-2026-all-26Nov2026-1430.xlsx`.
 *
 * It is built only from stored values, each reduced to the letters a to z,
 * digits and hyphens, so it needs no encoding in a header and nothing sent
 * with a request can reach it.
 */
export function fileNameOf(job: NamedExport): string {
  const cycle = reduced(job.cycleName, CYCLE_LENGTH) || 'cycle';
  const scope =
    job.rateeUsername === null
      ? 'all'
      : reduced(job.rateeUsername, USERNAME_LENGTH) || 'reviewee';
  const { year, month, day, hour, minute } = productTimeParts(job.requestedAt);
  const date = `${String(day).padStart(2, '0')}${month}${year}`;

  return `orbit360-${cycle}-${scope}-${date}-${hour}${minute}.${job.format.toLowerCase()}`;
}

/** Lower case; every run of other characters one hyphen; none at either end, nor at the cut. */
function reduced(text: string, length: number): string {
  const hyphenated = text.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return trimmed(trimmed(hyphenated).slice(0, length));
}

function trimmed(text: string): string {
  return text.replace(/^-+|-+$/g, '');
}
