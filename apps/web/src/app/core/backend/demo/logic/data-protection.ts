import {
  RETENTION_DEFAULT,
  type CyclePurpose,
  type DataProtectionOfficer,
  type DataRequestKind,
  type DataRequestOutcome,
  type DateOnly,
  type IsoDateTime,
  type RetentionMonths,
  type UserId,
} from '@orbit360/contract';
import type { CycleRow, ReadState } from '../state';

/**
 * What the test-only backend keeps of personal data rules, beside its
 * settings: the officer and the retention period, who has read which
 * cycle's notice, and the requests people made. It refuses nothing a
 * database would: the database's own tests hold those rules.
 */

export interface KeptDataProtection {
  readonly officer: DataProtectionOfficer | null;
  readonly retentionMonths: RetentionMonths;
  readonly editCounter: number;
}

export interface NoticeSeenRow {
  readonly cycleId: string;
  readonly userId: UserId;
  readonly seenAt: IsoDateTime;
}

export interface DataRequestRow {
  readonly id: string;
  readonly userId: UserId;
  readonly kind: DataRequestKind;
  readonly text: string;
  readonly madeAt: IsoDateTime;
  readonly status: 'OPEN' | DataRequestOutcome;
  readonly outcomeNote: string | null;
  readonly closedAt: IsoDateTime | null;
}

const EMPTY: KeptDataProtection = {
  officer: null,
  retentionMonths: RETENTION_DEFAULT,
  editCounter: 0,
};

export const keptOf = (state: ReadState): KeptDataProtection =>
  (state.settings['dataProtection'] as KeptDataProtection | undefined) ?? EMPTY;

export const noticesSeenOf = (state: ReadState): readonly NoticeSeenRow[] =>
  (state.settings['noticeSeen'] as readonly NoticeSeenRow[] | undefined) ?? [];

export const requestsOf = (state: ReadState): readonly DataRequestRow[] =>
  (state.settings['dataRequests'] as readonly DataRequestRow[] | undefined) ??
  [];

/** A cycle's purpose, where one was given. */
export const purposeOf = (cycle: CycleRow): CyclePurpose | null =>
  (cycle as CycleRow & { readonly purpose?: CyclePurpose | null }).purpose ??
  null;

/** The day a moment falls on, a number of days later. */
export function daysAfter(moment: string, days: number): DateOnly {
  const date = new Date(moment);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10) as DateOnly;
}

/** The day a closed cycle passes the retention period; `null` while it is not closed. */
export function deleteOnOf(state: ReadState, cycle: CycleRow): DateOnly | null {
  if (cycle.closedAt === null) {
    return null;
  }
  const date = new Date(cycle.closedAt);
  date.setUTCMonth(date.getUTCMonth() + keptOf(state).retentionMonths);
  return date.toISOString().slice(0, 10) as DateOnly;
}
