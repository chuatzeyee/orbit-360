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
const HUES = ['royal', 'lavender', 'iris', 'orchid', 'coral'] as const;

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
 * passed over a dotted one, the step in hand a lighter arc, and the rest
 * the bare track. Decoration beside words that say the same, so it is
 * hidden from assistive technology.
 */
@Component({
  selector: 'app-setup-ring',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.width.px]': 'size()', '[style.height.px]': 'size()' },
  template: `
    <svg viewBox="0 0 100 100" focusable="false" aria-hidden="true">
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
          <circle
            class="arc"
            [class]="'h-' + arc.hue + ' ' + arc.state"
            [class.current]="arc.current"
            cx="50"
            cy="50"
            r="42"
            pathLength="360"
            [attr.stroke-dasharray]="arc.state === 'skipped' && !arc.current ? arc.dots : arc.dash"
            [attr.stroke-dashoffset]="arc.offset"
          />
        }
      </g>
    </svg>
    <span class="centre"><ng-content /></span>
  `,
  styles: `
    :host {
      position: relative;
      display: inline-grid;
      place-items: center;
      flex: none;
    }
    svg {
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
      transition:
        opacity var(--motion-enter) var(--ease),
        stroke-width var(--motion-settle) var(--ease);
    }
    .arc.done {
      opacity: 1;
    }
    .arc.skipped:not(.current) {
      opacity: 0.75;
      stroke-width: 4;
    }
    .arc.current {
      opacity: 0.42;
      stroke-width: 12;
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
  readonly size = input(96);

  protected readonly arcs = computed((): readonly Arc[] => {
    const states = this.states();
    const slot = 360 / Math.max(states.length, 1);
    const length = slot - GAP;
    const dots = Math.max(Math.floor(length / 11) + 1, 2);
    return states.map((state, at) => ({
      hue: HUES[at % HUES.length],
      state,
      current: at === this.current(),
      dash: `${length} ${360 - length}`,
      // A step passed over: dots along its arc, the rest of the circle empty.
      dots: `${'0.1 10.9 '.repeat(dots)}0 ${360}`,
      offset: -(at * slot + GAP / 2),
    }));
  });
}
