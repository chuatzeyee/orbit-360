import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

/** The four rater groups, clockwise from 12 o'clock. */
export type OrbitGroup = 'self' | 'manager' | 'peer' | 'report';

/**
 * mark: the brand mark, thick arcs. halo: a hairline frame round a ring or tile.
 * data: arcs whose length shows a share per group. seal: the mark on a full track.
 */
export type OrbitVariant = 'mark' | 'halo' | 'data' | 'seal';

const GROUPS: readonly OrbitGroup[] = ['self', 'manager', 'peer', 'report'];

/** Each arc is 64 degrees, then a 26 degree gap: 90 degrees a slot (pathLength 360). */
const ARC = 64;
const OFFSETS: Record<OrbitGroup, number> = {
  self: 32,
  manager: -58,
  peer: -148,
  report: -238,
};

/** Radius and stroke width in a 100 x 100 box, per variant. */
const SHAPE: Record<OrbitVariant, { r: number; stroke: number }> = {
  mark: { r: 38, stroke: 13 },
  halo: { r: 47, stroke: 2.6 },
  data: { r: 42, stroke: 8 },
  seal: { r: 40, stroke: 9 },
};

/** A withheld arc: nine dots of 1.5 with 5.5 between, the rest of the circle empty. */
const DOTTED = `${'1.5 5.5 '.repeat(9)}1 296`;

interface Arc {
  readonly group: OrbitGroup;
  readonly dash: string;
  readonly offset: number;
  readonly withheld: boolean;
  /** Nothing to draw: a zero-length dash would still show its round caps as a dot. */
  readonly empty: boolean;
  readonly delay: string;
}

/**
 * The Orbit, Orbit 360's own device: four arcs in
 * the four group hues, self at 12 o'clock, then manager, peers and direct reports
 * clockwise. Pure SVG. With a label it is an image with that name; without one it is
 * decoration and hidden from assistive technology.
 */
@Component({
  selector: 'app-orbit',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'orbit',
    '[class.draw]': 'draw()',
    '[attr.data-variant]': 'variant()',
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
  },
  template: `
    <svg
      viewBox="0 0 100 100"
      focusable="false"
      [attr.role]="label() ? 'img' : null"
      [attr.aria-label]="label() || null"
      [attr.aria-hidden]="label() ? null : 'true'"
    >
      <g transform="rotate(-90 50 50)" [attr.stroke-width]="shape().stroke">
        @if (track()) {
          @for (arc of arcs(); track arc.group) {
            <circle
              class="track"
              cx="50"
              cy="50"
              [attr.r]="shape().r"
              pathLength="360"
              [attr.stroke-dasharray]="arcDash"
              [attr.stroke-dashoffset]="arc.offset"
            />
          }
        }
        @for (arc of arcs(); track arc.group) {
          <circle
            class="arc"
            [class]="'g-' + arc.group"
            [class.withheld]="arc.withheld"
            [class.empty]="arc.empty"
            cx="50"
            cy="50"
            [attr.r]="shape().r"
            pathLength="360"
            [attr.stroke-dasharray]="arc.dash"
            [attr.stroke-dashoffset]="arc.offset"
            [style.animation-delay]="arc.delay"
          />
        }
      </g>
    </svg>
  `,
  styles: `
    :host {
      display: inline-block;
      flex: none;
      line-height: 0;
    }
    svg {
      display: block;
      width: 100%;
      height: 100%;
      overflow: visible;
    }
    circle {
      fill: none;
      stroke-linecap: round;
    }
    .track {
      stroke: var(--paper-sunk-2);
    }
    .g-self {
      stroke: var(--group-self);
    }
    .g-manager {
      stroke: var(--group-manager);
    }
    .g-peer {
      stroke: var(--group-peer);
    }
    .g-report {
      stroke: var(--group-report);
    }
    .arc.withheld {
      stroke: var(--rose);
    }
    .arc.empty {
      stroke: none;
    }
    :host([data-variant='halo']) .arc {
      opacity: 0.9;
    }
    :host(.draw) .arc:not(.withheld) {
      animation: arc-in var(--motion-enter) var(--ease) both;
    }
    :host(.draw) .arc.withheld {
      animation: arc-fade var(--motion-enter) var(--ease) both;
    }
    @keyframes arc-in {
      from {
        stroke-dasharray: 0 360;
      }
    }
    @keyframes arc-fade {
      from {
        opacity: 0;
      }
    }
  `,
})
export class OrbitComponent {
  /** Rendered size in pixels. */
  readonly size = input(30);
  readonly variant = input<OrbitVariant>('mark');
  /** Groups whose arcs are drawn dotted in rose. */
  readonly withheld = input<readonly OrbitGroup[]>([]);
  /** In the data variant, the share (0 to 1) of each arc that is drawn. */
  readonly fill = input<Partial<Record<OrbitGroup, number>>>({});
  /** Arcs draw in once on first render; never under reduced motion. */
  readonly draw = input(true);
  /** When set, the Orbit is an image with this name. */
  readonly label = input('');

  protected readonly arcDash = `${ARC} ${360 - ARC}`;
  protected readonly shape = computed(() => SHAPE[this.variant()]);
  protected readonly track = computed(
    () => this.variant() === 'data' || this.variant() === 'seal',
  );

  protected readonly arcs = computed<readonly Arc[]>(() => {
    const withheld = this.withheld();
    const fill = this.fill();
    const data = this.variant() === 'data';
    return GROUPS.map((group, index) => {
      const isWithheld = withheld.includes(group);
      const share = data ? clamp(fill[group] ?? 0) : 1;
      const length = ARC * share;
      return {
        group,
        withheld: isWithheld,
        empty: !isWithheld && length === 0,
        dash: isWithheld ? DOTTED : `${length} ${360 - length}`,
        offset: OFFSETS[group],
        delay: `${index * 90}ms`,
      };
    });
  });
}

function clamp(share: number): number {
  return Number.isFinite(share) ? Math.min(1, Math.max(0, share)) : 0;
}
