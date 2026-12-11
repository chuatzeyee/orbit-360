import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  type TemplateRef,
  ViewEncapsulation,
  input,
  output,
} from '@angular/core';
import { NeueWordsComponent } from '../../reports/design-view/kit/neue-words.component';
import { LANDING_WORDS } from '../landing.words';
import { LandingRingComponent } from '../ring/landing-ring.component';

/**
 * The close: the ticks of the strip come back down into the ring, and the
 * ways in are offered once more, with the example report. Orbit's two
 * documents are in the footer that follows.
 */
@Component({
  selector: 'app-lp-closing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [
    NgTemplateOutlet,
    NeueWordsComponent,
    LandingRingComponent,
  ],
  host: {
    class: 'lp-s lp-closing',
    role: 'region',
    'aria-labelledby': 'lp-closing-title',
    'data-field': 'royal',
    'data-under': 'white',
    'data-turn': 'split',
  },
  template: `
    <div class="lp-field"><i></i></div>
    <div class="lp-wrap">
      <app-lp-ring class="lp-closing__ring" enter="ring">
        <button
          #button
          type="button"
          class="lp-hero__play"
          data-act="play-example"
          data-in="fade"
          data-o="16"
          [attr.aria-label]="hero.play"
          (click)="asked.emit(button)"
        >
          <i class="lp-play__mark" aria-hidden="true"></i>
        </button>
        <p class="lp-hero__playing" aria-hidden="true" data-in="fade" data-o="18">
          <b>{{ hero.play }}</b>
        </p>
      </app-lp-ring>
      <div class="lp-closing__text">
        <h2 class="lp-title" id="lp-closing-title" data-in="words" data-o="10">
          <app-neue-words [text]="w.title" />
        </h2>
        @if (ways(); as ways) {
          <div class="lp-ways lp-on-field" data-in="rise" data-o="16">
            <ng-container *ngTemplateOutlet="ways" />
          </div>
        }
      </div>
    </div>
  `,
  styleUrl: './closing.section.scss',
})
export class ClosingSection {
  /** The ways in, drawn once more; none where the hero's are a form that is drawn once. */
  readonly ways = input<TemplateRef<unknown> | null>(null);
  readonly asked = output<HTMLElement>();

  protected readonly w = LANDING_WORDS.closing;
  protected readonly hero = LANDING_WORDS.hero;
}
