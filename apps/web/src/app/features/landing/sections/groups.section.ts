import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
} from '@angular/core';
import { NeueWordsComponent } from '../../reports/design-view/kit/neue-words.component';
import { LANDING_WORDS } from '../landing.words';

/** An arc of the figure: where it starts and ends, in degrees from the top, and the ticks that cross it. */
interface Arc {
  readonly tone: string;
  readonly d: string;
  readonly ticks: readonly string[];
}

const R = 150;
const MID = 180;
const point = (degrees: number, radius: number): string => {
  const a = ((degrees - 90) * Math.PI) / 180;
  return `${(MID + radius * Math.cos(a)).toFixed(2)} ${(MID + radius * Math.sin(a)).toFixed(2)}`;
};
const arc = (from: number, to: number): string =>
  `M${point(from, R)} A${R} ${R} 0 0 1 ${point(to, R)}`;
const tick = (degrees: number): string =>
  `M${point(degrees, R - 9)} L${point(degrees, R + 9)}`;

/**
 * The four views as the figure draws them, in the order they are named: the
 * manager above, peers to one side, direct reports below, and the person's
 * own view closing the round. Each arc carries a tick or more, as the orbit
 * of a report does for the people of a group; how many is the figure's own
 * and counts nobody.
 */
const ARCS: readonly Arc[] = [
  { tone: 'self', d: arc(231, 309), ticks: [tick(270)] },
  { tone: 'manager', d: arc(321, 399), ticks: [tick(0)] },
  { tone: 'peer', d: arc(51, 129), ticks: [tick(76), tick(90), tick(104)] },
  {
    tone: 'report',
    d: arc(141, 219),
    ticks: [tick(159), tick(173), tick(187), tick(201)],
  },
];

/** Who answers: the four rater groups round one person. */
@Component({
  selector: 'app-lp-groups',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NeueWordsComponent],
  host: {
    class: 'lp-s lp-groups',
    role: 'region',
    'aria-labelledby': 'lp-groups-title',
    'data-field': 'paper',
    'data-under': 'ink',
  },
  template: `
    <div class="lp-field"><i></i></div>
    <div class="lp-wrap">
      <div class="lp-groups__head">
        <h2 class="lp-title" id="lp-groups-title" data-in="words" data-o="0">
          <app-neue-words [text]="w.title" />
        </h2>
      </div>
      <svg
        class="lp-groups__fig"
        viewBox="0 0 360 360"
        aria-hidden="true"
        focusable="false"
      >
        <circle class="lp-groups__one" cx="180" cy="180" r="7" data-in="fade" data-o="5" />
        <circle class="lp-groups__halo" cx="180" cy="180" r="62" data-in="fade" data-o="5" />
        @for (arc of arcs; track arc.tone; let at = $index) {
          <g [attr.data-tone]="arc.tone" data-in="draw" [attr.data-o]="6 + at * 4">
            <path class="nv-d lp-groups__arc" [attr.d]="arc.d" />
            @for (d of arc.ticks; track d) {
              <path class="nv-d lp-groups__tick" [attr.d]="d" />
            }
          </g>
        }
      </svg>
      <ul class="lp-groups__list">
        @for (item of w.items; track item.name; let at = $index) {
          <li [attr.data-tone]="item.tone" data-in="rise" [attr.data-o]="8 + at * 4">
            <i class="lp-groups__rule" aria-hidden="true"></i>
            <b>{{ item.name }}</b>
          </li>
        }
      </ul>
    </div>
  `,
  styleUrl: './groups.section.scss',
})
export class GroupsSection {
  protected readonly w = LANDING_WORDS.groups;
  protected readonly arcs = ARCS;
}
