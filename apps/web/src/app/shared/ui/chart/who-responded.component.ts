import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import {
  GROUP_HUE,
  GROUP_WORDS,
  Group,
  arcMiddle,
  groupArc,
} from '../illustration/arcs';

/** One rater group's answers for a report. */
export interface GroupResponse {
  readonly group: Group;
  readonly answered: number;
  readonly asked: number;
  /** Below the minimum: the group is kept out of the report. */
  readonly withheld?: boolean;
}

/**
 * "Who responded": the Orbit as data. Each group's arc is
 * as long as the share of its raters who answered (the rest a track); a withheld group's
 * arc is dotted in rose with a lock badge on it; the centre figure is the answers
 * actually counted. One image whose name says it all in words.
 */
@Component({
  selector: 'app-who-responded',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: {
    role: 'img',
    '[attr.aria-label]': 'summary()',
    '[style.--wr]': 'size() + "px"',
  },
  template: `
    <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">
      @for (arc of arcs(); track arc.group) {
        @if (arc.withheld) {
          <path class="arc dotted" [attr.d]="arc.track" pathLength="64" />
        } @else {
          <path class="arc track" [attr.d]="arc.track" pathLength="64" />
          @if (arc.share > 0) {
            <path
              class="arc val"
              [attr.d]="arc.value"
              [style.stroke]="arc.hue"
              pathLength="64"
            />
          }
        }
      }
    </svg>
    @for (arc of arcs(); track arc.group) {
      @if (arc.withheld) {
        <span
          class="lock"
          [style.left.%]="arc.badge.x / 1.2"
          [style.top.%]="arc.badge.y / 1.2"
        >
          <app-icon name="withheld" [size]="14" />
        </span>
      }
    }
    <span class="c" aria-hidden="true">
      <b>{{ counted() }}</b>
      <span>Counted</span>
    </span>
  `,
  styles: `
    :host {
      position: relative;
      display: inline-grid;
      place-items: center;
      flex: none;
      width: var(--wr, 132px);
      height: var(--wr, 132px);
    }

    svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      overflow: visible;
    }

    .arc {
      fill: none;
      stroke-width: 8;
      stroke-linecap: round;
    }

    .track {
      stroke: var(--paper-sunk-2);
    }

    .val {
      stroke-dasharray: 64 64;
      animation: draw var(--motion-enter) var(--ease) both;
    }

    @keyframes draw {
      from {
        stroke-dashoffset: 64;
      }
    }

    .dotted {
      stroke: var(--rose);
      stroke-width: 5;
      stroke-dasharray: 0.1 5;
    }

    .lock {
      position: absolute;
      display: grid;
      place-items: center;
      width: 26px;
      height: 26px;
      margin: -13px 0 0 -13px;
      border-radius: var(--radius-round);
      background: var(--paper-raised);
      color: var(--rose-deep);
      box-shadow:
        0 0 0 1.5px var(--rose),
        var(--shadow-1);
    }

    .c {
      position: relative;
      display: grid;
      justify-items: center;
      gap: 2px;
    }

    .c b {
      font: var(--type-figure);
      font-variant-numeric: var(--numerals);
      color: var(--ink);
    }

    .c span {
      font: var(--type-overline);
      letter-spacing: var(--track-overline);
      text-transform: var(--overline-case);
      color: var(--ink-3);
    }
  `,
})
export class WhoRespondedComponent {
  readonly groups = input.required<readonly GroupResponse[]>();
  /** The answers counted in the report. */
  readonly counted = input.required<number>();
  readonly size = input(132);

  protected readonly arcs = computed(() =>
    this.groups().map((g) => {
      const share = g.asked > 0 ? g.answered / g.asked : 0;
      return {
        group: g.group,
        withheld: !!g.withheld,
        share,
        hue: GROUP_HUE[g.group],
        track: groupArc(g.group, 60, 60, 50),
        value: groupArc(g.group, 60, 60, 50, share),
        badge: arcMiddle(g.group, 60, 60, 50),
      };
    }),
  );

  protected readonly summary = computed(() => {
    const parts = this.groups().map((g) => {
      const said = `${GROUP_WORDS[g.group]} ${g.answered} of ${g.asked}`;
      return g.withheld ? `${said}, not shown` : said;
    });
    return `Who responded. ${parts.join('. ')}. ${this.counted()} answers counted.`;
  });
}
