import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type {
  ByCompetencyBlockView,
  CategoryFigures,
  CombinedFigures,
  FigureRowView,
  RatingScale,
} from '@orbit360/contract';
import { IconComponent, uniqueName } from '../../../shared/ui';
import { scaleEnds } from './format-figure';
import { groupText, othersText } from './layout-find';
import { figureNotes, othersKey, othersTogether } from './report-sentences';

/** A figure as the layout sends it, and where its unrounded value stands on the axis. */
interface Plotted {
  readonly text: string;
  readonly value: number;
}

/** The values of a scale that the axis marks: every one, or only its two ends where there are many. */
function marks({ min, max, step }: RatingScale): readonly number[] {
  const count = Math.round((max - min) / step) + 1;
  return count > 11
    ? [min, max]
    : Array.from({ length: count }, (_, index) => min + index * step);
}

/**
 * The `BY_COMPETENCY` block, by category under the standard template (report templates): for each category of the survey version, the others'
 * average beside the self-rating, on the main scale. Each row is a line of a table, so
 * every figure the dot and the ring convey is text in its own cell. A category with no
 * question on the main scale is listed without a figure.
 */
@Component({
  selector: 'app-by-category',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { role: 'region', '[attr.aria-labelledby]': 'id' },
  template: `
    <div class="m card-h">
      <span class="tile t-royal" aria-hidden="true"><app-icon name="chart" /></span>
      <div class="h">
        <h2 class="item" [id]="id">{{ block().title }}</h2>
        @if (together()) {
          <p class="small">{{ together() }}</p>
        }
      </div>
    </div>
    <div class="c card-b">
      <table
        class="plot"
        role="table"
        [style.--lo]="scale().min"
        [style.--hi]="scale().max"
      >
        <caption class="vh">
          The others' average beside the self-rating, by category
        </caption>
        <thead role="rowgroup">
          <tr class="plot-row plot-axis" role="row">
            <th role="columnheader" scope="col" class="plot-lab">
              <span class="vh">Category</span>
            </th>
            <td class="track" aria-hidden="true">
              @for (mark of axis(); track mark) {
                <span [style.--v]="mark">{{ mark }}</span>
              }
            </td>
            <th role="columnheader" scope="col">
              <span class="vh">Others' average</span>
            </th>
            <th role="columnheader" scope="col">
              <span class="vh">Self-rating</span>
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          @for (row of rows(); track row.name) {
            <tr class="plot-row" role="row" [class.no-fig]="!row.others && !row.self">
              <th role="rowheader" scope="row" class="plot-lab">
                {{ row.name }}
                @for (note of row.notes; track note) {
                  <span class="small note">{{ note }}</span>
                }
              </th>
              <td class="track" aria-hidden="true">
                @for (mark of axis(); track mark) {
                  <u [style.--v]="mark"></u>
                }
                @if (row.others && row.self) {
                  <i
                    class="gapline"
                    [style.--a]="row.others.value"
                    [style.--b]="row.self.value"
                  ></i>
                }
                @if (row.self) {
                  <i class="ring" [style.--v]="row.self.value"></i>
                }
                @if (row.others) {
                  <i class="dot" [style.--v]="row.others.value"></i>
                }
              </td>
              <td role="cell" class="plot-val">{{ row.others?.text }}</td>
              <td role="cell" class="plot-self">
                @if (row.self) {
                  <span aria-hidden="true">self </span>{{ row.self.text }}
                }
              </td>
            </tr>
          }
        </tbody>
      </table>
      <ul class="keyline">
        @if (key()) {
          <li aria-hidden="true"><i class="dot"></i>{{ key() }}</li>
        }
        <li aria-hidden="true"><i class="ring"></i>Self</li>
        <li>{{ ends() }}</li>
      </ul>
    </div>
  `,
  styleUrl: './by-category.component.scss',
})
export class ByCategoryComponent {
  readonly block = input.required<ByCompetencyBlockView>();
  readonly combined = input.required<CombinedFigures>();

  protected readonly id = uniqueName('by-category');

  protected readonly scale = computed(() => this.combined().mainScale);
  protected readonly axis = computed(() => marks(this.scale()));
  protected readonly ends = computed(() => scaleEnds(this.scale()));
  protected readonly together = computed(() =>
    othersTogether(this.combined().overall),
  );
  protected readonly key = computed(() => othersKey(this.combined().overall));

  protected readonly rows = computed(() => {
    const sent = new Map(this.block().rows.map((row) => [row.key, row]));
    return this.combined().categories.map((category) => ({
      name: category.category,
      others: othersOf(category, sent.get(category.category)),
      self: selfOf(category, sent.get(category.category)),
      notes:
        category.questionCount === 0
          ? ['Reported question by question, on its own scale.']
          : figureNotes(category, this.combined().overall),
    }));
  });
}

function othersOf(
  category: CategoryFigures,
  row: FigureRowView | undefined,
): Plotted | null {
  const text = othersText(row);
  return category.others && text !== null
    ? { text, value: category.others.average }
    : null;
}

function selfOf(
  category: CategoryFigures,
  row: FigureRowView | undefined,
): Plotted | null {
  const self = category.groups.find(
    (figure) => figure.raterGroupType === 'SELF',
  );
  const text = row ? groupText(row.groups, 'SELF') : null;
  return self?.outcome === 'RELEASED' && text !== null
    ? { text, value: self.average }
    : null;
}
