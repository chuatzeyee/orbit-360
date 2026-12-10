import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { RATING_HOST, RatingInput } from './rating-input';

/**
 * A rating shown as numbered targets from the lowest to the highest value of its scale: native radio buttons drawn as square targets with the
 * numeral and, where the question has them, the step's words beneath. The chosen one
 * takes the wash of the reviewee colour, a 2-pixel border in its deep, a heavier numeral
 * and a check badge. `round` draws 48-pixel round targets for the matrix of a review
 * session, where the words stand once in a header row instead. The keys sit in one row
 * wherever each can be 44 pixels wide, and otherwise in rows.
 */
@Component({
  selector: 'app-scale',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { ...RATING_HOST, '[class.round]': 'round()' },
  template: `
    <div
      class="scale"
      role="radiogroup"
      [attr.aria-label]="label()"
      [attr.aria-describedby]="captionId"
      [attr.aria-invalid]="missing() ? 'true' : null"
      [attr.data-n]="values().length"
    >
      @for (n of values(); track n) {
        <label>
          <input
            type="radio"
            [attr.id]="n === entry() ? fieldId() : null"
            [name]="name"
            [value]="n"
            [checked]="n === value()"
            [disabled]="readonly()"
            [attr.aria-label]="optionLabel(n)"
            (change)="value.set(n)"
          />
          <b>{{ n }}</b>
          @if (!round() && valueWords(); as words) {
            <span class="w" aria-hidden="true">{{ words(n) }}</span>
          }
          <span class="tick" aria-hidden="true"><app-icon name="check" [size]="14" /></span>
        </label>
      }
    </div>
    <p class="cap" [class.empty]="value() === null && !missing()" [id]="captionId">
      @if (missing()) {
        <app-icon name="warning" [size]="16" />
      }
      {{ caption() }}
    </p>
  `,
})
export class ScaleComponent extends RatingInput {
  /** Round 48-pixel targets without words, for a row of the review-session matrix. */
  readonly round = input(false);
}
