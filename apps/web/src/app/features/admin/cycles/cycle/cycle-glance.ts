import type { CycleDetail, CycleSummary } from '@orbit360/contract';
import {
  type Stage,
  type StatusKind,
  daysBetween,
  formatDate,
  formatDateOnly,
  todayInProductTime,
} from '../../../../shared/ui';
import { counted } from '../cycle-words';

// What a cycle's header and cards say at a glance,
// each derived from what the server sent and from nothing else.

/** The fields of a cycle that the glance reads; both the list row and the detail have them. */
type Dated = Pick<
  CycleSummary,
  'status' | 'startDate' | 'endDate' | 'isPastEndDate'
>;

type Standing = Pick<
  CycleSummary,
  'status' | 'resultsStatus' | 'resultsComputedAt' | 'resultsReleased'
>;

/** "1 Dec to 18 Dec 2026": the window, the year said once where it is the same. */
export function dateRange(
  cycle: Pick<CycleSummary, 'startDate' | 'endDate'>,
): string {
  const start = formatDateOnly(cycle.startDate);
  const end = formatDateOnly(cycle.endDate);
  const year = end.slice(-4);
  return start.endsWith(year)
    ? `${start.slice(0, -5)} to ${end}`
    : `${start} to ${end}`;
}

/** How the due date stands today: only for a cycle that is open, or still to open. */
export function timeLeft(cycle: Dated, today = todayInProductTime()): string {
  if (cycle.status === 'DRAFT') {
    const days = daysBetween(today, cycle.startDate);
    return days !== null && days > 0
      ? `Starts in ${counted(days, 'day', 'days')}`
      : '';
  }
  if (cycle.status !== 'ACTIVE') {
    return '';
  }
  if (cycle.isPastEndDate) {
    return 'Past the end date';
  }
  const days = daysBetween(today, cycle.endDate);
  if (days === null) {
    return '';
  }
  return days === 0 ? 'Due today' : `${counted(days, 'day', 'days')} left`;
}

/** The second pill of a cycle that is closed: where its results stand. */
export function resultsKind(
  cycle: Standing,
): { readonly kind: StatusKind; readonly word: string } | null {
  if (cycle.status !== 'CLOSED' && cycle.status !== 'ARCHIVED') {
    return null;
  }
  if (cycle.resultsReleased) {
    return { kind: 'released', word: 'Released' };
  }
  if (cycle.resultsStatus === 'COMPUTING') {
    return { kind: 'computing', word: 'Computing' };
  }
  if (cycle.resultsStatus === 'FAILED') {
    return { kind: 'failed', word: 'Failed' };
  }
  return cycle.resultsComputedAt
    ? { kind: 'computed', word: 'Ready' }
    : null;
}

/** "27 Nov" from "27 Nov 2026" where the year is the one of `against`: short enough for a stage. */
function withoutYear(date: string, against: string): string {
  const year = against.slice(-4);
  return date.endsWith(year) ? date.slice(0, -5) : date;
}

/** How far along the five stages a cycle is: 0 Draft to 4 Released. */
export function stageOf(cycle: Standing): number {
  if (cycle.status === 'DRAFT') return 0;
  if (cycle.status === 'ACTIVE') return 1;
  if (cycle.resultsReleased) return 4;
  if (cycle.resultsComputedAt && cycle.resultsStatus !== 'COMPUTING') return 3;
  return 2;
}

/**
 * The lifecycle: Draft, Active, Closed, Results computed,
 * Released, each with the date the server recorded or what brings it about.
 */
export function lifecycleOf(cycle: CycleDetail): readonly Stage[] {
  const at = stageOf(cycle);
  const state = (index: number): Stage['state'] =>
    index < at || (index === 4 && at === 4)
      ? 'done'
      : index === at
        ? 'now'
        : 'todo';
  const due = formatDateOnly(cycle.endDate);
  return [
    {
      label: 'Draft',
      state: state(0),
      note: `Created ${formatDate(cycle.createdAt)}`,
    },
    {
      label: 'Active',
      state: state(1),
      note: cycle.activatedAt
        ? at === 1
          ? `Since ${withoutYear(formatDate(cycle.activatedAt), due)}, due ${withoutYear(due, due)}`
          : `From ${formatDate(cycle.activatedAt)}`
        : 'When you activate it',
    },
    {
      label: 'Closed',
      state: state(2),
      note: cycle.closedAt ? formatDate(cycle.closedAt) : 'When you close it',
    },
    {
      label: 'Results computed',
      state: state(3),
      note:
        cycle.resultsStatus === 'COMPUTING'
          ? 'Computing'
          : cycle.resultsComputedAt
            ? formatDate(cycle.resultsComputedAt)
            : 'After closing',
    },
    {
      label: 'Released',
      state: state(4),
      note:
        cycle.resultsReleased && cycle.resultsReleaseChangedAt
          ? formatDate(cycle.resultsReleaseChangedAt)
          : 'When you release them',
    },
  ];
}

/** The end note under the lifecycle: archived is not a stage. */
export function archivedNote(cycle: CycleDetail): string {
  return cycle.archivedAt ? `Archived ${formatDate(cycle.archivedAt)}` : '';
}
