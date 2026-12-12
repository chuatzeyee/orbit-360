import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { CoachStatus } from '@orbit360/contract';
import { CoachApi } from '../coach/coach.api';
import { CoachComponent } from '../coach/coach.component';
import { ReportGuideComponent } from '../guide/report-guide.component';
import { AnswerNoticeComponent } from '../../data-protection/answer-notice.component';
import { RouterLink } from '@angular/router';
import type { CycleId, UserId } from '@orbit360/contract';
import {
  BreadcrumbsComponent,
  type Crumb,
  IconComponent,
  IllustrationComponent,
  PAGE_HEADER,
  SkeletonComponent,
} from '../../../shared/ui';
import { REPORTS_TO_READ } from '../../../core/layout/report-availability';
import { RecordTitle } from '../data/page-title';
import { ReportViewComponent } from '../report-view/report-view.component';
import { refusalWords } from '../report-view/stand-ins/refusal-words';
import { ReaderReportStore } from './reader-report.store';
import {
  MY_REPORTS,
  NOT_YOURS,
  type ReaderView,
  TEAM_REPORTS,
} from './reader.words';

const NO_COACH: CoachStatus = { offered: false };
/** The coach's column on a desk, and the space kept between it and the report. */
const COLUMN = { from: '(min-width: 900px)', width: 420, gap: 24 } as const;

const LISTS = {
  mine: { label: MY_REPORTS, link: '/reports', icon: 'report-file' },
  team: { label: TEAM_REPORTS, link: '/reports/team', icon: 'group-report' },
} as const;

/**
 * A report as its ratee or their recorded manager reads it:
 * `/reports/:cycleId/:rateeId` from My reports, `/reports/team/:cycleId/:rateeId` from
 * Team reports. It is the report view and nothing else: no export, no computation, no
 * release and no administration locator. The breadcrumbs lead
 * back to the list it was opened from. A report not released yet is said kindly, with
 * the way back, and the navigation is told to read its availability again.
 */
@Component({
  selector: 'app-reader-report-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AnswerNoticeComponent,
    CoachComponent,
    ReportGuideComponent,
    RouterLink,
    PAGE_HEADER,
    BreadcrumbsComponent,
    IconComponent,
    IllustrationComponent,
    SkeletonComponent,
    ReportViewComponent,
  ],
  providers: [ReaderReportStore],
  host: {
    '[style.padding-inline-end.px]': 'room() || null',
    '(window:resize)': 'makeRoom()',
  },
  templateUrl: './reader-report.page.html',
  styleUrl: './reader-report.page.scss',
})
export class ReaderReportPage {
  readonly cycleId = input.required<CycleId>();
  readonly rateeId = input.required<UserId>();
  /** The list the report was opened from, from the route's data. */
  readonly view = input<ReaderView>('mine');

  protected readonly store = inject(ReaderReportStore);
  private readonly title = inject(RecordTitle);
  protected readonly skeletons = [1, 2];
  /** The guide is open. Kept nowhere. */
  protected readonly guide = signal(false);
  private readonly guideView = viewChild(ReportGuideComponent);

  private readonly coachApi = inject(CoachApi);
  /** Whether the coach is offered for this report, and who runs it. Off until the server says otherwise. */
  protected readonly coachStatus = signal<CoachStatus>(NO_COACH);
  protected readonly coachOffered = computed(
    () => this.view() === 'mine' && this.coachStatus().offered,
  );
  /** The coach was opened on this page: its code is fetched then, and not before. */
  protected readonly coachOpened = signal(false);
  protected readonly coachOpen = signal(false);
  /** The coach answered at least once while this page was open. */
  protected readonly coached = signal(false);
  /** How far the page moves over on a desk, so the coach's column covers nothing of the report. */
  protected readonly room = signal(0);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly toRead = inject(REPORTS_TO_READ);

  /** The list the breadcrumbs name: the one the report was opened from. */
  protected readonly list = computed(() => LISTS[this.view()]);

  /**
   * Where the way back leads: the list the report was opened from, unless that is a
   * team list the reader does not have, when it is their own.
   */
  protected readonly wayBack = computed(() =>
    this.view() === 'team' && !this.toRead().team ? LISTS.mine : this.list(),
  );

  protected readonly crumbs = computed((): readonly Crumb[] => {
    const state = this.store.report();
    const list: Crumb = this.list();
    if (state.kind !== 'CONTENT') {
      // Never a crumb to a team list the reader does not have.
      return [this.wayBack(), { label: 'Report' }];
    }
    const { cycle, ratee } = state.value;
    return this.view() === 'team'
      ? [
          list,
          { label: cycle.name, icon: 'cycle' },
          { label: ratee.displayName },
        ]
      : [list, { label: cycle.name }];
  });

  protected readonly words = computed(() => {
    const state = this.store.report();
    if (state.kind === 'FAILED' && state.code === 'FORBIDDEN') {
      return NOT_YOURS;
    }
    return refusalWords(
      state.kind === 'FAILED'
        ? state
        : { code: null, details: undefined, requestId: null },
      'report',
    );
  });

  /** A report this reader may not read: said as a matter of access, not as a fault. */
  protected readonly notYours = computed(() => {
    const state = this.store.report();
    return state.kind === 'FAILED' && state.code === 'FORBIDDEN';
  });

  /** A report that exists but is not released yet: told as news, not as a fault. */
  protected readonly notYet = computed(() => {
    const state = this.store.report();
    return state.kind === 'FAILED' && state.code === 'REPORT_NOT_RELEASED';
  });

  protected readonly said = computed(() => {
    const state = this.store.report();
    if (state.kind === 'CONTENT') {
      return `Report for ${state.value.ratee.displayName} loaded`;
    }
    return state.kind === 'FAILED' ? this.words().title : '';
  });

  constructor() {
    effect(() => {
      const [cycleId, rateeId] = [this.cycleId(), this.rateeId()];
      untracked(() => this.store.load(cycleId, rateeId));
    });
    // Asked once the reader's own report is on the page. Any failure reads
    // as "not offered": the report and the guide are complete without it.
    effect(() => {
      const state = this.store.report();
      const [cycleId, view] = [this.cycleId(), this.view()];
      untracked(() => {
        this.coachStatus.set(NO_COACH);
        this.coachOpen.set(false);
        if (state.kind !== 'CONTENT' || view !== 'mine') {
          return;
        }
        this.coachApi.status(cycleId).subscribe({
          next: (status) =>
            this.coachStatus.set(status?.offered === true ? status : NO_COACH),
          error: () => this.coachStatus.set(NO_COACH),
        });
      });
    });
    effect(() => {
      this.coachOpen();
      untracked(() => this.makeRoom());
    });
    effect(() => {
      const state = this.store.report();
      if (state.kind === 'CONTENT') {
        this.title.set(
          this.view() === 'team'
            ? state.value.ratee.displayName
            : `${MY_REPORTS}: ${state.value.cycle.name}`,
        );
      }
    });
  }

  protected load(): void {
    this.store.load(this.cycleId(), this.rateeId());
  }

  /** Measures what the coach's column would cover of this page, where it stands at the side. */
  protected makeRoom(): void {
    const view = globalThis.window;
    if (!this.coachOpen() || !view?.matchMedia?.(COLUMN.from).matches) {
      this.room.set(0);
      return;
    }
    const { right } = this.host.nativeElement.getBoundingClientRect();
    const covered = right - (view.innerWidth - COLUMN.width - COLUMN.gap);
    this.room.set(Math.max(0, Math.round(covered)));
  }

  /** Opens the coach beside the guide. */
  protected talk(): void {
    this.coachOpened.set(true);
    this.coachOpen.set(true);
  }

  /** From the coach to the guide's own plan. On a phone the sheet is put away, so the plan can be seen. */
  protected toPlan(): void {
    this.guide.set(true);
    if (!globalThis.matchMedia?.(COLUMN.from).matches) {
      this.coachOpen.set(false);
    }
    // The guide may only just have been drawn.
    queueMicrotask(() => this.guideView()?.showPlan());
  }

  /** A switch was turned off in mid conversation: the coach closes to the guide and is offered no more. */
  protected coachGone(): void {
    this.coachOpen.set(false);
    this.coachStatus.set(NO_COACH);
    this.guide.set(true);
  }

  private readonly location = inject(Location);

  /** The way back from the notice: to the page the person came from, with nothing recorded. */
  protected leaveNotice(): void {
    this.location.back();
  }
}
