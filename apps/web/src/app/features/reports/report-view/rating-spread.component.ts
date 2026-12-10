import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { CombinedFigures, SpreadBlockView } from '@orbit360/contract';
import { IconComponent, uniqueName } from '../../../shared/ui';
import { spreadSentence } from './report-sentences';

/** The step of the sequential ramp (1 to 5) a value of the scale takes. */
function rampStep(value: number, min: number, max: number): number {
  const span = max - min;
  return span > 0 ? Math.round(((value - min) / span) * 4) + 1 : 3;
}

/**
 * The `SPREAD` block: for each value of the main scale, how many of
 * the ratings in the overall average had it, and their share. It is drawn only where
 * there is an overall average, and each bar's figure is the text beside it.
 */
@Component({
  selector: 'app-rating-spread',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { role: 'region', '[attr.aria-labelledby]': 'id' },
  template: `
    <div class="card-h">
      <span class="tile t-iris" aria-hidden="true"><app-icon name="chart" /></span>
      <div class="h">
        <h2 class="item" [id]="id">{{ block().title }}</h2>
        <p class="small whose">{{ whose() }}</p>
      </div>
    </div>
    <div class="card-b">
    <table class="hist" [style.--of]="most()">
      <caption class="vh">
        How many ratings of each value were given
      </caption>
      <thead>
        <tr>
          <th scope="col"><span class="vh">Rating</span></th>
          <th scope="col"><span class="vh">Ratings given</span></th>
          <th scope="col"><span class="vh">Share</span></th>
        </tr>
      </thead>
      <tbody>
        @for (row of rows(); track row.value) {
          <tr>
            <th scope="row" class="hist-lab">
              <b>{{ row.value }}</b
              >&ngsp;{{ row.label }}
            </th>
            <td>
              <span class="hist-count">
                <span
                  class="meter count"
                  aria-hidden="true"
                  [style.--n]="row.count"
                  [style.--bar]="'var(--seq-' + row.step + ')'"
                  ><i [class.zero]="row.count === 0"></i
                ></span>
                <b>{{ row.count }}</b>
              </span>
            </td>
            <td class="hist-share">{{ row.share }}</td>
          </tr>
        }
      </tbody>
    </table>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .whose {
      margin-top: 2px;
      color: var(--ink-3);
    }

    .hist-count .meter > i {
      background: var(--bar, var(--iris));
    }

    .hist {
      width: 100%;
      border-collapse: collapse;
    }

    .hist thead th {
      padding: 0;
    }

    .hist tbody tr + tr {
      border-top: var(--border-hair);
    }

    .hist th,
    .hist td {
      height: 36px;
      padding: 0;
      vertical-align: middle;
    }

    .hist thead th {
      height: 0;
    }

    .hist-lab {
      width: 104px;
      padding-right: var(--space-3);
      font: var(--type-dense);
      text-align: left;
      overflow-wrap: anywhere;
    }

    .hist b {
      font: var(--type-figure-sm);
      font-feature-settings: normal;
      font-variant-numeric: tabular-nums;
      color: var(--ink);
    }

    .hist-lab b {
      margin-right: var(--space-2);
    }

    .hist-count {
      display: flex;
      align-items: center;
      gap: var(--space-3);
    }

    .hist-count .meter {
      --meter-h: 12px;
      flex: 1;
    }

    .hist-count b {
      min-width: 1.6em;
      text-align: right;
    }

    .hist-share {
      width: 3.2em;
      padding-left: 6px;
      text-align: right;
      font: var(--type-small);
      color: var(--ink-2);
    }
  `,
})
export class RatingSpreadComponent {
  readonly block = input.required<SpreadBlockView>();
  readonly combined = input.required<CombinedFigures>();

  protected readonly id = uniqueName('spread');

  protected readonly whose = computed(() =>
    spreadSentence(this.combined().overall),
  );

  /** The highest value first, with the label the survey version gives each end of the scale. */
  protected readonly rows = computed(() => {
    const { mainScale } = this.combined();
    return [...this.block().values].reverse().map(({ value, count, shareText }) => ({
      value,
      count,
      share: shareText,
      step: rampStep(value, mainScale.min, mainScale.max),
      label:
        (value === mainScale.max && mainScale.maxLabel) ||
        (value === mainScale.min && mainScale.minLabel) ||
        '',
    }));
  });

  /** The longest bar is the most common value; the others are drawn against it. */
  protected readonly most = computed(() =>
    Math.max(1, ...this.block().values.map((row) => row.count)),
  );
}
