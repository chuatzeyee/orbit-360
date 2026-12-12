import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { SetupStepState } from './setup-progress';

/** The degrees left open between two arcs. */
const GAP = 16;
/** The hues of the arcs, clockwise from the top: the product's own family. */
export const SETUP_HUES = [
  'royal',
  'lavender',
  'iris',
  'orchid',
  'coral',
  'amber',
] as const;
export type SetupHue = (typeof SETUP_HUES)[number];

interface Arc {
  readonly hue: string;
  readonly state: SetupStepState;
  readonly current: boolean;
  readonly dash: string;
  readonly dots: string;
  readonly offset: number;
}

/**
 * The set-up drawn with the product's own mark: one arc of the ring for each
 * step, clockwise from the top. A step done is a full arc in its hue, a step
 * passed over a dotted one, the step in hand a lighter arc with the marker
 * on it, and the rest the bare track. Each arc is an element of its own, so
 * that it comes on by opacity alone, and the marker travels round by a turn.
 * Decoration beside words that say the same, so it is hidden from assistive
 * technology.
 */
@Component({
  selector: 'app-setup-ring',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
    '[class.whole]': 'whole()',
  },
  template: `
    <svg class="layer" viewBox="0 0 100 100" focusable="false" aria-hidden="true">
      <g transform="rotate(-90 50 50)">
        @for (arc of arcs(); track $index) {
          <circle
            class="track"
            cx="50"
            cy="50"
            r="42"
            pathLength="360"
            [attr.stroke-dasharray]="arc.dash"
            [attr.stroke-dashoffset]="arc.offset"
          />
        }
      </g>
    </svg>
    @for (arc of arcs(); track $index) {
      <svg
        class="layer arc"
        [class]="'h-' + arc.hue + ' ' + arc.state"
        [class.current]="arc.current"
        [style.--i]="$index"
        viewBox="0 0 100 100"
        focusable="false"
        aria-hidden="true"
      >
        <circle
          transform="rotate(-90 50 50)"
          cx="50"
          cy="50"
          r="42"
          pathLength="360"
          [attr.stroke-dasharray]="arc.state === 'skipped' && !arc.current ? arc.dots : arc.dash"
          [attr.stroke-dashoffset]="arc.offset"
        />
      </svg>
    }
    <span
      class="marker"
      aria-hidden="true"
      [class.on]="marked()"
      [style.transform]="'rotate(' + turn() + 'deg)'"
      ><i></i
    ></span>
    <span class="centre"><ng-content /></span>
  `,
  styles: `
    :host {
      position: relative;
      display: inline-grid;
      place-items: center;
      flex: none;
    }
    .layer {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: visible;
    }
    circle {
      fill: none;
      stroke-width: 9;
      stroke-linecap: round;
    }
    .track {
      stroke: var(--paper-sunk-2);
    }
    .arc {
      opacity: 0;
      transition: opacity var(--motion-settle) var(--ease);
    }
    /* Whole, the arcs come on clockwise, one after another. */
    :host(.whole) .arc {
      transition-delay: calc(var(--i) * var(--motion-stagger) * 2);
    }
    .arc.done {
      opacity: 1;
    }
    .arc.skipped:not(.current) {
      opacity: 0.75;
    }
    .arc.skipped:not(.current) circle {
      stroke-width: 4;
    }
    .arc.current {
      opacity: 0.42;
    }
    .arc.current.done {
      opacity: 1;
    }
    .h-royal {
      stroke: var(--royal);
    }
    .h-lavender {
      stroke: var(--lavender);
    }
    .h-iris {
      stroke: var(--iris);
    }
    .h-orchid {
      stroke: var(--orchid);
    }
    .h-coral {
      stroke: var(--coral);
    }
    .h-amber {
      stroke: var(--amber);
    }
    /* The marker rides the track: a turn of the whole layer carries its dot round. */
    .marker {
      position: absolute;
      inset: 0;
      opacity: 0;
      --turn: var(--ring-turn, var(--motion-enter));
      --curve: var(--ring-curve, var(--ease));
      transition:
        transform var(--turn) var(--curve),
        opacity var(--motion-open) var(--ease);
    }
    .marker.on {
      opacity: 1;
    }
    .marker i {
      position: absolute;
      left: 50%;
      top: 8%;
      width: max(6px, 7%);
      height: max(6px, 7%);
      border-radius: 50%;
      background: var(--paper-raised);
      box-shadow: 0 0 0 1.5px var(--ink);
      transform: translate(-50%, -50%);
    }
    .centre {
      position: relative;
      display: grid;
      place-items: center;
      text-align: center;
    }
  `,
})
export class SetupRingComponent {
  /** The state of each step, in order. */
  readonly states = input.required<readonly SetupStepState[]>();
  /** The step in hand, from 0; -1 for none. */
  readonly current = input(-1);
  /** Its side in pixels; where none is given, the sheet that places it says. */
  readonly size = input<number | null>(96);
  /** The set-up is at its end: the marker goes once round and rests at the top. */
  readonly whole = input(false);

  protected readonly marked = computed(
    () => this.current() >= 0 || this.whole(),
  );
  /** Where the marker stands, in degrees from the top: the middle of the step in hand. */
  protected readonly turn = computed(() => {
    const slot = 360 / Math.max(this.states().length, 1);
    if (this.whole()) {
      return 720;
    }
    return this.current() < 0 ? 0 : (this.current() + 0.5) * slot;
  });

  protected readonly arcs = computed((): readonly Arc[] => {
    const states = this.states();
    const slot = 360 / Math.max(states.length, 1);
    const length = slot - GAP;
    const dots = Math.max(Math.floor(length / 11) + 1, 2);
    return states.map((state, at) => ({
      hue: SETUP_HUES[at % SETUP_HUES.length],
      state,
      current: at === this.current(),
      dash: `${length} ${360 - length}`,
      // A step passed over: dots along its arc, the rest of the circle empty.
      dots: `${'0.1 10.9 '.repeat(dots)}0 ${360}`,
      offset: -(at * slot + GAP / 2),
    }));
  });
}
