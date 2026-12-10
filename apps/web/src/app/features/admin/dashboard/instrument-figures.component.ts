import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { ActiveCycleHome } from '@orbit360/contract';
import {
  TickStripComponent,
  formatDateOnly,
  uniqueName,
} from '../../../shared/ui';
import { FIGURES, PACE } from './dashboard-words';
import { FORMS } from './instrument-words';

/** One of the four figures: a label, the figure, its unit, and a line beneath. */
export interface Figure {
  readonly label: string;
  readonly value: string;
  readonly unit: string;
  readonly foot: string;
}

/** Days left; once the end date has passed, the days since, which the unit says. */
function daysFigure(view: ActiveCycleHome): Figure {
  const { dayOfCycle, daysLeft, lengthDays, cycle } = view;
  const end = formatDateOnly(cycle.endDate);
  const foot =
    dayOfCycle < 1
      ? FIGURES.daysFootBefore(formatDateOnly(cycle.startDate))
      : daysLeft < 0
        ? FIGURES.daysFootAfter(end)
        : FIGURES.daysFoot(dayOfCycle, lengthDays, end);
  return {
    label: FIGURES.days,
    value: String(Math.abs(daysLeft)),
    unit:
      daysLeft < 0
        ? FIGURES.daysPastUnit(-daysLeft)
        : FIGURES.daysUnit(daysLeft),
    foot,
  };
}

/** The pace: the share in against the share of the time gone, both the server's. */
function paceFigure(view: ActiveCycleHome): Figure {
  const { percentComplete } = view.completion;
  const pace = view.pace === null ? null : PACE[view.pace];
  return {
    label: FORMS.pace,
    value: percentComplete === null ? FORMS.noRate : `${percentComplete}%`,
    unit: percentComplete === null ? '' : FORMS.percentIn,
    foot: FORMS.paceFoot(view.timeGonePercent, pace),
  };
}

/** The four figures of the panel, each with the server's figure as sent. */
export function formFigures(view: ActiveCycleHome): readonly Figure[] {
  const { completion, reportsAtRisk } = view;
  return [
    {
      label: FORMS.formsIn,
      value: String(completion.submittedCount),
      unit: FORMS.of(completion.totalCount),
      foot: FIGURES.submittedFoot(
        completion.inProgressCount,
        completion.notStartedCount,
      ),
    },
    paceFigure(view),
    {
      label: FIGURES.atRisk,
      value: String(reportsAtRisk.total),
      unit: FIGURES.atRiskUnit(reportsAtRisk.total),
      foot: FIGURES.atRiskFoot(reportsAtRisk.minimum),
    },
    daysFigure(view),
  ];
}

/**
 * The "Forms submitted" panel of the Instrument dashboard: one
 * tick per form in a strip, then the four figures, hairlines between. The home has no
 * history of submissions, so the design's line chart and projection are left out and
 * the strip stands where it would be. Every figure is the server's.
 */
@Component({
  selector: 'app-instrument-figures',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TickStripComponent],
  template: `
    <section class="panel" role="region" [attr.aria-labelledby]="headingId">
      <header>
        <div>
          <h2 [id]="headingId">{{ words.heading }}</h2>
          <p>{{ sub() }}</p>
        </div>
      </header>
      <app-tick-strip
        class="forms"
        [n]="view().completion.totalCount"
        [on]="view().completion.submittedCount"
        [saved]="view().completion.inProgressCount"
        [tall]="true"
        [label]="stripLabel()"
      />
      <dl class="figs">
        @for (figure of figures(); track figure.label) {
          <div>
            <dt>{{ figure.label }}</dt>
            <dd class="fig">
              {{ figure.value }}
              @if (figure.unit) {
                <small>{{ figure.unit }}</small>
              }
            </dd>
            <p class="fn">{{ figure.foot }}</p>
          </div>
        }
      </dl>
    </section>
  `,
  styles: `
    @use '../../../shared/ui/instrument/instrument';

    :host {
      display: contents;
    }

    .forms {
      margin-bottom: var(--space-6);
    }
  `,
})
export class InstrumentFiguresComponent {
  readonly view = input.required<ActiveCycleHome>();

  protected readonly words = FORMS;
  protected readonly headingId = uniqueName('forms-submitted');

  protected readonly sub = computed(() => {
    const { submittedCount, totalCount, percentComplete } =
      this.view().completion;
    return FORMS.sub(submittedCount, totalCount, percentComplete);
  });
  protected readonly stripLabel = computed(() => {
    const { submittedCount, totalCount, inProgressCount } =
      this.view().completion;
    return FORMS.strip(submittedCount, totalCount, inProgressCount);
  });
  protected readonly figures = computed(() => formFigures(this.view()));
}
