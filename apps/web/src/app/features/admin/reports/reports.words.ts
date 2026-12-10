// What the Reports page says, each sentence a pure function of what the server sent.
import type {
  AnonymousGroupType,
  CycleStatus,
  CycleSummary,
  RateeReportSortField,
  SortDirection,
} from '@orbit360/contract';
import {
  type StatusKind,
} from '../../../shared/ui';
import { GROUP_NAME } from '../../reports/report-view/stand-ins/group-words';
import type { ListQuery } from './list-query';

// The states of a cycle as this page names them. They give way to the labels of
// enumerated values with the other stand-ins.
export const CYCLE_STATUS: Readonly<Record<CycleStatus, string>> = {
  DRAFT: 'Draft',
  ACTIVE: 'Active',
  CLOSED: 'Closed',
  ARCHIVED: 'Archived',
};

/** How many stored answers the results left out, for the whole cycle and with no further detail. */
export function leftOut(count: number): string {
  return count === 1
    ? 'Invalid answer, not counted'
    : 'Invalid answers, not counted';
}

/** The latest attempt failed and the earlier results stand. The reason is the server's sentence. */
export function latestAttemptFailed(reason: string): string {
  return `Computing again failed: ${reason.replace(/\.$/, '')}. The earlier results are shown.`;
}

/** The rater groups not shown in one person's report, named once each and never counted. */
export function groupsNotShown(groups: readonly AnonymousGroupType[]): string {
  const [first, second] = groups.map((group) => GROUP_NAME[group]);
  if (!first) {
    return 'None';
  }
  return second
    ? `${first} and ${second.toLowerCase()} not shown`
    : `${first} not shown`;
}

export interface Order {
  /** The value of the order's option: the field and the direction. */
  readonly value: string;
  readonly sort: RateeReportSortField;
  readonly direction: SortDirection;
  /** As the choice is offered, and as the foot of the table says it. */
  readonly label: string;
  readonly foot: string;
}

const order = (
  sort: RateeReportSortField,
  direction: SortDirection,
  label: string,
  foot: string,
): Order => ({ value: `${sort}:${direction}`, sort, direction, label, foot });

/** The four orders of the list. Nothing derived from an answer can be one. */
export const ORDERS: readonly Order[] = [
  order('displayName', 'asc', 'Name, A to Z', 'by name'),
  order('displayName', 'desc', 'Name, Z to A', 'by name, Z to A'),
  order('completion', 'desc', 'Most complete first', 'most complete first'),
  order('completion', 'asc', 'Least complete first', 'least complete first'),
];

export function orderOf({ sort, direction }: ListQuery): Order {
  return (
    ORDERS.find(
      (entry) => entry.sort === sort && entry.direction === direction,
    ) ?? ORDERS[0]
  );
}

/** The state of a cycle's results as a status pill: its kind (hue and icon) and its word. */
export interface ResultsLook {
  readonly kind: StatusKind;
  readonly word: string;
}

/** What a cycle's results are, from what the list of cycles says of them. */
export function resultsLook({
  resultsStatus,
  resultsComputedAt,
  resultsReleased,
}: Pick<
  CycleSummary,
  'resultsStatus' | 'resultsComputedAt' | 'resultsReleased'
>): ResultsLook {
  if (resultsStatus === 'COMPUTING') {
    return { kind: 'computing', word: 'Computing' };
  }
  if (resultsComputedAt) {
    return resultsReleased
      ? { kind: 'released', word: 'Released' }
      : { kind: 'computed', word: 'Ready' };
  }
  return resultsStatus === 'FAILED'
    ? { kind: 'failed', word: 'Failed' }
    : { kind: 'not-started', word: 'Not computed' };
}

/** The kind of status pill that goes with each state of a cycle. */
export const CYCLE_KIND: Readonly<Record<CycleStatus, StatusKind>> = {
  DRAFT: 'draft',
  ACTIVE: 'active',
  CLOSED: 'closed',
  ARCHIVED: 'archived',
};

/** Forms submitted out of forms assigned, as a share from 0 to 100; null where none were assigned. */
export function submittedShare(submitted: number, assigned: number): number | null {
  return assigned > 0 ? Math.round((submitted / assigned) * 100) : null;
}

/** "8 reports", "1 report". */
export function reportCount(count: number): string {
  return count === 1 ? '1 report' : `${count} reports`;
}
