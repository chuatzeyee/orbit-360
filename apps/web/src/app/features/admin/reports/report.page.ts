import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { CycleId, ExportFormat, UserId } from '@orbit360/contract';
import {
  BreadcrumbsComponent,
  type Crumb,
  IconComponent,
  PAGE_HEADER,
} from '../../../shared/ui';
import { RecordTitle } from '../../reports/data/page-title';
import { ReportViewComponent } from '../../reports/report-view/report-view.component';
import { ExportControlComponent } from '../exports';
import { refusalWords } from '../../reports/report-view/stand-ins/refusal-words';
import { ReportStore } from './report.store';

/**
 * A report as an administrator reaches it: `/admin/reports/:cycleId/:rateeId`. The page
 * shows exactly one of loading, the report and a failure worded by its code. The report itself is drawn by the report view, which is the
 * same for every reader; what this page adds is the way back to the list and the place
 * for the export, on the report's cover.
 */
@Component({
  selector: 'app-report-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    PAGE_HEADER,
    BreadcrumbsComponent,
    IconComponent,
    ReportViewComponent,
    ExportControlComponent,
  ],
  providers: [ReportStore],
  template: `
    @let state = store.report();
    <p class="vh" role="status">{{ said() }}</p>
    @switch (state.kind) {
      @case ('CONTENT') {
        <app-breadcrumbs class="crumbs" [crumbs]="crumbs()" />
        @if (store.computingAgain()) {
          <div class="callout warning again" role="status">
            <app-icon name="saving" class="spin" />
            <p>
              Computing the results again. This report shows the earlier
              results.
            </p>
          </div>
        }
        <app-report-view [report]="state.value">
          @if (store.exportOffered()) {
            <!-- the export control, for this reviewee's report: a CSV file. The report itself prints through the browser. -->
            <app-export-control
              appReportBeside
              class="export-place"
              [primary]="true"
              [cycle]="state.value.cycle"
              [ratee]="state.value.ratee"
              [formats]="offered"
            />
          }
        </app-report-view>
      }
      @case ('FAILED') {
        <app-page-header
          [heading]="words().title"
          [lede]="words().next"
          icon="report-file"
          tone="rose"
        >
          <app-breadcrumbs appPageLocator [crumbs]="crumbs()" />
          @if (words().tryAgain) {
            <p class="ways">
              <button type="button" class="btn primary" (click)="load()">
                Try again
              </button>
            </p>
          }
          @if (words().toCycleReports) {
            <p class="ways">
              <a class="link" [routerLink]="['/admin/reports', cycleId()]"
                >Go to the cycle's reports</a
              >
            </p>
          }
        </app-page-header>
      }
      @default {
        <app-breadcrumbs class="crumbs" [crumbs]="crumbs()" />
        <div class="loading" aria-busy="true">
          <div class="card cover-skel">
            <span class="skel av"></span>
            <app-page-header
              [loading]="true"
              loadingLabel="Loading the report"
            />
          </div>
          <div class="kpi-skel">
            @for (n of skeletonTiles; track n) {
              <span class="card skel-card"><span class="skel"></span></span>
            }
          </div>
        </div>
      }
    }
  `,
  styleUrl: './report.page.scss',
})
export class ReportPage {
  /** The cycle and the reviewee, from the address. */
  readonly cycleId = input.required<CycleId>();
  readonly rateeId = input.required<UserId>();

  protected readonly store = inject(ReportStore);
  protected readonly skeletonTiles = [1, 2, 3, 4];
  /** One reviewee's report is exported as a CSV file; it prints through the browser. */
  protected readonly offered: readonly ExportFormat[] = ['CSV'];
  private readonly title = inject(RecordTitle);

  /** Reports, then the cycle's reports, then the reviewee once the report is in. */
  protected readonly crumbs = computed((): readonly Crumb[] => {
    const state = this.store.report();
    const reports: Crumb = {
      label: 'Reports',
      link: '/admin/reports',
      icon: 'report',
    };
    if (state.kind !== 'CONTENT') {
      return [reports, { label: 'Report' }];
    }
    const { cycle, ratee } = state.value;
    return [
      reports,
      { label: cycle.name, link: ['/admin/reports', cycle.id], icon: 'cycle' },
      { label: ratee.displayName },
    ];
  });

  /** What a failure says, chosen by its code. */
  protected readonly words = computed(() => {
    const state = this.store.report();
    return refusalWords(
      state.kind === 'FAILED'
        ? state
        : { code: null, details: undefined, requestId: null },
      'report',
    );
  });

  /** How the load ended, said politely without moving focus. */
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
        this.title.set(state.value.ratee.displayName);
      }
    });
  }

  protected load(): void {
    this.store.load(this.cycleId(), this.rateeId());
  }
}
