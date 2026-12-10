import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { ByRaterGroupBlockView, GroupLabels } from '@orbit360/contract';
import { IconComponent, uniqueName } from '../../../../shared/ui';
import { BandLabelComponent } from './band-label.component';
import { columnsOf, LEVEL_WORDS, rowsOf } from './by-rater-group-rows';

/**
 * The `BY_RATER_GROUP` block under a template of its own (report templates): competencies; each map, then its competencies; or each competency,
 * then its questions; then all questions together. A column for each group, in the
 * order sent, under the template's labels. A group that is not shown
 * keeps its column, the not-shown marker in every row. Each cell is the figure, its
 * band in words and colour, or both, as the block is set; "No rating" where an
 * identified group gave none. Every figure is the text sent; nothing is rounded.
 */
@Component({
  selector: 'app-by-rater-group-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BandLabelComponent, IconComponent],
  host: { class: 'card', role: 'region', '[attr.aria-labelledby]': 'id' },
  template: `
    <div class="card-h">
      <span class="tile t-iris" aria-hidden="true"><app-icon name="people" /></span>
      <div class="h">
        <h2 class="item" [id]="id">{{ block().title }}</h2>
      </div>
    </div>
    <div class="card-b">
      <div class="scroll" tabindex="0" role="group" [attr.aria-labelledby]="id">
        <table class="grid">
          <caption class="vh">{{ caption() }}</caption>
          <thead>
            <tr>
              <th scope="col" class="name">{{ words().column }}</th>
              @for (column of columns(); track column.type) {
                <th scope="col" class="group">
                  <b>{{ column.label }}</b>
                  @if (column.notShown) {
                    <span class="vh">: not shown</span>
                  }
                </th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track row.key) {
              <tr [attr.data-depth]="row.depth" [class.total]="row.total">
                <th scope="row" class="name">
                  @if (row.under) {
                    <span class="vh">{{ row.under }}: </span>
                  }
                  {{ row.name }}
                </th>
                @for (cell of row.cells; track $index) {
                  <td>
                    @switch (cell.kind) {
                      @case ('FIGURE') {
                        @if (cell.text) {
                          <b class="fig">{{ cell.text }}</b>
                        }
                        @if (cell.band; as band) {
                          <app-band-label [band]="band" />
                        }
                      }
                      @case ('NOT_SHOWN') {
                        <span class="held"
                          ><app-icon name="withheld" [size]="14" />Not shown</span
                        >
                      }
                      @default {
                        <span class="none">No rating</span>
                      }
                    }
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
  styleUrl: './by-rater-group-block.component.scss',
})
export class ByRaterGroupBlockComponent {
  readonly block = input.required<ByRaterGroupBlockView>();
  /** The template's labels of the groups; `null` for the product's names. */
  readonly labels = input.required<GroupLabels | null>();

  protected readonly id = uniqueName('by-rater-group-block');

  protected readonly words = computed(() => LEVEL_WORDS[this.block().level]);
  protected readonly caption = computed(
    () => `${this.block().title ?? 'By rater group'}: ${this.words().caption}`,
  );
  protected readonly columns = computed(() =>
    columnsOf(this.block(), this.labels()),
  );
  protected readonly rows = computed(() =>
    rowsOf(this.block(), this.columns()),
  );
}
