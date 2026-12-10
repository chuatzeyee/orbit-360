import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  model,
  signal,
} from '@angular/core';
import type { RateeReportDetail } from '@orbit360/contract';
import { NeueViewComponent } from '../../../../reports/neue-view';
import { NEUE_SCENES } from '../../../../reports/neue-view/deck/neue-scenes';
import { NEUE_SCENE_LOADERS } from '../../../../reports/neue-view/scene/scene.contract';
import { BuilderStore } from '../builder.store';

/**
 * The preview: the design as it stands, played on the real stage with the
 * results in hand. It is the stage a reader is given, so what plays here is
 * what a reader would see. Closing it returns to the builder.
 */
@Component({
  selector: 'app-neue-preview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NeueViewComponent],
  providers: [{ provide: NEUE_SCENE_LOADERS, useValue: NEUE_SCENES }],
  template: `
    @if (open()) {
      @if (report(); as shown) {
        <app-neue-view
          [report]="shown"
          [page]="page()"
          [byHand]="byHand"
          (pageChange)="page.set($event)"
          (closed)="close()"
        />
      }
    }
  `,
})
export class NeuePreviewComponent {
  readonly open = model(false);

  private readonly store = inject(BuilderStore);
  protected readonly page = signal<string | null>(null);
  protected readonly byHand = (): boolean => true;

  /** The report in hand with this design, drawn from it by the engine, in place of the one it came with. */
  protected readonly report = computed<RateeReportDetail | null>(() => {
    const data = this.store.data.state();
    const design = this.store.resolved();
    return data.kind === 'READY' && design
      ? { ...data.report, design }
      : null;
  });

  protected close(): void {
    this.page.set(null);
    this.open.set(false);
  }
}
