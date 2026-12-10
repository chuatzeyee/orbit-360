import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import type { CycleId, ExportFormat } from '@orbit360/contract';
import {
  BreadcrumbsComponent,
  BusyDirective,
  type Crumb,
  IconComponent,
  type IconName,
  PAGE_HEADER,
  StatTileComponent,
  StatusComponent,
  type Tone,
  formatDateTime,
} from '../../../shared/ui';
import { RecordTitle } from '../../reports/data/page-title';
import {
  type RefusalWords,
  refusalWords,
} from '../../reports/report-view/stand-ins/refusal-words';
import { ExportControlComponent } from '../exports';
import { type ListQuery, addressOf, readQuery } from './list-query';
import { ReportCyclesComponent } from './report-cycles.component';
import { ReportsListComponent } from './reports-list.component';
import { ReportsStore } from './reports.store';
import {
  CYCLE_KIND,
  CYCLE_STATUS,
  latestAttemptFailed,
  leftOut,
  reportCount,
  resultsLook,
  submittedShare,
} from './reports.words';

/** What stands in the list's place while a cycle has no reports to list. */
interface StateCard {
  readonly icon: IconName;
  readonly tone: Tone;
  readonly heading: string;
  readonly detail: string;
}

const REPORTS_CRUMB: Crumb = {
  label: 'Reports',
  link: '/admin/reports',
  icon: 'report',
};

const NO_SUCH_CYCLE: RefusalWords = {
  title: 'This cycle could not be found.',
  next: 'Choose another cycle.',
  tryAgain: false,
  toCycleReports: false,
};

const CHECK_FAILED = {
  OK: '',
  RETRYING: 'The progress could not be checked. Checking again.',
  STOPPED: 'The progress could not be checked.',
};

/**
 * Reports: `/admin/reports` and `/admin/reports/:cycleId`. The cycle, the page, the
 * search and the order are in the address, so reloading, Back and a pasted address
 * show what the address names. The page reads the state of the cycle's
 * results and shows exactly one of the states of the design; it lists
 * completion and the groups not shown, and no figure derived from an answer.
 */
@Component({
  selector: 'app-reports-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PAGE_HEADER,
    BreadcrumbsComponent,
    BusyDirective,
    IconComponent,
    StatTileComponent,
    StatusComponent,
    ReportCyclesComponent,
    ReportsListComponent,
    ExportControlComponent,
  ],
  providers: [ReportsStore],
  templateUrl: './reports.page.html',
  styleUrl: './reports.page.scss',
})
export class ReportsPage {
  /** The cycle, from the address; none while a cycle is still to be chosen. */
  readonly cycleId = input<CycleId>();
  /** The page, the search and the order, from the query string. */
  readonly page = input<string>();
  readonly search = input<string>();
  readonly sort = input<string>();
  readonly direction = input<string>();

  protected readonly store = inject(ReportsStore);
  /** The one file format offered here: a CSV file, which is written in the browser. */
  protected readonly offered: readonly ExportFormat[] = ['CSV'];
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly title = inject(RecordTitle);
  private readonly injector = inject(Injector);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;

  private focusOnProgress = false;

  private readonly read = computed(() =>
    readQuery({
      page: this.page(),
      search: this.search(),
      sort: this.sort(),
      direction: this.direction(),
    }),
  );
  protected readonly query = computed(() => this.read().query);

  /** The way back: Reports, then the cycle in view. */
  protected readonly crumbs = computed((): readonly Crumb[] => {
    const detail = this.store.detail();
    return detail
      ? [REPORTS_CRUMB, { label: detail.cycleName, icon: 'cycle' }]
      : [REPORTS_CRUMB];
  });

  /** What the page belongs to: the cycle in view, its state as a pill, and whether its results are released. */
  protected readonly cycle = computed(() => {
    const detail = this.store.detail();
    if (!detail) {
      return null;
    }
    const released = detail.resultsReleased
      ? 'Released to reviewees and managers'
      : 'Not released';
    return {
      name: detail.cycleName,
      status: CYCLE_STATUS[detail.cycleStatus],
      kind: CYCLE_KIND[detail.cycleStatus],
      results: detail.resultsStatus ? resultsLook(detail) : null,
      release: detail.resultsComputedAt ? released : '',
    };
  });

  /** "8 reports". */
  protected readonly count = computed(() =>
    reportCount(this.store.detail()?.rateeCount ?? 0),
  );

  /** When the results in place were computed: "27 Nov 2026, 10:31". */
  protected readonly computedAt = computed(() => {
    const at = this.store.detail()?.resultsComputedAt;
    return at ? formatDateTime(at) : '';
  });

  /** Forms submitted of forms assigned, from the cycle's line in the list of cycles; null where it is not there. */
  protected readonly forms = computed(() => {
    const cycles = this.store.cycles();
    const id = this.store.detail()?.cycleId;
    const found =
      cycles.kind === 'CONTENT'
        ? cycles.value.find((cycle) => cycle.id === id)
        : undefined;
    const assigned = found?.assignmentCount ?? 0;
    const submitted = found?.submittedAssignmentCount ?? 0;
    const share = submittedShare(submitted, assigned);
    return share === null ? null : { submitted, assigned, share };
  });

  /** What a failure to read the cycle says, chosen by its code. */
  protected readonly failed = computed(() => {
    const failure = this.store.failure();
    if (!failure) {
      return null;
    }
    return failure.code === 'REPORT_NOT_FOUND' ||
      failure.code === 'VALIDATION_FAILED'
      ? NO_SUCH_CYCLE
      : refusalWords(failure, 'reports');
  });

  /** The opening of the page: the cycle's name, or what went wrong in reading it. */
  protected readonly head = computed(() => {
    const detail = this.store.detail();
    if (this.store.view() === 'LOAD_FAILED') {
      return {
        heading: this.failed()?.title ?? '',
        lede: this.failed()?.next ?? '',
      };
    }
    return { heading: detail?.cycleName ?? '', lede: '' };
  });

  /** The true situation of a cycle that has no list yet, in the list's place. */
  protected readonly stateCard = computed((): StateCard | null => {
    const detail = this.store.detail();
    switch (this.store.view()) {
      case 'NOT_CLOSED':
        return {
          icon: 'in-progress',
          tone: 'amber',
          heading: 'Reports appear when the cycle is closed.',
          detail: '',
        };
      case 'NOT_COMPUTED':
        return {
          icon: 'computed',
          tone: 'iris',
          heading: 'The results have not been computed yet.',
          detail: '',
        };
      case 'FIRST_COMPUTING':
        return {
          icon: 'saving',
          tone: 'iris',
          heading: 'The results are being computed.',
          detail: '',
        };
      case 'FAILED':
        return {
          icon: 'failed',
          tone: 'rose',
          heading: 'The results could not be computed.',
          detail: detail?.resultsFailureReason ?? '',
        };
      default:
        return null;
    }
  });

  /** What the page says while results are being computed, where focus rests after "Compute again". */
  protected readonly progress = computed(() => {
    if (!this.store.computing()) {
      return '';
    }
    const waiting =
      this.store.view() === 'LISTING'
        ? 'Computing the results again. These reports show the earlier results.'
        : 'The reports appear here when they are ready.';
    return [waiting, CHECK_FAILED[this.store.checking()]]
      .filter(Boolean)
      .join(' ');
  });

  /** The latest attempt failed and the earlier results stand. */
  protected readonly attemptFailed = computed(() => {
    const detail = this.store.detail();
    return detail?.resultsFailureReason &&
      this.store.view() === 'LISTING' &&
      !this.store.computing()
      ? latestAttemptFailed(detail.resultsFailureReason)
      : '';
  });

  protected readonly leftOut = computed(() => {
    const count = this.store.detail()?.excludedAnswerCount ?? 0;
    return this.store.view() === 'LISTING' && count > 0 ? leftOut(count) : '';
  });

  /** A refusal to compute again, worded by its code. */
  protected readonly refused = computed(() => {
    const refusal = this.store.refusal();
    return refusal ? refusalWords(refusal, 'reports') : null;
  });

  constructor() {
    this.store.loadCycles();

    effect(() => {
      const cycleId = this.cycleId() ?? null;
      const { query, corrected } = this.read();
      untracked(() => {
        this.store.open(cycleId, query);
        if (corrected) {
          this.show(query, true);
        }
      });
    });

    // The route's title is set again at every move, to another page of the list
    // included; the cycle's name is put back each time.
    effect(() => {
      const detail = this.store.detail();
      this.read();
      if (detail) {
        this.title.set(`Reports: ${detail.cycleName}`);
      }
    });

    // A page beyond the last holds no rows and the true total: the address is put right.
    effect(() => {
      const list = this.store.list();
      if (list?.kind === 'CONTENT' && list.value.items.length === 0) {
        const { total, pageSize } = list.value;
        const last = Math.ceil(total / pageSize);
        untracked(() => {
          if (last >= 1 && last < this.query().page) {
            this.show({ ...this.query(), page: last }, true);
          }
        });
      }
    });

    // Once a computation that was asked for here has started, focus rests on the line
    // that says so: the button that was pressed may no longer be on the page.
    effect(() => {
      if (this.store.computing() && this.focusOnProgress) {
        this.focusOnProgress = false;
        afterNextRender(
          () => this.host.querySelector<HTMLElement>('.progress')?.focus(),
          { injector: this.injector },
        );
      }
    });
  }

  /** Another page, search or order: merged into what the address says now. */
  protected change(part: Partial<ListQuery>): void {
    this.show({ ...this.query(), ...part });
  }

  protected computeAgain(): void {
    this.focusOnProgress = true;
    this.store.computeAgain();
  }

  /** Puts the page, the search and the order in the address, which is what shows them. */
  private show(query: ListQuery, replaceUrl = false): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: addressOf(query),
      replaceUrl,
    });
  }
}
