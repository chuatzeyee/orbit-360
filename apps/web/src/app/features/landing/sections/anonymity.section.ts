import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
} from '@angular/core';
import { NeueWordsComponent } from '../../reports/design-view/kit/neue-words.component';
import { LANDING_WORDS } from '../landing.words';
import { EXAMPLE_GROUPS, EXAMPLE_MINIMUM } from './anonymity.data';

const upTo = (n: number): readonly number[] =>
  Array.from({ length: n }, (_, at) => at);

/**
 * Anonymity: the rule in one sentence and the example's two groups drawn
 * against its minimum. The figure is read as a list: each group, how many
 * answered and whether it is shown.
 */
@Component({
  selector: 'app-lp-anonymity',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NeueWordsComponent],
  host: {
    class: 'lp-s lp-anon',
    role: 'region',
    'aria-labelledby': 'lp-anon-title',
    'data-field': 'lavender',
    'data-under': 'paper',
    'data-turn': 'wipe',
  },
  template: `
    <div class="lp-field"><i></i></div>
    <div class="lp-wrap">
      <div class="lp-anon__text">
        <h2 class="lp-title" id="lp-anon-title" data-in="words" data-o="0">
          <app-neue-words [text]="w.title" />
        </h2>
        <p class="lp-lede" data-in="rise" data-o="5">{{ w.lede }}</p>
      </div>
      <figure class="lp-anon__fig" [style.--lp-min]="minimum" data-in="rise" data-o="5">
        <figcaption class="lp-label" data-in="fade" data-o="6">
          {{ w.example }}
        </figcaption>
        <div class="lp-anon__rows">
          <p class="lp-anon__min" data-in="fade" data-o="7">
            {{ w.minimum(minimum) }}
          </p>
          <i class="lp-anon__line" aria-hidden="true" data-in="fade" data-o="7"></i>
          <ul>
            @for (row of rows; track row.name; let at = $index) {
              <li [class.lp-anon__row--held]="!row.shown">
                <p class="lp-anon__name" data-in="rise" [attr.data-o]="8 + at * 8">
                  <b>{{ row.name }}</b>
                  <span>{{ w.answered(row.answered) }}</span>
                </p>
                <span class="lp-anon__track">
                  <span
                    class="lp-anon__ticks"
                    aria-hidden="true"
                    data-in="ticks"
                    [attr.data-o]="10 + at * 8"
                  >
                    @for (n of row.present; track n) {
                      <i></i>
                    }
                  </span>
                  @for (n of row.missing; track n) {
                    <i
                      class="lp-anon__gap"
                      aria-hidden="true"
                      data-in="fade"
                      [attr.data-o]="13 + at * 8"
                    ></i>
                  }
                </span>
                <b class="lp-anon__out" data-in="fade" [attr.data-o]="14 + at * 8">{{
                  row.shown ? w.shown : w.notShown
                }}</b>
              </li>
            }
          </ul>
        </div>
      </figure>
    </div>
  `,
  styleUrl: './anonymity.section.scss',
})
export class AnonymitySection {
  protected readonly w = LANDING_WORDS.anonymity;
  protected readonly minimum = EXAMPLE_MINIMUM;
  protected readonly rows = EXAMPLE_GROUPS.map(({ name, answered }) => ({
    name,
    answered,
    shown: answered >= EXAMPLE_MINIMUM,
    present: upTo(answered),
    missing: upTo(Math.max(0, EXAMPLE_MINIMUM - answered)),
  }));
}
