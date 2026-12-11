import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  inject,
} from '@angular/core';
import { ServiceLimitsComponent } from '../../../core/site/service-limits.component';
import { ServiceStatusStore } from '../../../core/site/service-status.store';
import { NeueWordsComponent } from '../../reports/design-view/kit/neue-words.component';
import { LANDING_WORDS } from '../landing.words';

/**
 * Why Orbit: four reasons, each a fact of the product, and under them, for
 * whoever opens it, the ceilings of the free service as the service itself
 * states them. The table is the one every page of the product shows; where
 * the service gave no answer it is not drawn, and no figure is written in
 * its place.
 */
@Component({
  selector: 'app-lp-why',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NeueWordsComponent, ServiceLimitsComponent],
  host: {
    class: 'lp-s lp-why',
    role: 'region',
    'aria-labelledby': 'lp-why-title',
    'data-field': 'white',
    'data-under': 'paper',
    'data-turn': 'wipe',
  },
  template: `
    <div class="lp-field"><i></i></div>
    <div class="lp-wrap">
      <div class="lp-why__text">
        <h2 class="lp-title" id="lp-why-title" data-in="words" data-o="0">
          <app-neue-words [text]="w.title" />
        </h2>
      </div>
      <div class="lp-why__side">
        <ul class="lp-why__reasons">
          @for (reason of w.reasons; track reason; let at = $index) {
            <li data-in="rise" [attr.data-o]="5 + at * 2">{{ reason }}</li>
          }
        </ul>
        @if (status.limits(); as limits) {
          <details class="lp-why__limits" data-in="fade" data-o="14">
            <summary>{{ w.limits }}</summary>
            <app-service-limits [limits]="limits" />
          </details>
        }
      </div>
    </div>
  `,
  styleUrl: './why.section.scss',
})
export class WhySection {
  protected readonly w = LANDING_WORDS.why;
  protected readonly status = inject(ServiceStatusStore);

  constructor() {
    this.status.ask();
  }
}
