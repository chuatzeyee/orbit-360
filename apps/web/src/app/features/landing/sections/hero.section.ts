import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  type TemplateRef,
  ViewEncapsulation,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NeueWordsComponent } from '../../reports/design-view/kit/neue-words.component';
import { LandingMiniComponent } from '../example/landing-mini.component';
import { LANDING_WORDS } from '../landing.words';
import { LandingRingComponent } from '../ring/landing-ring.component';

/**
 * The first screen: what Orbit is in one title and one sentence, the ways in,
 * and the ring of the example report. In the ring a few pages of that report
 * turn by themselves, the ticks of the chapter shown are lit, and the button
 * under them plays the whole report. The title is the page's one first-level
 * heading.
 */
@Component({
  selector: 'app-lp-hero',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [
    NgTemplateOutlet,
    NeueWordsComponent,
    LandingRingComponent,
    LandingMiniComponent,
  ],
  host: {
    class: 'lp-s lp-hero',
    role: 'region',
    'aria-labelledby': 'lp-hero-title',
    'data-field': 'ink',
  },
  template: `
    <div class="lp-field"><i></i></div>
    <div class="lp-wrap">
      <div class="lp-hero__text">
        <p class="lp-label" data-in="fade" data-o="0">{{ w.label }}</p>
        <h1
          class="lp-title lp-hero__title"
          id="lp-hero-title"
          tabindex="-1"
          data-in="words"
          data-o="1"
        >
          <app-neue-words [text]="w.title" />
        </h1>
        <p class="lp-lede" data-in="rise" data-o="6">{{ w.lede }}</p>
        @if (ways(); as ways) {
          <div
            class="lp-ways"
            [class.lp-ways--sheet]="sheet()"
            [class.lp-on-field]="!sheet()"
            data-in="rise"
            data-o="9"
          >
            <ng-container *ngTemplateOutlet="ways" />
          </div>
        }
      </div>
      <div class="lp-hero__stage">
        <app-lp-ring class="lp-hero__ring" [lit]="chapter()">
          <app-lp-mini
            #mini
            [compact]="true"
            data-in="fade"
            data-o="10"
            (chapter)="chapter.set($event)"
          />
          <div class="lp-hero__go" data-in="rise" data-o="12">
            <button
              #button
              type="button"
              class="lp-hero__play"
              data-act="play-example"
              [attr.aria-label]="w.play"
              (click)="asked.emit(button)"
            >
              <i class="lp-play__mark" aria-hidden="true"></i>
            </button>
            <p class="lp-hero__playing">
              <b aria-hidden="true">{{ w.play }}</b>
              <span>{{ w.playNote }}</span>
            </p>
          </div>
        </app-lp-ring>
        @if (mini.live()) {
          <button
            type="button"
            class="lp-hero__pause"
            data-act="pause-preview"
            [attr.aria-label]="mini.paused() ? w.resume : w.pause"
            [attr.aria-pressed]="mini.paused()"
            (click)="mini.toggle()"
          >
            <i [class.is-paused]="mini.paused()" aria-hidden="true"></i>
          </button>
        }
      </div>
    </div>
  `,
  styleUrl: './hero.section.scss',
})
export class HeroSection {
  /** The ways in, drawn under the sentence; none while it is not known how people sign in. */
  readonly ways = input<TemplateRef<unknown> | null>(null);
  /** The ways in are a long form: set on a sheet of their own. */
  readonly sheet = input(false);
  /** The button that asked for the example report. */
  readonly asked = output<HTMLElement>();

  /** The miniature, which the page holds still while the example is on the real stage. */
  readonly mini = viewChild.required(LandingMiniComponent);

  protected readonly w = LANDING_WORDS.hero;
  /** The chapter of the example report the miniature shows now: its ticks on the ring are lit. */
  protected readonly chapter = signal<number | null>(null);
}
