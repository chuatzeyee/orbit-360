import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';
import type { RateeReportDetail } from '@orbit360/contract';
import { DesignDocumentComponent } from '../design-view/document/design-document.component';
import { DesignPrintComponent } from '../design-view/print/design-print.component';
import { blockOf } from './layout-find';
import { NeueViewBranchComponent } from './neue-view-branch.component';
import { ReportHeadComponent } from './report-head.component';
import { ReportViewChoiceComponent } from './view-choice/report-view-choice.component';
import { ReportViewChoiceService } from './view-choice/report-view-choice.service';

/**
 * One person's report, drawn from one `RateeReportDetail` and from nothing else. It
 * calls nothing and knows nothing of who reads it, so an administrator, the reviewee
 * and the reviewee's manager cannot be shown different reports. It hides
 * nothing, because it is sent nothing to hide.
 *
 * It draws the report's resolved design: the head, a chip a chapter, then every page of
 * the design in order as a document, by the same blocks the stage of Neue plays. Every
 * figure and sentence is the text the server sends in the design's blocks; nothing here
 * rounds, compares or leaves a block out. A page projects what stands at the head's
 * right, marked `appReportBeside`.
 *
 * A view control stands above the document. Under `?view=neue` the document stays
 * drawn and Neue opens over it, full screen, from its own deferred chunks
 * (`NeueViewBranchComponent`). On paper either view is a sheet a page. Every page that
 * draws a report draws it through this component, so whoever may read a report may read
 * it in Neue.
 */
@Component({
  selector: 'app-report-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DesignDocumentComponent,
    DesignPrintComponent,
    NeueViewBranchComponent,
    ReportHeadComponent,
    ReportViewChoiceComponent,
  ],
  templateUrl: './report-view.component.html',
  styleUrl: './report-view.component.scss',
})
export class ReportViewComponent {
  readonly report = input.required<RateeReportDetail>();

  private readonly choice = inject(ReportViewChoiceService);
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly pages = viewChild.required<DesignDocumentComponent>('pages');

  /** The view the address names: Neue under `?view=neue`, the document otherwise. */
  protected readonly view = this.choice.view;

  /** The page of the design the address names; `null` opens the first. */
  protected readonly page = this.choice.page;

  protected readonly head = computed(
    () => blockOf(this.report().layout, 'HEAD') ?? null,
  );

  /** A chip a chapter that has a name, leading to its first page. */
  protected readonly chips = computed(() => {
    const { chapters, pages } = this.report().design;
    return chapters.flatMap(({ name, start }) => {
      const first = pages[start];
      return name && first ? [{ label: name, key: first.key }] : [];
    });
  });

  /** The browser's own print, which draws a sheet a page and saves as PDF. */
  protected print(): void {
    this.window?.print();
  }

  /** Moves to a page without touching the address, and takes focus to its title. */
  protected jump(event: Event, key: string): void {
    event.preventDefault();
    this.pages().open(key);
  }
}
