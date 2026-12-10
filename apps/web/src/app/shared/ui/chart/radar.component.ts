import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

/** One series of a radar: a name, a hue and a value per axis (null where none). */
export interface RadarSeries {
  readonly name: string;
  readonly values: readonly (number | null)[];
  /** `others` is filled in royal; `self` is a hollow lavender outline. */
  readonly kind: 'others' | 'self';
}

const C = 150;
const R = 100;

/**
 * A radar of categories (plain SVG): rings at each whole value, one spoke per category
 * with its name outside the ring, others as a filled royal shape with circle markers,
 * self as a hollow dashed lavender outline with ring markers. It is one image with a
 * sentence for its name, and a table of the same figures for assistive technology. Use
 * it with three to eight categories; the dot plot reads better beyond that.
 */
@Component({
  selector: 'app-radar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      viewBox="0 0 300 300"
      role="img"
      [attr.aria-label]="summary()"
      focusable="false"
    >
      @for (ring of rings(); track ring.value) {
        <polygon class="ring" [attr.points]="ring.points" />
      }
      @for (spoke of spokes(); track spoke.label) {
        <line
          class="spoke"
          [attr.x1]="150"
          [attr.y1]="150"
          [attr.x2]="spoke.x"
          [attr.y2]="spoke.y"
        />
        <text
          class="lab"
          [attr.x]="spoke.lx"
          [attr.y]="spoke.ly"
          [attr.text-anchor]="spoke.anchor"
        >
          {{ spoke.label }}
        </text>
      }
      @for (s of shapes(); track s.name) {
        <g [class]="s.kind">
          <polygon class="shape" [attr.points]="s.points" />
          @for (p of s.marks; track $index) {
            <circle class="mark" [attr.cx]="p.x" [attr.cy]="p.y" r="4" />
          }
        </g>
      }
    </svg>
    <ul class="key" aria-hidden="true">
      @for (s of series(); track s.name) {
        <li><i [class]="s.kind"></i>{{ s.name }}</li>
      }
    </ul>
    <table class="vh">
      <caption>
        {{
          summary()
        }}
      </caption>
      <tr>
        <th scope="col">Category</th>
        @for (s of series(); track s.name) {
          <th scope="col">{{ s.name }}</th>
        }
      </tr>
      @for (axis of axes(); track axis; let i = $index) {
        <tr>
          <th scope="row">{{ axis }}</th>
          @for (s of series(); track s.name) {
            <td>{{ s.values[i] ?? '' }}</td>
          }
        </tr>
      }
    </table>
  `,
  styles: `
    :host {
      display: block;
      position: relative;
      max-width: 380px;
      margin-inline: auto;
    }

    svg {
      display: block;
      width: 100%;
      overflow: visible;
    }

    .ring {
      fill: none;
      stroke: var(--rule-2);
      stroke-width: 1;
    }

    .spoke {
      stroke: var(--rule);
    }

    .lab {
      fill: var(--ink-2);
      font: 600 9px var(--font-body);
      dominant-baseline: middle;
    }

    .shape {
      stroke-width: 2;
      stroke-linejoin: round;
      animation: grow var(--motion-enter) var(--ease) both;
      transform-origin: 150px 150px;
    }

    @keyframes grow {
      from {
        transform: scale(0.2);
        opacity: 0;
      }
    }

    .others .shape {
      fill: color-mix(in srgb, var(--royal) 18%, transparent);
      stroke: var(--royal);
    }

    .others .mark {
      fill: var(--royal);
      stroke: var(--paper-raised);
      stroke-width: 2;
    }

    .self .shape {
      fill: none;
      stroke: var(--group-self-deep);
      stroke-dasharray: 5 4;
    }

    .self .mark {
      fill: var(--paper-raised);
      stroke: var(--group-self-deep);
      stroke-width: 2;
    }

    .key {
      display: flex;
      justify-content: center;
      gap: var(--space-4);
      margin-top: var(--space-3);
      font: var(--type-xs);
      color: var(--ink-2);
    }

    .key li {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .key i {
      width: 12px;
      height: 12px;
      border-radius: var(--radius-round);
    }

    .key i.others {
      background: var(--royal);
    }

    .key i.self {
      border: 2px solid var(--group-self-deep);
    }
  `,
})
export class RadarComponent {
  /** The category names, clockwise from 12 o'clock. */
  readonly axes = input.required<readonly string[]>();
  readonly series = input.required<readonly RadarSeries[]>();
  readonly min = input(1);
  readonly max = input(5);
  readonly summary = input.required<string>();

  private point(
    axis: number,
    value: number,
    radius = R,
  ): { x: number; y: number } {
    const angle = (axis / this.axes().length) * 2 * Math.PI;
    const share =
      (value - this.min()) / Math.max(1e-9, this.max() - this.min());
    const r = Math.max(0, Math.min(1, share)) * radius;
    return { x: C + r * Math.sin(angle), y: C - r * Math.cos(angle) };
  }

  private polygon(values: readonly number[]): string {
    return values
      .map((v, i) => this.point(i, v))
      .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' ');
  }

  protected readonly rings = computed(() => {
    const steps = this.max() - this.min();
    return Array.from({ length: steps }, (_, i) => {
      const value = this.min() + i + 1;
      return { value, points: this.polygon(this.axes().map(() => value)) };
    });
  });

  protected readonly spokes = computed(() =>
    this.axes().map((label, i) => {
      const end = this.point(i, this.max());
      const out = this.point(i, this.max(), R + 18);
      const dx = out.x - C;
      const anchor = Math.abs(dx) < 8 ? 'middle' : dx > 0 ? 'start' : 'end';
      return { label, x: end.x, y: end.y, lx: out.x, ly: out.y, anchor };
    }),
  );

  protected readonly shapes = computed(() =>
    this.series().map((s) => {
      const values = s.values.map((v) => v ?? this.min());
      const marks = s.values.flatMap((v, i) =>
        v === null ? [] : [this.point(i, v)],
      );
      return {
        name: s.name,
        kind: s.kind,
        points: this.polygon(values),
        marks,
      };
    }),
  );
}
