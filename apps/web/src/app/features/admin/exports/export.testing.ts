import type {
  CycleId,
  CycleRef,
  ErrorCode,
  ExportJobDetail,
  ExportJobId,
  IsoDateTime,
  PersonRef,
  UserId,
} from '@orbit360/contract';
import { ERROR_STATUS } from '@orbit360/contract';
import { ApiFailure } from '../../../core/api/api-failure';

// What the specs of this folder share. Test sources only. Every value is typed by the
// contract, so a change to a wire type fails here before it fails on a screen.

export const CYCLE: CycleRef = {
  id: 'c-1' as CycleId,
  name: 'Mid-year 360 review 2026',
};

export const RATEE: PersonRef = {
  id: 'u-7' as UserId,
  displayName: 'Tansy Wynn Lowe',
};

export const JOB_ID = 'e-1' as ExportJobId;

/** 26 Nov 2026, 14:30 in product time, and seven days later. */
export const COMPLETED_AT = '2026-11-26T06:30:00.000Z' as IsoDateTime;
export const EXPIRES_AT = '2026-12-03T06:30:00.000Z' as IsoDateTime;

/** An export job as the route first answers: queued, for one reviewee, as XLSX. */
export function aJob(extra: Partial<ExportJobDetail> = {}): ExportJobDetail {
  return {
    id: JOB_ID,
    cycle: CYCLE,
    ratee: RATEE,
    format: 'XLSX',
    status: 'QUEUED',
    failureReason: null,
    requestedBy: { id: 'u-1' as UserId, displayName: 'Priya Norwood' },
    requestedAt: '2026-11-26T06:29:00.000Z' as IsoDateTime,
    completedAt: null,
    expiresAt: null,
    ...extra,
  };
}

export function completed(
  extra: Partial<ExportJobDetail> = {},
): ExportJobDetail {
  return aJob({
    status: 'COMPLETED',
    completedAt: COMPLETED_AT,
    expiresAt: EXPIRES_AT,
    ...extra,
  });
}

/** A refusal as the access layer hands it over; the message is the server's and is never shown. */
export function refusedWith(code: ErrorCode, details?: unknown): ApiFailure {
  return new ApiFailure(
    ERROR_STATUS[code],
    code,
    'A sentence from the server.',
    details,
    'req-9',
  );
}
