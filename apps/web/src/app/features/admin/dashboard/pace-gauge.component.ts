import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { ActiveCycleHome } from '@orbit360/contract';
import { GAUGE, PACE, SITUATION } from './dashboard-words';

const PACE_TONE = {
  KEEPING_PACE: 't-emerald',
  A_LITTLE_BEHIND: 't-amber',
  WELL_BEHIND: 't-rose',
} as const;

/**
 * Where an active cycle stands, drawn rather than said: the
 * pace as a coloured pill with the days left, then two bars, responses in and time gone,
 * each with its figure. Every figure is the server's; the bars carry one label in words
 * for a reader who cannot see them.
 */
@Component({
  selector: 'app-pace-gauge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="head">
      @if (pace(); as pace) {
        <span class="pill" [class]="pace.tone"><i class="dot"></i>{{ pace.word }}</span>
      }
    </div>
    @if (percentIn() !== null) {
    <div class="bars" role="img" [attr.aria-label]="label()">
      <span class="name">{{ words.responses }}</span>
      <span class="bar in"><i [style.width.%]="percentIn()"></i></span>
      <b>{{ percentIn() }}%</b>
      <span class="name">{{ words.time }}</span>
      <span class="bar time"><i [style.width.%]="view().timeGonePercent"></i></span>
      <b>{{ view().timeGonePercent }}%</b>
    </div>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-4);
      max-width: 560px;
    }

    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
    }

    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: currentColor;
    }

    .bars {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) 3.5em;
      align-items: center;
      gap: var(--space-3) var(--space-4);
    }

    .name {
      font: var(--type-overline);
      letter-spacing: var(--track-overline);
      text-transform: var(--overline-case);
      color: var(--ink-3);
    }

    .bar {
      height: 12px;
      border-radius: var(--radius-round);
      background: var(--paper-sunk);
      overflow: hidden;
    }

    .bar > i {
      display: block;
      height: 100%;
      border-radius: inherit;
    }

    .bar.in > i {
      background: linear-gradient(90deg, var(--royal), var(--iris));
    }

    .bar.time > i {
      background: var(--ink-3);
      opacity: 0.45;
    }

    b {
      font: var(--type-figure-sm);
      font-variant-numeric: var(--numerals);
      color: var(--ink);
      text-align: right;
    }
  `,
})
export class PaceGaugeComponent {
  readonly view = input.required<ActiveCycleHome>();

  protected readonly words = GAUGE;

  protected readonly percentIn = computed(
    // A rate the server did not give (no assignments) is never drawn as nought.
    () => this.view().completion.percentComplete,
  );
  protected readonly pace = computed(() => {
    const { pace } = this.view();
    return pace === null ? null : { word: PACE[pace], tone: `pill ${PACE_TONE[pace]}` };
  });
  protected readonly label = computed(() => {
    const { completion, timeGonePercent } = this.view();
    return SITUATION.meter(
      completion.submittedCount,
      completion.totalCount,
      completion.percentComplete ?? 0,
      timeGonePercent,
    );
  });
}
