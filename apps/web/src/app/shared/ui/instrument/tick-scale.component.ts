import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { RATING_HOST, RatingInput } from '../rating/rating-input';

/**
 * A rating drawn as a tick scale: a
 * mark on a ruler for each value from the lowest to the highest of the question's own
 * scale, the number beneath, the chosen one lengthened and coloured in the accent or
 * the reviewee's colour. The marks are native radio buttons: one tab stop, the arrow
 * keys move the choice, the checked state is the one chosen. The caption beneath says
 * the value in words. The contract is the one every rating input shares (RatingInput).
 */
@Component({
  selector: 'app-tick-scale',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: RATING_HOST,
  template: `
    <div
      class="scale"
      role="radiogroup"
      [attr.aria-label]="label()"
      [attr.aria-describedby]="captionId"
      [attr.aria-invalid]="missing() ? 'true' : null"
      [attr.data-n]="values().length"
      [style.--n]="values().length"
    >
      @for (n of values(); track n) {
        <label [class.on]="n === value()">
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
          <i aria-hidden="true"></i>
          <b>{{ n }}</b>
        </label>
      }
    </div>
    <p
      class="cap"
      [class.empty]="value() === null && !missing()"
      [id]="captionId"
    >
      @if (missing()) {
        <app-icon name="warning" [size]="16" />
      }
      {{ caption() }}
    </p>
  `,
  styles: `
    // The shared .scale rules (styles/_rating.scss) draw Luminous targets; every rule
    // here is written from the host so that it outweighs them.
    :host .scale {
      display: grid;
      grid-template-columns: repeat(var(--n, 5), minmax(40px, 72px));
      gap: 0;
      max-width: none;
      padding: 0;
    }

    :host .scale label,
    :host(:not(.readonly)) .scale label:hover,
    :host .scale label:has(input:checked),
    :host(.readonly) .scale label:not(:has(input:checked)) {
      position: relative;
      display: grid;
      justify-items: center;
      align-content: end;
      gap: var(--space-1);
      min-height: var(--control-h);
      padding: 0;
      border: 0;
      border-radius: var(--radius-control);
      background: none;
      color: var(--ink-2);
      transform: none;
      cursor: pointer;
    }

    :host(.readonly) .scale label {
      cursor: default;
    }

    :host .scale label > i {
      display: block;
      width: 2px;
      height: 22px;
      border-radius: 1px;
      background: var(--rule-3);
      transform: scaleY(0.45);
      transform-origin: bottom;
      transition:
        transform var(--motion-press) var(--ease),
        background-color var(--motion-press) var(--ease);
    }

    :host .scale label > b {
      font: 400 0.875rem/1 var(--font-body);
      font-variant-numeric: var(--numerals);
      color: inherit;
    }

    :host(:not(.readonly)) .scale label:hover > i {
      transform: scaleY(0.72);
      background: var(--ink-2);
    }

    :host .scale label.on,
    :host .scale label:has(input:checked) {
      color: var(--ink);
    }

    :host .scale label:has(input:checked) > b {
      font-weight: 600;
      color: var(--ink);
    }

    :host .scale label:has(input:checked) > i {
      width: 3px;
      background: var(--rc);
      transform: scaleY(1);
    }

    :host(.missing) .scale label > i {
      background: var(--rose-deep);
    }

    @media (forced-colors: active) {
      :host .scale label:has(input:checked) > i {
        background: Highlight;
      }
    }
  `,
})
export class TickScaleComponent extends RatingInput {}
