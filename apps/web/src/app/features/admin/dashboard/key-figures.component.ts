import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { ActiveCycleHome } from '@orbit360/contract';
import {
  IconComponent,
  StatTileComponent,
  formatDateOnly,
} from '../../../shared/ui';
import { FIGURES } from './dashboard-words';

/**
 * The key figures of an active cycle: the responses
 * submitted (the rate is the hero's ring), the reviewees with a group below the minimum, and the
 * days left. Every figure is the server's, shown as sent; a rate the server did not
 * give is "No responses yet", never nought.
 */
@Component({
  selector: 'app-key-figures',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, StatTileComponent],
  host: { role: 'region', '[attr.aria-label]': 'words.label' },
  template: `
    <app-stat-tile
      class="rise"
      style="--n: 2"
      [label]="words.submitted"
      icon="submitted"
      tone="emerald"
      [value]="view().completion.submittedCount"
      [unit]="'of ' + view().completion.totalCount"
    >
      <span class="kf-foot"><app-icon name="in-progress" [size]="14" />{{ submittedFoot() }}</span>
    </app-stat-tile>
    <app-stat-tile
      class="rise"
      style="--n: 3"
      [label]="words.atRisk"
      icon="withheld"
      tone="rose"
      [value]="view().reportsAtRisk.total"
      [unit]="words.atRiskUnit(view().reportsAtRisk.total)"
    >
      <span class="kf-foot"><app-icon name="group-report" [size]="14" />{{
        words.atRiskFoot(view().reportsAtRisk.minimum)
      }}</span>
    </app-stat-tile>
    <app-stat-tile
      class="rise"
      style="--n: 4"
      [label]="words.days"
      icon="due"
      tone="amber"
      [value]="days()"
      [unit]="daysUnit()"
    >
      <span class="kf-foot"><app-icon name="date" [size]="14" />{{ daysFoot() }}</span>
    </app-stat-tile>
  `,
  styles: `
    /* The icon stays beside the first line of its words, however narrow the tile. */
    .kf-foot {
      display: flex;
      align-items: flex-start;
      gap: 6px;
    }

    .kf-foot app-icon {
      flex: none;
      margin-top: 1px;
    }

    :host {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--gap);
    }

    @media (max-width: 640px) {
      :host {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    @media (max-width: 640px) {
      :host {
        gap: var(--space-3);
      }
    }
  `,
})
export class KeyFiguresComponent {
  readonly view = input.required<ActiveCycleHome>();

  protected readonly words = FIGURES;

  protected readonly submittedFoot = computed(() => {
    const { inProgressCount, notStartedCount } = this.view().completion;
    return FIGURES.submittedFoot(inProgressCount, notStartedCount);
  });
  /** Days left; once the end date has passed, the days since, which the unit says. */
  protected readonly days = computed(() => Math.abs(this.view().daysLeft));
  protected readonly daysUnit = computed(() => {
    const { daysLeft } = this.view();
    return daysLeft < 0
      ? FIGURES.daysPastUnit(-daysLeft)
      : FIGURES.daysUnit(daysLeft);
  });
  protected readonly daysFoot = computed(() => {
    const { dayOfCycle, daysLeft, lengthDays, cycle } = this.view();
    const end = formatDateOnly(cycle.endDate);
    if (dayOfCycle < 1) {
      return FIGURES.daysFootBefore(formatDateOnly(cycle.startDate));
    }
    return daysLeft < 0
      ? FIGURES.daysFootAfter(end)
      : FIGURES.daysFoot(dayOfCycle, lengthDays, end);
  });
}
