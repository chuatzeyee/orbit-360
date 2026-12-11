import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  viewChild,
} from '@angular/core';
import type { RateeReportDetail } from '@orbit360/contract';
import { IconComponent } from '../../../shared/ui';
import { DesignPrintComponent } from '../design-view/print/design-print.component';
import { NEUE_WORDS } from '../neue-view/neue.words';
import { blockOf } from './layout-find';
import { NeueViewBranchComponent } from './neue-view-branch.component';
import { ReportHeadComponent } from './report-head.component';
import { ReportSummaryComponent } from './summary/report-summary.component';
import { ReportViewChoiceService } from './view-choice/report-view-choice.service';

/**
 * One person's report, drawn from one `RateeReportDetail` and from nothing else. It
 * calls nothing and knows nothing of who reads it, so an administrator, the reviewee
 * and the reviewee's manager cannot be shown different reports. It hides
 * nothing, because it is sent nothing to hide.
 *
 * The page is a summary: the head, the overall figure, a figure a section, who
 * responded and the strengths and areas to grow, every one the text the server sends.
 * Its one action, View Report, opens the whole report as a full-screen reel over the
 * page, from its own deferred chunks (`NeueViewBranchComponent`); `?view=report` in
 * the address opens it too. On paper the report is a sheet a page, whether or not the
 * reel is open. A page projects what stands at the head's right, marked
 * `appReportBeside`. Every page that draws a report draws it through this component.
 */
@Component({
  selector: 'app-report-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DesignPrintComponent,
    IconComponent,
    NeueViewBranchComponent,
    ReportHeadComponent,
    ReportSummaryComponent,
  ],
  templateUrl: './report-view.component.html',
  styleUrl: './report-view.component.scss',
})
export class ReportViewComponent {
  readonly report = input.required<RateeReportDetail>();

  private readonly choice = inject(ReportViewChoiceService);
  private readonly document = inject(DOCUMENT);
  private readonly button =
    viewChild.required<ElementRef<HTMLButtonElement>>('openButton');

  protected readonly words = NEUE_WORDS;

  /** Whether the reel is open: under `?view=report`, or after a press on View Report. */
  protected readonly reelOpen = computed(() => this.choice.view() === 'neue');

  /** The page of the report the address names; `null` opens the first. */
  protected readonly page = this.choice.page;

  protected readonly head = computed(
    () => blockOf(this.report().layout, 'HEAD') ?? null,
  );

  constructor() {
    // The button is what the reel opens out of and folds back into.
    effect(() => this.choice.anchor.set(this.button().nativeElement));
    inject(DestroyRef).onDestroy(() => this.choice.anchor.set(null));

    // When the reel closes, the focus goes back to the button: always where the reel
    // left it nowhere (one an address opened had no button to return to).
    let was = this.choice.view();
    effect(() => {
      const view = this.choice.view();
      const from = was;
      was = view;
      if (view !== 'web' || from !== 'neue') return;
      const held = this.document.activeElement;
      if (held === null || held === this.document.body) {
        this.button().nativeElement.focus();
      }
    });
  }

  /** Opens the whole report, by hand: the reel grows out of the button. */
  protected viewReport(): void {
    this.choice.choose('neue', true);
  }

  /** The browser's own print, which draws a sheet a page and saves as PDF. */
  protected print(): void {
    this.document.defaultView?.print();
  }
}
