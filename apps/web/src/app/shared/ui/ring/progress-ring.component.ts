import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Tone } from '../status/status.component';
import { uniqueName } from '../choice/unique-name';

/**
 * A progress ring: an SVG ring of pathLength 100 that sweeps
 * in once, with the figure at its centre and an overline beneath it. The stroke is the
 * royal-to-iris gradient, or a tone; complete is emerald. It is an image whose name says
 * the figure in words (`label`), or decoration where the same figure is written beside
 * it.
 */
@Component({
  selector: 'app-progress-ring',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'ring',
    '[style.--ring]': 'size() + "px"',
    '[attr.role]': "label() ? 'img' : null",
    '[attr.aria-label]': 'label() || null',
    '[attr.aria-hidden]': "label() ? null : 'true'",
  },
  template: `
    <svg viewBox="0 0 100 100" focusable="false">
      <defs>
        <linearGradient [attr.id]="gradientId" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style="stop-color: var(--royal)" />
          <stop offset="1" style="stop-color: var(--iris)" />
        </linearGradient>
      </defs>
      <circle class="trk" cx="50" cy="50" [attr.r]="radius()" [attr.stroke-width]="stroke()" />
      <circle
        class="val"
        cx="50"
        cy="50"
        pathLength="100"
        [attr.r]="radius()"
        [attr.stroke-width]="stroke()"
        [style.stroke]="colour()"
        [style.stroke-dasharray]="share() + ' 100'"
        [style.visibility]="share() > 0 ? null : 'hidden'"
      />
    </svg>
    @if (size() >= 64) {
      <span class="c">
        <b>{{ figure() ?? share() + '%' }}</b>
        @if (caption()) {
          <span>{{ caption() }}</span>
        }
      </span>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: inline-grid;
      place-items: center;
      flex: none;
      width: var(--ring, 120px);
      height: var(--ring, 120px);
    }

    svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      transform: rotate(-90deg);
    }

    .trk {
      fill: none;
      stroke: var(--paper-sunk-2);
    }

    .val {
      fill: none;
      stroke-linecap: round;
      animation: sweep 1.1s var(--ease) both;
    }

    @keyframes sweep {
      from {
        stroke-dasharray: 0 100;
      }
    }

    // The figure and its overline stay inside the ring's hole, whatever the ring's size:
    // a long overline breaks onto a second line rather than run over the stroke.
    .c {
      position: relative;
      display: grid;
      justify-items: center;
      gap: 3px;
      max-width: calc(var(--ring, 120px) * 0.72);
      text-align: center;
    }

    .c b {
      font: var(--type-figure);
      font-variant-numeric: var(--numerals);
      letter-spacing: -0.02em;
      color: var(--ink);
    }

    .c span {
      max-width: 100%;
      overflow-wrap: anywhere;
      text-wrap: balance;
      font: var(--type-overline);
      letter-spacing: var(--track-overline);
      text-transform: var(--overline-case);
      color: var(--ink-3);
    }
  `,
})
export class ProgressRingComponent {
  /** The share done, 0 to 100. */
  readonly value = input.required<number>();
  /** Rendered size in pixels; under 64 it is the mini ring and shows no figure. */
  readonly size = input(120);
  /** The centre figure, in place of the percentage: "7", "18/24". */
  readonly figure = input<string>();
  /** The overline beneath the figure: "Counted", "Submitted". */
  readonly caption = input('');
  /** A tone in place of the gradient. */
  readonly tone = input<Tone>();
  /** The figure in words, where it is not written beside the ring. */
  readonly label = input('');

  protected readonly gradientId = uniqueName('ring');
  protected readonly share = computed(() => Math.round(Math.min(100, Math.max(0, this.value()))));
  protected readonly stroke = computed(() => (this.size() < 64 ? 9 : 8));
  protected readonly radius = computed(() => 50 - this.stroke() / 2);
  protected readonly colour = computed(() => {
    const tone = this.tone();
    if (this.share() >= 100) return 'var(--emerald)';
    return tone ? `var(--${tone})` : `url(#${this.gradientId})`;
  });
}
