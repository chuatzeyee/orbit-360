import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { GroupChipComponent } from '../chip/group-chip.component';
import { Group } from '../illustration/arcs';
import { Tone } from '../status/status.component';

/** One bar: a label (or a rater group), a value on the chart's scale, and its n. */
export interface BarRow {
  readonly label: string;
  /** Null where there is no figure: the row then says why (`note`, default "No answers"). */
  readonly value: number | null;
  /** Draws the label as a group chip in that group's hue. */
  readonly group?: Group;
  /** The bar's hue where there is no group. */
  readonly tone?: Tone;
  /** How many answers the figure stands on. */
  readonly n?: number;
  /** The figure as shown, where it differs from the value: "82%". */
  readonly display?: string;
  /** Why there is no figure: "Withheld, 2 of 3 needed". */
  readonly note?: string;
  /** Kept private: the rose hatch and a lock in place of the bar. */
  readonly withheld?: boolean;
}

const GROUP_BAR: Record<Group, string> = {
  self: 'var(--group-self)',
  manager: 'var(--group-manager)',
  peer: 'var(--group-peer)',
  report: 'var(--group-report)',
};

/**
 * Horizontal bars: one row a label or a group
 * chip, a bar from `min` to `max` that grows in once, the figure and its n. Each row is
 * a list item that says its figure in words, so the chart is its own text equivalent.
 */
@Component({
  selector: 'app-bar-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GroupChipComponent],
  template: `
    <ul class="bars" [attr.aria-label]="label() || null">
      @for (row of rows(); track row.label) {
        <li [class.held]="row.withheld">
          <span class="lab">
            @if (row.group) {
              <app-group-chip
                [group]="row.group"
                [withheld]="!!row.withheld"
                [text]="row.label"
              />
            } @else {
              {{ row.label }}
            }
          </span>
          @if (row.value !== null && !row.withheld) {
            <span class="track" aria-hidden="true">
              <i
                [style.width.%]="share(row.value)"
                [style.background]="fill(row)"
              ></i>
            </span>
            <b class="fig">{{ row.display ?? fixed(row.value) }}</b>
            <span class="n">{{ row.n !== undefined ? 'n=' + row.n : '' }}</span>
          } @else {
            <span class="none">{{
              row.note ?? (row.withheld ? 'Not shown' : 'No answers')
            }}</span>
          }
        </li>
      }
    </ul>
  `,
  styles: `
    .bars {
      display: grid;
      gap: var(--space-3);
    }

    li {
      display: grid;
      grid-template-columns: minmax(96px, var(--lab, 150px)) minmax(
          60px,
          1fr
        ) 3.2ch 3.5em;
      align-items: center;
      gap: var(--space-3);
      font: var(--type-small);
      color: var(--ink-2);
    }

    .lab {
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .track {
      display: block;
      height: 8px;
      border-radius: var(--radius-round);
      background: var(--paper-sunk-2);
      overflow: hidden;
    }

    .track i {
      display: block;
      height: 100%;
      border-radius: var(--radius-round);
      transform-origin: left;
      animation: grow var(--motion-enter) var(--ease) both;
    }

    @keyframes grow {
      from {
        transform: scaleX(0);
      }
    }

    .fig {
      text-align: right;
      font: 680 0.9375rem/1 var(--font-body);
      font-variant-numeric: var(--numerals);
      color: var(--ink);
    }

    .n {
      font: var(--type-xs);
      font-variant-numeric: var(--numerals);
      color: var(--ink-3);
    }

    .none {
      grid-column: 2 / -1;
      font: var(--type-xs);
      color: var(--ink-3);
    }

    .held .none {
      color: var(--rose-deep);
      font-weight: 600;
    }
  `,
})
export class BarChartComponent {
  readonly rows = input.required<readonly BarRow[]>();
  readonly min = input(0);
  readonly max = input(5);
  /** Decimal places of the figure. */
  readonly digits = input(1);
  /** The name of the list, where a heading does not already name it. */
  readonly label = input('');

  private readonly span = computed(() =>
    Math.max(1e-9, this.max() - this.min()),
  );

  protected share(value: number): number {
    return Math.min(
      100,
      Math.max(2, ((value - this.min()) / this.span()) * 100),
    );
  }

  protected fixed(value: number): string {
    return value.toFixed(this.digits());
  }

  protected fill(row: BarRow): string {
    if (row.group) return GROUP_BAR[row.group];
    return row.tone
      ? `var(--${row.tone})`
      : 'linear-gradient(90deg, var(--royal), var(--iris))';
  }
}
