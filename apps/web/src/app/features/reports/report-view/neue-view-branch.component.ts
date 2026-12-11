import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import type { RateeReportDetail } from '@orbit360/contract';
import { NeueViewComponent } from '../neue-view';
import { NEUE_SCENES } from '../neue-view/deck/neue-scenes';
import { NEUE_WORDS } from '../neue-view/neue.words';
import { NEUE_SCENE_LOADERS } from '../neue-view/scene/scene.contract';
import { ReportViewChoiceService } from './view-choice/report-view-choice.service';

/**
 * The reel's branch of the report page: the one `@defer` that keeps the stage, its
 * styles and every scene out of the report's own chunk. It is always there beside the
 * summary and is told when to open, so the stage opens over the page as it is drawn and
 * folds back onto it. The chunk is fetched while the page is idle, so a press on View
 * Report starts the takeover at once; nothing of the reel takes space in the page before
 * that. Where the chunk is still on its way, one line out of sight says that the report
 * is opening: in the placeholder when the button was pressed, and while loading when an
 * address opened the reel (a block whose condition holds from the start draws no
 * placeholder). It provides the registry of scenes to the stage, hands it the button to
 * open out of, and writes what the stage says to the address through the choice
 * service: a page in place of the one there, so the browser's Back leaves the report,
 * and the summary when the stage has closed.
 */
@Component({
  selector: 'app-neue-view-branch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NeueViewComponent],
  providers: [{ provide: NEUE_SCENE_LOADERS, useValue: NEUE_SCENES }],
  template: `
    @defer (when open(); prefetch on idle) {
      @if (open()) {
        <app-neue-view
          [report]="report()"
          [page]="page()"
          [anchor]="choice.anchor()"
          [byHand]="takeHand"
          (pageChange)="choice.goTo($event, true)"
          (closed)="choice.choose('web')"
        />
      }
    } @placeholder {
      @if (open()) {
        <p class="vh" role="status">{{ words.loading }}</p>
      }
    } @loading {
      @if (open()) {
        <p class="vh" role="status">{{ words.loading }}</p>
      }
    }
  `,
})
export class NeueViewBranchComponent {
  readonly report = input.required<RateeReportDetail>();
  /** The page of the deck the address names; `null` opens the cover. */
  readonly page = input<string | null>(null);
  /** Whether the address asks for the reel. */
  readonly open = input(false);

  protected readonly words = NEUE_WORDS;
  protected readonly choice = inject(ReportViewChoiceService);
  /** Whether the button was pressed to open the reel: asked once, by the stage, as it opens. */
  protected readonly takeHand = (): boolean => this.choice.takeByHand();
}
