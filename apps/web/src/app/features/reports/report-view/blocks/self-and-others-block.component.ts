import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type {
  CombinedFigureView,
  GroupFigureView,
  GroupLabels,
  SelfAndOthersBlockView,
} from '@orbit360/contract';
import { IconComponent, uniqueName } from '../../../../shared/ui';
import { BandLabelComponent } from './band-label.component';
import { cellOf, type GroupCell } from './by-rater-group-rows';

/** One item as drawn: self's cell, others' cell, and the gap's label line. */
interface DrawnItem {
  readonly key: string;
  readonly name: string;
  readonly self: GroupCell;
  readonly others: GroupCell;
  readonly gap: string | null;
}

/** Others' figure as a cell: the figure and its band, the not-shown marker, or "No rating". */
function othersCell(figure: CombinedFigureView): GroupCell {
  if (figure.outcome === 'RELEASED') {
    return { kind: 'FIGURE', text: figure.text, band: figure.band };
  }
  return figure.outcome === 'WITHHELD'
    ? { kind: 'NOT_SHOWN' }
    : { kind: 'NO_RATING' };
}

const selfCell = (figure: GroupFigureView): GroupCell =>
  cellOf(figure, 'FIGURES_AND_BANDS');

/**
 * The `SELF_AND_OTHERS` block: each item whose gap
 * between self and others, on the figures as shown, reaches the template's threshold,
 * in its defined order, the self-rating beside others' average, each band in words
 * beside its colour, and the gap as the server words it. Where no item is listed,
 * the server's one sentence stands in place of the table. Nothing here compares.
 */
@Component({
  selector: 'app-self-and-others-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BandLabelComponent, IconComponent],
  host: { class: 'card', role: 'region', '[attr.aria-labelledby]': 'id' },
  template: `
    <div class="card-h">
      <h2 class="item" [id]="id">{{ block().title }}</h2>
    </div>
    <div class="card-b">
      @if (block().note; as note) {
        <p class="small note">{{ note }}</p>
      }
      @if (items().length) {
        <div class="tbl-wrap" tabindex="0" [attr.aria-labelledby]="id">
          <table class="tbl">
            <caption class="vh">
              {{
                block().title
              }}: the self-rating beside
              {{
                othersWord()
              }}
              average, where they differ by the gap or more
            </caption>
            <thead>
              <tr>
                <th scope="col">{{ level() }}</th>
                <th scope="col">{{ selfWord() }}</th>
                <th scope="col">{{ othersHeading() }}</th>
                <th scope="col">Gap</th>
              </tr>
            </thead>
            <tbody>
              @for (item of items(); track item.key) {
                <tr>
                  <th scope="row">{{ item.name }}</th>
                  @for (cell of [item.self, item.others]; track $index) {
                    <td>
                      @switch (cell.kind) {
                        @case ('FIGURE') {
                          <b class="fig">{{ cell.text }}</b>
                          @if (cell.band; as band) {
                            <app-band-label [band]="band" />
                          }
                        }
                        @case ('NOT_SHOWN') {
                          <span class="held"
                            ><app-icon name="withheld" [size]="14" />Not
                            shown</span
                          >
                        }
                        @default {
                          <span class="none">No rating</span>
                        }
                      }
                    </td>
                  }
                  <td class="gap">{{ item.gap ?? '' }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .note {
      margin: 0 0 var(--space-3);
      color: var(--ink-2);
    }

    .tbl-wrap {
      overflow-x: auto;
    }

    .tbl-wrap:focus-visible {
      outline: var(--focus-width) solid var(--focus);
      outline-offset: 2px;
    }

    td {
      vertical-align: top;
    }

    td > * + * {
      margin-left: var(--space-2);
    }

    .fig {
      font-variant-numeric: tabular-nums;
      color: var(--ink);
    }

    .gap {
      min-width: 14rem;
      color: var(--ink-2);
    }

    .held {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      color: var(--ink-2);
    }

    .none {
      color: var(--ink-2);
    }
  `,
})
export class SelfAndOthersBlockComponent {
  readonly block = input.required<SelfAndOthersBlockView>();
  /** The template's group labels; `null` for the product's names. */
  readonly labels = input<GroupLabels | null>(null);

  protected readonly id = uniqueName('self-others');

  protected readonly level = computed(() =>
    this.block().level === 'QUESTION' ? 'Question' : 'Competency',
  );
  protected readonly selfWord = computed(
    () =>
      this.labels()?.groups.find((g) => g.raterGroupType === 'SELF')?.label ??
      'Self',
  );
  protected readonly othersWord = computed(() => {
    const others = this.labels()?.others;
    return others ? `${others}’` : 'others’';
  });
  protected readonly othersHeading = computed(
    () => this.labels()?.others ?? 'Others',
  );

  protected readonly items = computed((): readonly DrawnItem[] =>
    this.block().items.map((item) => ({
      key: `${item.itemKind}/${item.key}`,
      name: item.name,
      self: selfCell(item.self),
      others: othersCell(item.others),
      gap: item.gap?.line ?? null,
    })),
  );
}
