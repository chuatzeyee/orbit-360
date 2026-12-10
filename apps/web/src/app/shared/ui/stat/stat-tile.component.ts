import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { IconName } from '../icon/icon-name';
import { IconComponent } from '../icon/icon.component';
import { Tone } from '../status/status.component';

/**
 * A KPI tile: an overline and a small tone tile, the
 * figure in Google Sans tabular numerals with its unit ("4.1 of 5"), and a foot line (project
 * it: an icon and a sentence, or a delta). An optional sparkline draws `trend` (at least
 * two values) as an image with `trendLabel` for its summary. With no value it says "No
 * answers yet" (or `emptyText`); while loading it shows a still block in the figure's
 * place.
 */
@Component({
  selector: 'app-stat-tile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { class: 'card stat', '[attr.aria-busy]': "loading() ? 'true' : null" },
  template: `
    <div class="top">
      <span class="overline">{{ label() }}</span>
      @if (icon(); as name) {
        <span
          class="tile sm"
          [style.--tw]="'var(--' + tone() + '-wash)'"
          [style.--td]="'var(--' + tone() + '-deep)'"
        >
          <app-icon [name]="name" [size]="16" />
        </span>
      }
    </div>
    @if (loading()) {
      <span class="skel fig-skel"></span>
      <span class="vh">Loading {{ label() }}</span>
    } @else if (value() === null || value() === undefined) {
      <p class="none">{{ emptyText() }}</p>
    } @else {
      <div class="mid">
        <p class="fig">
          {{ value() }}
          @if (unit()) {
            <small>{{ unit() }}</small>
          }
        </p>
        @if (spark(); as line) {
          <svg
            class="spark"
            viewBox="0 0 100 32"
            preserveAspectRatio="none"
            role="img"
            [attr.aria-label]="trendLabel()"
          >
            <path class="area" [attr.d]="line.area" />
            <path class="line" [attr.d]="line.path" />
          </svg>
        }
      </div>
    }
    <div class="st-foot"><ng-content /></div>
  `,
  styles: `
    :host {
      container-type: inline-size;
      display: grid;
      gap: var(--space-3);
      align-content: start;
      padding: var(--space-5);
    }

    .mid {
      min-width: 0;
    }

    // Half a phone's width: a tighter tile, the figure a size down, so that two sit side
    // by side without the figure or the overline running out of the card.
    @container (max-width: 190px) {
      .top {
        min-height: 26px;
      }

      .fig {
        font-size: 1.75rem;
      }

      .fig small {
        font-size: 0.8125rem;
      }
    }

    .top {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--space-2);
      min-height: 30px;
    }

    // A long overline breaks between its words beside the tile, never under it.
    .overline {
      min-width: 0;
      padding-top: 8px;
      overflow-wrap: anywhere;
    }

    .mid {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: var(--space-3);
    }

    .fig {
      font: var(--type-figure-xl);
      letter-spacing: var(--track-figure-xl);
      font-variant-numeric: var(--numerals);
      color: var(--ink);
      white-space: nowrap;
    }

    .fig small {
      margin-left: 4px;
      font: 500 0.9375rem/1 var(--font-body);
      letter-spacing: 0;
      color: var(--ink-3);
    }

    .none {
      min-height: 40px;
      display: flex;
      align-items: center;
      font: var(--type-small);
      color: var(--ink-3);
    }

    .fig-skel {
      width: 60%;
      height: 40px;
    }

    .spark {
      width: 96px;
      height: 32px;
      flex: none;
      overflow: visible;
    }

    .spark .line {
      fill: none;
      stroke: var(--royal);
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
      vector-effect: non-scaling-stroke;
    }

    .spark .area {
      fill: var(--royal-wash);
    }

    .st-foot {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      font: var(--type-xs);
      color: var(--ink-3);
    }

    .st-foot:empty {
      display: none;
    }
  `,
})
export class StatTileComponent {
  /** The overline: "Overall, others". */
  readonly label = input.required<string>();
  /** The figure as it is shown ("4.1", "9", "82%"); null when there is none yet. */
  readonly value = input<string | number | null>();
  /** The unit after the figure: "of 5", "of 11". */
  readonly unit = input('');
  readonly icon = input<IconName>();
  readonly tone = input<Tone>('royal');
  readonly loading = input(false);
  readonly emptyText = input('No answers yet');
  /** Values for a sparkline, oldest first, and the sentence that summarises them. */
  readonly trend = input<readonly number[]>([]);
  readonly trendLabel = input('');

  protected readonly spark = computed(() => {
    const values = this.trend();
    if (values.length < 2) return null;
    const lo = Math.min(...values);
    const span = Math.max(...values) - lo || 1;
    const points = values.map((v, i) => [
      (i / (values.length - 1)) * 100,
      30 - ((v - lo) / span) * 28,
    ]);
    const path = points
      .map(([x, y], i) => `${i ? 'L' : 'M'} ${x.toFixed(1)} ${y.toFixed(1)}`)
      .join(' ');
    return { path, area: `${path} L 100 32 L 0 32 Z` };
  });
}
