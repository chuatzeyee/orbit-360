import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { GROUPS, GROUP_HUE, arcPath } from './arcs';

const CENTRE: Record<string, number> = {
  self: 0,
  manager: 90,
  peer: 180,
  report: 270,
};

/**
 * The success moment of a submitted form: the four arcs
 * close into a full ring, an emerald core pops, a tick draws, and four group-coloured
 * dots burst once; then it holds still. Under reduced motion it is drawn finished.
 * Decorative: the page says "Submitted" in words.
 */
@Component({
  selector: 'app-success-seal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'seal',
    'aria-hidden': 'true',
    '[style.--seal]': 'size() + "px"',
  },
  template: `
    <svg viewBox="0 0 100 100" focusable="false">
      <circle class="ripple" r="48" cx="50" cy="50" />
      @for (arc of arcs; track arc.group) {
        <path
          class="sa"
          [attr.d]="arc.d"
          [style.stroke]="arc.stroke"
          pathLength="90"
        />
      }
      <circle class="core" cx="50" cy="50" r="25" />
      <path class="tick" d="M39 50.5l7.5 7.5 15-15" pathLength="1" />
    </svg>
    @for (arc of arcs; track arc.group) {
      <i
        class="burst"
        [style.background]="arc.stroke"
        [style.--a]="arc.angle + 'deg'"
      ></i>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: inline-block;
      flex: none;
      width: var(--seal, 180px);
      height: var(--seal, 180px);
    }

    svg {
      width: 100%;
      height: 100%;
      overflow: visible;
    }

    .ripple {
      fill: none;
      stroke: var(--rule-2);
      stroke-width: 0.5;
      stroke-dasharray: 0.8 2.2;
    }

    /* Each arc is a full quarter (90 degrees); it shows 64 and closes to 90. */
    .sa {
      fill: none;
      stroke-width: 7;
      stroke-linecap: round;
      stroke-dasharray: 90 0;
      animation: close 1.1s var(--ease) 0.15s both;
    }

    @keyframes close {
      from {
        stroke-dasharray: 64 26;
        stroke-dashoffset: -13;
      }
    }

    .core {
      fill: var(--emerald);
      transform-origin: 50px 50px;
      animation: pop 0.5s var(--ease-pop) 0.9s both;
    }

    @keyframes pop {
      from {
        transform: scale(0);
      }
    }

    .tick {
      fill: none;
      stroke: var(--paper-raised);
      stroke-width: 5;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-dasharray: 1;
      animation: tick 0.45s var(--ease) 1.15s both;
    }

    @keyframes tick {
      from {
        stroke-dashoffset: 1;
      }
    }

    .burst {
      position: absolute;
      left: 50%;
      top: 50%;
      width: 9px;
      height: 9px;
      margin: -4.5px;
      border-radius: var(--radius-round);
      opacity: 0;
      animation: burst 1s var(--ease) 1.1s both;
    }

    @keyframes burst {
      0% {
        opacity: 0;
        transform: rotate(var(--a)) translateY(0) scale(0.4);
      }

      30% {
        opacity: 1;
      }

      100% {
        opacity: 0;
        transform: rotate(var(--a)) translateY(calc(var(--seal, 180px) * -0.58))
          scale(1);
      }
    }
  `,
})
export class SuccessSealComponent {
  /** Rendered size in pixels: 180 on a desktop, 120 on a phone. */
  readonly size = input(180);

  protected readonly arcs = GROUPS.map((group) => ({
    group,
    angle: CENTRE[group],
    stroke: GROUP_HUE[group],
    // A quarter from 45 degrees before the centre to 45 after; it starts shown as 64.
    d: arcPath(50, 50, 38, CENTRE[group] - 45, CENTRE[group] + 45),
  }));
}
