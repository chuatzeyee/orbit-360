import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  output,
  viewChild,
} from '@angular/core';
import { NeueWordsComponent } from '../../reports/design-view/kit/neue-words.component';
import { LandingMiniComponent } from '../example/landing-mini.component';
import { LANDING_WORDS } from '../landing.words';

/**
 * The report: what a reader is given, said in one sentence and shown by the
 * thing itself. Under the words a few pages of the example report turn by
 * themselves, in miniature, and the button plays the whole of it on the
 * real stage.
 */
@Component({
  selector: 'app-lp-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NeueWordsComponent, LandingMiniComponent],
  host: {
    class: 'lp-s lp-report',
    role: 'region',
    'aria-labelledby': 'lp-report-title',
    'data-field': 'ink',
    'data-under': 'lavender',
    'data-turn': 'split',
  },
  template: `
    <div class="lp-field"><i></i></div>
    <div class="lp-wrap">
      <div class="lp-report__text">
        <h2 class="lp-title" id="lp-report-title" data-in="words" data-o="0">
          <app-neue-words [text]="w.title" />
        </h2>
      </div>
      <p class="lp-report__act" data-in="rise" data-o="7">
        <button
          #button
          type="button"
          class="lp-play lp-play--solid"
          data-act="play-example"
          (click)="asked.emit(button)"
        >
          <i class="lp-play__mark" aria-hidden="true"></i>{{ hero.play }}
        </button>
      </p>
      <figure class="lp-report__fig" data-in="fade" data-o="5">
        <app-lp-mini />
        <figcaption class="lp-small">{{ w.caption }}</figcaption>
      </figure>
    </div>
  `,
  styleUrl: './report.section.scss',
})
export class ReportSection {
  readonly asked = output<HTMLElement>();
  /** The miniature, which the page holds still while the example is on the real stage. */
  readonly mini = viewChild.required(LandingMiniComponent);

  protected readonly w = LANDING_WORDS.report;
  protected readonly hero = LANDING_WORDS.hero;
}
