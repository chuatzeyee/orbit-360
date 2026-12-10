import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  takeUntilDestroyed,
  toObservable,
  toSignal,
} from '@angular/core/rxjs-interop';
import type { ParamMap, Params } from '@angular/router';
import { RouterLink } from '@angular/router';
import {
  CYCLE_STATUSES,
  type CycleListRequest,
  type CycleStatus,
  type CycleSummary,
} from '@orbit360/contract';
import { catchError, filter, forkJoin, map, of, switchMap, take } from 'rxjs';
import {
  EmptyStateComponent,
  IconComponent,
  type IconName,
  nameLength,
  PAGE_HEADER,
  ProgressRingComponent,
  StatusComponent,
  TableFootComponent,
} from '../../../../shared/ui';
import {
  PagedList,
  type PageQuery,
} from '../../../../shared/ui/list/paged-list';
import { AdminHomeApi } from '../../dashboard/admin-home.api';
import { GetStartedComponent } from '../../dashboard/get-started.component';
import { CYCLE_STATUS_KIND, CYCLE_STATUS_WORD } from '../cycle-labels';
import { explain } from '../cycle-messages';
import { FailedComponent } from '../cycle-states.component';
import { LIST, RESULTS, outOf, surveyOf } from '../cycle-words';
import { CyclesApi } from '../cycles.api';
import {
  dateRange,
  resultsKind,
  stageOf,
  timeLeft,
} from '../cycle/cycle-glance';

/** The list's query, as the address holds it: the page, and a state when one is chosen. */
export interface CycleListQuery extends PageQuery {
  readonly status?: CycleStatus;
}

const isStatus = (value: string | null): value is CycleStatus =>
  (CYCLE_STATUSES as readonly (string | null)[]).includes(value);

/** `?page=2&status=ACTIVE`; nothing for the first page and for every state. */
export const BY_PAGE_AND_STATUS = {
  fromAddress: (params: ParamMap): CycleListQuery => {
    const page = Number(params.get('page'));
    const status = params.get('status');
    return {
      page: Number.isInteger(page) && page > 1 ? page : 1,
      ...(isStatus(status) ? { status } : {}),
    };
  },
  toAddress: (query: CycleListQuery): Params => ({
    page: query.page > 1 ? query.page : null,
    status: query.status ?? null,
  }),
} as const;

interface Filter {
  readonly key: string;
  readonly label: string;
  readonly status: CycleStatus | null;
  readonly icon?: IconName;
}

const FILTERS: readonly Filter[] = [
  { key: 'ALL', label: 'All', status: null },
  { key: 'DRAFT', label: 'Draft', status: 'DRAFT', icon: 'edit' },
  { key: 'ACTIVE', label: 'Active', status: 'ACTIVE', icon: 'activate' },
  { key: 'CLOSED', label: 'Closed', status: 'CLOSED', icon: 'closed' },
  { key: 'ARCHIVED', label: 'Archived', status: 'ARCHIVED', icon: 'archive' },
];

const STAGES = [
  'Draft',
  'Active',
  'Closed',
  'Results computed',
  'Released',
] as const;

/**
 * The cycle list: cycles as cards
 * in two columns, most recently created first, each with its true state, its survey, its
 * window, where it is in its lifecycle, and its submitted assignments out of its total.
 * Filter chips narrow it to one state (the route's `status`), with the count of each. It
 * shows exactly one of loading, cards, the empty state and the failed state; the page and
 * the state chosen are kept in the address. The whole card leads to the cycle. With no
 * cycle at all, the chips and the header's action give way to the steps to a first one.
 */
@Component({
  selector: 'app-cycle-list-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    PAGE_HEADER,
    EmptyStateComponent,
    FailedComponent,
    GetStartedComponent,
    IconComponent,
    ProgressRingComponent,
    StatusComponent,
    TableFootComponent,
  ],
  templateUrl: './cycle-list.page.html',
  styleUrl: './cycle-list.page.scss',
})
export class CycleListPage {
  private readonly api = inject(CyclesApi);
  private readonly homeApi = inject(AdminHomeApi);

  protected readonly words = LIST;
  protected readonly status = CYCLE_STATUS_WORD;
  protected readonly kind = CYCLE_STATUS_KIND;
  protected readonly filters = FILTERS;
  protected readonly stages = STAGES;
  protected readonly survey = surveyOf;
  protected readonly results = RESULTS.line;
  protected readonly resultsOf = resultsKind;
  protected readonly range = dateRange;
  protected readonly fit = nameLength;
  /** Stages done before this one; every stage is done once the results are released. */
  protected readonly stageAt = (cycle: CycleSummary): number =>
    stageOf(cycle) === STAGES.length - 1 ? STAGES.length : stageOf(cycle);
  protected readonly placeholders = [1, 2, 3, 4];

  protected readonly list = new PagedList<CycleSummary, CycleListQuery>({
    ...BY_PAGE_AND_STATUS,
    read: (query) => this.api.list(query),
  });

  /** How many cycles each chip would show: read once, and left out where it cannot be. */
  protected readonly counts = signal<Readonly<Record<string, number>>>({});

  protected readonly loading = computed(() => this.list.status() === 'loading');
  /** The lede counts what is there, and says nothing while that is not known. */
  protected readonly lede = computed(() =>
    this.list.status() === 'content' ? this.words.lede(this.list.total()) : '',
  );
  protected readonly failure = computed(() =>
    explain(this.list.failure(), this.words.failed),
  );
  /** No cycle at all, and no state chosen: the steps to a first cycle stand alone. */
  protected readonly firstRun = computed(
    () => this.list.status() === 'empty' && !this.list.query().status,
  );
  /**
   * Whether a survey version is on offer, read from the home the first time
   * there is no cycle; null until then. Where it cannot be read, the steps start at the
   * survey, which is never wrong.
   */
  protected readonly surveyReady = toSignal(
    toObservable(this.firstRun).pipe(
      filter(Boolean),
      take(1),
      switchMap(() =>
        this.homeApi.home().pipe(
          map((home) => home.surveyVersionOnOffer),
          catchError(() => of(false)),
        ),
      ),
    ),
    { initialValue: null },
  );
  protected readonly filterWord = computed(() => {
    const status = this.list.query().status;
    return status ? this.status[status].word.toLowerCase() : '';
  });

  constructor() {
    forkJoin(
      FILTERS.map((filter) => {
        const request: CycleListRequest = {
          page: 1,
          pageSize: 1,
          ...(filter.status ? { status: filter.status } : {}),
        };
        return this.api.list(request).pipe(
          map((page) => [filter.key, page.total] as const),
          catchError(() => of(null)),
        );
      }),
    )
      .pipe(takeUntilDestroyed())
      .subscribe((pairs) =>
        this.counts.set(
          Object.fromEntries(pairs.filter((pair) => pair !== null)),
        ),
      );
  }

  protected choose(status: CycleStatus | null): void {
    this.list.show(status ? { status } : { status: undefined });
  }

  /** How far the ring is drawn. The figure itself is in words beside it. */
  protected share(cycle: CycleSummary): number {
    return (cycle.submittedAssignmentCount / cycle.assignmentCount) * 100;
  }

  protected progress(cycle: CycleSummary): string {
    return outOf(cycle.submittedAssignmentCount, cycle.assignmentCount);
  }

  protected left(cycle: CycleSummary): string {
    return timeLeft(cycle);
  }

  protected stageLabel(cycle: CycleSummary): string {
    const at = stageOf(cycle);
    return `Lifecycle: ${STAGES[at]}, stage ${at + 1} of ${STAGES.length}`;
  }
}
