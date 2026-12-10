import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { CycleSummary } from '@orbit360/contract';
import {
  EmptyStateComponent,
  IconComponent,
  ProgressRingComponent,
  StatusComponent,
  formatDateOnly,
  formatDateTime,
  nameLength,
  type NameLength,
} from '../../../shared/ui';
import type { Loaded } from '../../reports/data/loaded';
import {
  CYCLE_KIND,
  CYCLE_STATUS,
  resultsLook,
  submittedShare,
} from './reports.words';

const SKELETON_CARDS = [1, 2, 3];

/** A cycle as a card of the Reports landing page shows it. */
interface CycleCard {
  readonly id: string;
  readonly name: string;
  /** How long the name is, so that a phone can keep it to two lines. */
  readonly fit: NameLength;
  readonly status: {
    readonly kind: CycleSummary['status'];
    readonly word: string;
  };
  readonly results: ReturnType<typeof resultsLook>;
  readonly computed: string;
  readonly dates: string;
  readonly submitted: number;
  readonly assigned: number;
  readonly share: number | null;
}

function card(cycle: CycleSummary): CycleCard {
  const submitted = cycle.submittedAssignmentCount ?? 0;
  const assigned = cycle.assignmentCount ?? 0;
  const [start, end] = [
    formatDateOnly(cycle.startDate),
    formatDateOnly(cycle.endDate),
  ];
  return {
    id: cycle.id,
    name: cycle.name,
    fit: nameLength(cycle.name),
    status: { kind: cycle.status, word: CYCLE_STATUS[cycle.status] },
    results: resultsLook(cycle),
    computed: cycle.resultsComputedAt
      ? formatDateTime(cycle.resultsComputedAt)
      : '',
    dates: start && end ? `${start} to ${end}` : '',
    submitted,
    assigned,
    share: submittedShare(submitted, assigned),
  };
}

/**
 * The Reports landing page's cycles: the cycles that
 * can have results, closed and archived, as cards with the state of their results,
 * forms submitted as a ring, when results were computed, and "Open reports". The
 * latest cycle with results comes first and larger. Cycles still running are listed
 * beneath in a line each. It shows exactly one of loading, cards, nothing yet and a
 * failure.
 */
@Component({
  selector: 'app-report-cycles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    EmptyStateComponent,
    IconComponent,
    ProgressRingComponent,
    StatusComponent,
  ],
  templateUrl: './report-cycles.component.html',
  styleUrl: './report-cycles.component.scss',
})
export class ReportCyclesComponent {
  /** The cycles, newest end date first, as the store read them. */
  readonly cycles = input.required<Loaded<readonly CycleSummary[]>>();
  /** The cycles failed to load and are to be read again. */
  readonly retry = output<void>();

  protected readonly skeletonCards = SKELETON_CARDS;
  protected readonly cycleKind = CYCLE_KIND;

  private readonly all = computed(() => {
    const cycles = this.cycles();
    return cycles.kind === 'CONTENT' ? cycles.value.map(card) : [];
  });

  /** Closed and archived cycles; the latest with results first, then in the server's order. */
  protected readonly closed = computed(() => {
    const closed = this.all().filter(
      ({ status }) => status.kind === 'CLOSED' || status.kind === 'ARCHIVED',
    );
    const lead = closed.findIndex((entry) => entry.computed);
    return lead > 0
      ? [closed[lead], ...closed.filter((_, index) => index !== lead)]
      : closed;
  });

  /** Whether the first card is a cycle with results, drawn larger. */
  protected readonly featured = computed(() => !!this.closed()[0]?.computed);

  /** Drafts and active cycles: no reports until they close. */
  protected readonly open = computed(() =>
    this.all().filter(
      ({ status }) => status.kind === 'DRAFT' || status.kind === 'ACTIVE',
    ),
  );
}
