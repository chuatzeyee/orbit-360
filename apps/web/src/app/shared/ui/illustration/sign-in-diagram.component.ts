import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { GROUPS, GROUP_HUE, GROUP_ICON, GROUP_WORDS, groupArc } from './arcs';

const NOTES = {
  self: 'Your own view',
  manager: 'Named',
  peer: 'Combined, 3 or more',
  report: 'Combined, 3 or more',
} as const;

/**
 * "You at the centre" for the sign-in panel: a
 * "You" disc inside the Orbit, the four rater groups as chips outside the ring (no text
 * crosses an arc), and a "Combined view" card in which one group is withheld. It sits on
 * the navy sign-in panel in both themes, so it takes the panel's fixed colours. It is one
 * image with a sentence for a name; what is drawn inside is hidden.
 */
@Component({
  selector: 'app-sign-in-diagram',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: {
    role: 'img',
    'aria-label':
      'Four groups give feedback on you. You and your manager are named. Peers and direct reports are combined, and a group with fewer than 3 answers is not shown.',
  },
  template: `
    <svg
      class="ring"
      viewBox="0 0 100 100"
      aria-hidden="true"
      focusable="false"
    >
      <circle class="dots" r="49" cx="50" cy="50" />
      @for (arc of arcs; track arc.group) {
        <path
          class="arc"
          [attr.d]="arc.d"
          [style.stroke]="arc.stroke"
          [style.--i]="$index"
          pathLength="64"
        />
      }
      <circle class="dots" r="27" cx="50" cy="50" />
    </svg>
    <span class="you" aria-hidden="true">You</span>
    @for (node of nodes; track node.group) {
      <span class="node" [class]="'n-' + node.group" aria-hidden="true">
        <span class="gi" [style.background]="node.stroke"
          ><app-icon [name]="node.icon" [size]="16"
        /></span>
        <span
          ><b>{{ node.word }}</b
          >{{ node.note }}</span
        >
      </span>
    }
    <div class="combined" aria-hidden="true">
      <span class="overline">Combined view</span>
      <div>
        <span>Manager</span
        ><span class="bar"
          ><i style="width: 84%; background: var(--group-manager)"></i></span
        ><b>4.2</b>
      </div>
      <div>
        <span>Peers</span
        ><span class="bar"
          ><i style="width: 80%; background: var(--group-peer)"></i></span
        ><b>4.0</b>
      </div>
      <div>
        <span>Reports</span
        ><span class="held"
          ><app-icon name="withheld" [size]="14" />Not shown</span
        >
      </div>
    </div>
  `,
  styles: `
    :host {
      --white: var(--on-primary);
      position: relative;
      display: block;
      width: 560px;
      max-width: 100%;
      height: 340px;
      margin: 0 auto;
      color: var(--white);
    }

    .ring {
      position: absolute;
      left: 120px;
      top: 50px;
      width: 240px;
      height: 240px;
      overflow: visible;
    }

    .dots {
      fill: none;
      stroke: color-mix(in srgb, var(--white) 22%, transparent);
      stroke-width: 0.4;
      stroke-dasharray: 0.6 1.8;
    }

    .arc {
      fill: none;
      stroke-width: 6.5;
      stroke-linecap: round;
      stroke-dasharray: 64 64;
      animation: arc-in 1s var(--ease) both;
      animation-delay: calc(var(--i) * 90ms);
    }

    @keyframes arc-in {
      from {
        stroke-dashoffset: 64;
      }
    }

    .you {
      position: absolute;
      left: 196px;
      top: 126px;
      width: 88px;
      height: 88px;
      display: grid;
      place-items: center;
      border-radius: var(--radius-round);
      background: var(--go);
      font: 700 1.75rem/1 var(--font-display);
      box-shadow:
        0 0 0 8px color-mix(in srgb, var(--white) 8%, transparent),
        var(--shadow-3);
    }

    .node {
      position: absolute;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 14px 6px 6px;
      border-radius: var(--radius-round);
      background: color-mix(in srgb, var(--indigo) 82%, var(--white));
      border: 1px solid color-mix(in srgb, var(--white) 16%, transparent);
      color: color-mix(in srgb, var(--white) 82%, var(--indigo));
      font: var(--type-xs);
      white-space: nowrap;
      box-shadow: var(--shadow-2);
    }

    .node b {
      display: block;
      color: var(--white);
      font: 600 0.8125rem/1.25 var(--font-body);
    }

    .gi {
      display: grid;
      place-items: center;
      width: 30px;
      height: 30px;
      border-radius: var(--radius-round);
      color: var(--white);
    }

    .n-self {
      left: 158px;
      top: 0;
    }

    .n-manager {
      left: 372px;
      top: 140px;
    }

    .n-peer {
      left: 150px;
      top: 296px;
    }

    .n-report {
      left: -10px;
      top: 140px;
      transform: translateX(-30%);
    }

    .combined {
      --card-ink: var(--indigo);
      position: absolute;
      right: -40px;
      top: 206px;
      width: 214px;
      display: grid;
      gap: 7px;
      padding: 12px 14px;
      border-radius: 16px;
      background: var(--white);
      color: var(--card-ink);
      font: var(--type-xs);
      box-shadow: var(--shadow-3);
    }

    .combined .overline {
      color: color-mix(in srgb, var(--card-ink) 70%, var(--white));
    }

    .combined > div {
      display: grid;
      grid-template-columns: 54px 1fr auto;
      gap: 8px;
      align-items: center;
    }

    .combined b {
      font-variant-numeric: var(--numerals);
    }

    .bar {
      display: block;
      height: 6px;
      border-radius: var(--radius-round);
      background: color-mix(in srgb, var(--card-ink) 10%, var(--white));
      overflow: hidden;
    }

    .bar i {
      display: block;
      height: 100%;
      border-radius: var(--radius-round);
    }

    .held {
      grid-column: 2 / -1;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 8px;
      border-radius: var(--radius-round);
      background: repeating-linear-gradient(
        135deg,
        color-mix(in srgb, var(--rose) 12%, var(--white)) 0 6px,
        var(--white) 6px 8px
      );
      color: color-mix(in srgb, var(--rose) 62%, var(--indigo));
      font-weight: 650;
      box-shadow: inset 0 0 0 1px
        color-mix(in srgb, var(--rose) 45%, transparent);
    }

    @media (max-width: 1100px) {
      :host {
        transform: scale(0.82);
        transform-origin: top center;
        margin-bottom: -60px;
      }
    }
  `,
})
export class SignInDiagramComponent {
  protected readonly arcs = GROUPS.map((group) => ({
    group,
    stroke: GROUP_HUE[group],
    d: groupArc(group, 50, 50, 40),
  }));

  protected readonly nodes = GROUPS.map((group) => ({
    group,
    stroke: GROUP_HUE[group],
    icon: GROUP_ICON[group],
    word: GROUP_WORDS[group],
    note: NOTES[group],
  }));
}
