import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { GAP_FLAG } from './dot-plot.component';

/** Self minus others for one category. */
export interface GapRow {
  readonly label: string;
  readonly gap: number;
}

const MINUS = '−';

/**
 * Self against others: for each category
 * a bar from a zero line, coral to the right where self rates higher, royal to the left
 * where others rate higher; a gap of a point or more at full strength and bold, the rest
 * at half. Signed values with a real minus sign. Each row says its value in text, so
 * the list is its own equivalent.
 */
@Component({
  selector: 'app-diverging',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    <ul class="rows" [attr.aria-label]="label() || null">
      @for (row of rows(); track row.label) {
        <li [class.flag]="flagged(row)">
          <span class="lab">{{ row.label }}</span>
          <span class="field" aria-hidden="true">
            <i class="zero"></i>
            <i
              class="bar"
              [class.up]="row.gap > 0"
              [style.left.%]="row.gap < 0 ? 50 - share(row.gap) : 50"
              [style.width.%]="share(row.gap)"
            ></i>
          </span>
          <b class="fig">{{ signed(row.gap) }}</b>
        </li>
      }
    </ul>
    <p class="ends" aria-hidden="true">
      <span><app-icon name="back" [size]="14" />Others rate higher</span>
      <span>Self rates higher<app-icon name="next" [size]="14" /></span>
    </p>
  `,
  styles: `
    :host {
      display: block;
    }

    .rows {
      display: grid;
      gap: 6px;
    }

    li,
    .ends {
      display: grid;
      grid-template-columns: clamp(110px, 30%, 200px) minmax(0, 1fr) 48px;
      gap: var(--space-3);
      align-items: center;
    }

    .lab {
      font: var(--type-small);
      color: var(--ink-2);
    }

    .flag .lab {
      font-weight: 650;
      color: var(--ink);
    }

    .field {
      position: relative;
      height: 12px;
      border-radius: var(--radius-round);
      background: var(--paper-sunk);
    }

    .zero {
      position: absolute;
      left: 50%;
      top: -5px;
      bottom: -5px;
      width: 2px;
      margin-left: -1px;
      background: var(--ink-3);
    }

    .bar {
      position: absolute;
      top: 0;
      bottom: 0;
      border-radius: var(--radius-round);
      background: var(--royal);
      opacity: 0.5;
      animation: grow var(--motion-enter) var(--ease) both;
      transform-origin: right;
    }

    .bar.up {
      background: var(--coral);
      transform-origin: left;
    }

    .flag .bar {
      opacity: 1;
    }

    @keyframes grow {
      from {
        transform: scaleX(0);
      }
    }

    .fig {
      text-align: right;
      font: 650 0.875rem/1 var(--font-body);
      font-variant-numeric: var(--numerals);
      color: var(--ink-2);
    }

    .flag .fig {
      color: var(--ink);
      font-weight: 760;
    }

    .ends {
      margin-top: var(--space-3);
      font: var(--type-xs);
      color: var(--ink-3);
    }

    .ends span {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .ends span:first-child {
      grid-column: 2;
      grid-row: 1;
      justify-self: start;
    }

    .ends span:last-child {
      grid-column: 2;
      grid-row: 1;
      justify-self: end;
    }
  `,
})
export class DivergingComponent {
  readonly rows = input.required<readonly GapRow[]>();
  /** The largest gap either way the scale shows. */
  readonly range = input(2);
  readonly label = input('');

  private readonly reach = computed(() =>
    Math.max(this.range(), ...this.rows().map((row) => Math.abs(row.gap))),
  );

  protected share(gap: number): number {
    return (Math.abs(gap) / this.reach()) * 50;
  }

  protected flagged(row: GapRow): boolean {
    return Math.abs(row.gap) >= GAP_FLAG;
  }

  protected signed(gap: number): string {
    const text = Math.abs(gap).toFixed(1);
    if (gap > 0) return `+${text}`;
    return gap < 0 ? `${MINUS}${text}` : text;
  }
}
