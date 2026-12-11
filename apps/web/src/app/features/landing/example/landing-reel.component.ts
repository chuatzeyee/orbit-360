import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
  signal,
} from '@angular/core';
import { NeueViewComponent } from '../../reports/neue-view';
import { NEUE_SCENES } from '../../reports/neue-view/deck/neue-scenes';
import { NEUE_SCENE_LOADERS } from '../../reports/neue-view/scene/scene.contract';
import { exampleReelReport } from './example-reel';

/**
 * The example report on the real stage: the stage a reader of a report is
 * given, playing the Reel design on the report engine's example. Nobody in
 * the example has a name, and it is the same every time. It opens out of the
 * button that asked for it and folds back into it. This is the one part of
 * the front door that holds the stage, its scenes and the report engine, and
 * it is fetched apart from the page.
 */
@Component({
  selector: 'app-lp-reel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NeueViewComponent],
  providers: [{ provide: NEUE_SCENE_LOADERS, useValue: NEUE_SCENES }],
  template: `
    <app-neue-view
      [report]="report"
      [page]="page()"
      [anchor]="anchor()"
      [byHand]="byHand"
      (pageChange)="page.set($event)"
      (closed)="closed.emit()"
    />
  `,
})
export class LandingReelComponent {
  /** The button pressed. */
  readonly anchor = input.required<HTMLElement>();
  readonly closed = output<void>();

  protected readonly report = exampleReelReport();
  protected readonly page = signal<string | null>(null);
  /** It is always opened by a press, so the takeover always plays. */
  protected readonly byHand = (): boolean => true;
}
