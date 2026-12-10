import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import {
  DialGroup,
  MOST_DIAL_TICKS,
  dialFrame,
  dialNeedle,
  dialTicks,
} from './dial-geometry';
import { TICK_COLOUR, TICK_REST, TickTone } from './tick-tone';

const DEFAULT_SIZE = 240;
const HUB_RADIUS = 2.5;
const BIG_BELOW_CENTRE = 10;
const SMALL_BELOW_CENTRE = 28;
/** The big figure in pixels, by the dial's size; a figure of many characters takes the smaller. */
const BIG_FONT = 34;
const BIG_FONT_SMALL_DIAL = 24;
const BIG_FONT_LONG = 20;
const SMALL_DIAL_UNDER = 200;
const LONG_FIGURE_FROM = 5;

/**
 * The Dial, the signature of the Instrument look: one tick per
 * form around a circle, the ticks of each rater group together, done ticks filled in
 * the group's tone and the rest in sunk paper. An optional amber needle points at a
 * share of the way round, with a hub at the centre. The big figure and its caption sit
 * at the centre. It is an image whose name (`label`) says the figure in words.
 */
@Component({
  selector: 'app-tick-dial',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'dial', role: 'img', '[attr.aria-label]': 'label()' },
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      [attr.viewBox]="'0 0 ' + size() + ' ' + size()"
      focusable="false"
      aria-hidden="true"
    >
      <circle
        class="ring"
        [attr.cx]="frame().centre"
        [attr.cy]="frame().centre"
        [attr.r]="frame().ring"
      />
      @for (tick of ticks(); track $index) {
        <line
          class="t"
          [class.on]="tick.on"
          [attr.data-tone]="tick.tone"
          [style.stroke]="strokeOf(tick.tone, tick.on)"
          [attr.x1]="tick.x1"
          [attr.y1]="tick.y1"
          [attr.x2]="tick.x2"
          [attr.y2]="tick.y2"
        />
      }
      @if (needle(); as end) {
        <line
          class="needle"
          [attr.x1]="frame().centre"
          [attr.y1]="frame().centre"
          [attr.x2]="end.x"
          [attr.y2]="end.y"
        />
        <circle
          class="hub"
          [attr.cx]="frame().centre"
          [attr.cy]="frame().centre"
          [attr.r]="hubRadius"
        />
      }
      @if (big()) {
        <text
          class="big"
          [attr.x]="frame().centre"
          [attr.y]="frame().centre + bigBelow"
          [attr.font-size]="bigFont()"
          text-anchor="middle"
        >
          {{ big() }}
        </text>
      }
      @if (small()) {
        <text
          class="small"
          [attr.x]="frame().centre"
          [attr.y]="frame().centre + smallBelow"
          text-anchor="middle"
        >
          {{ small() }}
        </text>
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
      flex: none;
    }

    svg {
      display: block;
    }

    .ring {
      fill: none;
      stroke: var(--rule);
      stroke-width: 1;
    }

    .t {
      stroke-width: 2;
      stroke-linecap: round;
    }

    .t[data-tone='mark'] {
      stroke-width: 1;
    }

    .needle {
      stroke: var(--amber);
      stroke-width: 1.5;
      stroke-linecap: round;
    }

    .hub {
      fill: var(--amber);
    }

    text {
      font-family: var(--font-body);
      fill: var(--ink);
      font-variant-numeric: tabular-nums;
    }

    .big {
      font-weight: 500;
      letter-spacing: -0.02em;
    }

    .small {
      font-size: 12px;
      fill: var(--ink-3);
    }
  `,
})
export class TickDialComponent {
  /** The groups of forms, in the order they go round from the top. */
  readonly groups = input.required<readonly DialGroup[]>();
  /** The width and height in pixels. */
  readonly size = input(DEFAULT_SIZE);
  /** The figure at the centre ("64%"), and the caption beneath it ("forms in"). */
  readonly big = input('');
  readonly small = input('');
  /** Where the needle points, 0 at the top and 1 all the way round; null for no needle. */
  readonly needleAt = input<number | null>(null);
  /** The accessible name: the figure in words. */
  readonly label = input.required<string>();

  protected readonly hubRadius = HUB_RADIUS;
  protected readonly bigBelow = BIG_BELOW_CENTRE;
  protected readonly bigFont = computed(() => {
    const small = this.size() < SMALL_DIAL_UNDER;
    if (this.big().length >= LONG_FIGURE_FROM) return BIG_FONT_LONG;
    return small ? BIG_FONT_SMALL_DIAL : BIG_FONT;
  });
  protected readonly smallBelow = SMALL_BELOW_CENTRE;

  protected readonly frame = computed(() => dialFrame(this.size()));
  protected readonly ticks = computed(() =>
    dialTicks(this.groups(), this.size()),
  );
  protected readonly needle = computed(() => {
    const at = this.needleAt();
    return at === null ? null : dialNeedle(this.size(), at);
  });

  protected strokeOf(tone: TickTone, on: boolean): string {
    return on ? TICK_COLOUR[tone] : TICK_REST;
  }
}
