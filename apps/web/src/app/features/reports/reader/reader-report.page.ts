import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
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

  private readonly location = inject(Location);

  /** The way back from the notice: to the page the person came from, with nothing recorded. */
  protected leaveNotice(): void {
    this.location.back();
  }
}
