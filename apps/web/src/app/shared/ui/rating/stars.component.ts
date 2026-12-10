import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { RATING_HOST, RatingInput } from './rating-input';

/**
 * A rating shown as stars: one native radio button for each value of the scale, so the
 * browser supplies the arrow keys, one tab stop for the group and the reported value.
 */
@Component({
  selector: 'app-stars',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: RATING_HOST,
  template: `
    <div
      class="stars"
      role="radiogroup"
      [attr.aria-label]="label()"
      [attr.aria-describedby]="captionId"
      [attr.aria-invalid]="missing() ? 'true' : null"
      [style.--n]="values().length"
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
          <svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-rating" /></svg>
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
export class StarsComponent extends RatingInput {}
