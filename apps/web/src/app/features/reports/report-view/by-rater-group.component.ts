import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type {
  ByRaterGroupBlockView,
  CombinedFigures,
  FigureRowView,
  FigureSet,
  GroupFigure,
  RateeReportDetail,
  ReportGroup,
  WithheldMarker,
} from '@orbit360/contract';
import { IconComponent, uniqueName } from '../../../shared/ui';
import { groupText } from './layout-find';
import { coverageNote, responded, splitByGroup } from './report-sentences';
import { noResponse } from './stand-ins/anonymity-words';
import { NotShownComponent } from './stand-ins/not-shown.component';

/** One rater group's column: its name, who responded, and what stands for the whole column where nothing can be shown in it. */
interface Column {
  readonly type: ReportGroup['raterGroupType'];
  readonly name: string;
  readonly detail: string;
  /** The group is not shown at all: the notice takes the whole column. */
  readonly notShown: WithheldMarker | null;
  /** An identified group without a response: the sentence takes the whole column. */
  readonly noResponse: string;
}

type Cell =
  | {
      readonly kind: 'FIGURE';
      readonly text: string;
      readonly value: number;
      readonly note: string;
    }
  | { readonly kind: 'NOT_SHOWN'; readonly marker: WithheldMarker }
  | { readonly kind: 'NO_ANSWER' };

interface Row {
  readonly label: string;
  readonly total: boolean;
  readonly cells: readonly Cell[];
}

function column(group: ReportGroup): Column {
  const { name, detail } = responded(group);
  return {
    type: group.raterGroupType,
    name,
    detail,
    notShown: group.outcome === 'WITHHELD' ? group : null,
    noResponse:
      group.outcome === 'NO_RESPONSE' ? noResponse(group.raterGroupType) : '',
  };
}

/** One group's cell: the figure as the layout's row sends it, drawn at its unrounded value. */
function cell(figure: GroupFigure, sent: FigureRowView, questionCount: number): Cell {
  const text = groupText(sent.groups, figure.raterGroupType);
  if (figure.outcome === 'RELEASED' && text !== null) {
    return {
      kind: 'FIGURE',
      text,
      value: figure.average,
      note: coverageNote(figure, questionCount),
    };
  }
  return figure.outcome === 'WITHHELD'
    ? { kind: 'NOT_SHOWN', marker: figure }
    : { kind: 'NO_ANSWER' };
}

function row(sent: FigureRowView, set: FigureSet, total = false): Row {
  return {
    label: sent.name,
    total,
    cells: set.groups.map((figure) => cell(figure, sent, set.questionCount)),
  };
}

/**
 * The `BY_RATER_GROUP` block at the level of competencies, categories under the
 * standard template, every figure the text of the
 * layout's rows and its last row the block's `total`: one column for each group the cycle uses, in the fixed
 * order, one row for each category and a last row for all questions together. A group
 * that is not shown has the not-shown notice in its own column, spanning the rows; a
 * group the cycle does not use has no column. In a narrow frame each category becomes
 * a block with a line for each group, after the notice.
 */
@Component({
  selector: 'app-by-rater-group',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, NotShownComponent],
  host: { role: 'region', '[attr.aria-labelledby]': 'id' },
  template: `
    <div class="m card-h">
      <span class="tile t-iris" aria-hidden="true"><app-icon name="people" /></span>
      <div class="h">
        <h2 class="item" [id]="id">{{ block().title }}</h2>
        <p class="small">{{ note() }}</p>
      </div>
    </div>
    <div class="c card-b mx-wrap">
      <table class="mx" role="table">
        <caption class="vh">
          Average rating by category and rater group
        </caption>
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">
              <span class="vh">Category</span>
            </th>
            @for (column of columns(); track column.type) {
              <th
                role="columnheader"
                scope="col"
                class="mx-h"
                [class.wide]="column.notShown"
              >
                <b>{{ column.name }}</b>
                <span class="vh">: </span
                ><!-- A group with nothing to show says why once, in its column below. --><span
                  [class.vh]="column.notShown || column.noResponse"
                  >{{ column.detail }}</span
                >
              </th>
            }
          </tr>
        </thead>
        <tbody role="rowgroup">
          @for (row of rows(); track row.label; let first = $first) {
            <tr role="row" [class.total]="row.total">
              <th role="rowheader" scope="row" class="mx-name">
                {{ row.label }}
              </th>
              @for (column of columns(); track column.type; let g = $index) {
                @if (column.notShown || column.noResponse) {
                  @if (first) {
                    <td
                      role="cell"
                      class="mx-whole"
                      [attr.rowspan]="rows().length"
                    >
                      <span class="lab">{{ column.name }}</span>
                      @if (column.notShown; as marker) {
                        <app-not-shown [marker]="marker" />
                      } @else {
                        <p class="none">{{ column.noResponse }}</p>
                      }
                    </td>
                  }
                } @else {
                  @let cell = row.cells[g];
                  <td role="cell" class="mx-cell">
                    <span class="lab">{{ column.name }}</span>
                    @switch (cell.kind) {
                      @case ('FIGURE') {
                        <b class="fig">{{ cell.text }}</b>
                        <span
                          class="meter score"
                          [class.self]="column.type === 'SELF'"
                          [attr.data-group]="column.type"
                          aria-hidden="true"
                          [style.--s]="cell.value"
                          [style.--lo]="scale().min"
                          [style.--hi]="scale().max"
                          ><i></i
                        ></span>
                        @if (cell.note) {
                          <p class="small covers">{{ cell.note }}</p>
                        }
                      }
                      @case ('NOT_SHOWN') {
                        <app-not-shown class="within" [marker]="cell.marker" />
                      }
                      @default {
                        <span class="none">No answer</span>
                      }
                    }
                  </td>
                }
              }
            </tr>
          }
        </tbody>
      </table>
      <ul class="keyline">
        <li aria-hidden="true"><i class="bar-other"></i>Rated by others</li>
        <li aria-hidden="true"><i class="bar-self"></i>Self-rating</li>
        <li>Bars run from {{ scale().min }} to {{ scale().max }}.</li>
      </ul>
    </div>
  `,
  styleUrl: './by-rater-group.component.scss',
})
export class ByRaterGroupComponent {
  readonly block = input.required<ByRaterGroupBlockView>();
  readonly report = input.required<RateeReportDetail>();
  readonly combined = input.required<CombinedFigures>();

  protected readonly id = uniqueName('by-rater-group');

  protected readonly scale = computed(() => this.combined().mainScale);
  protected readonly columns = computed(() => this.report().groups.map(column));

  /** The categories that have a figure on the main scale, then all questions together. */
  protected readonly rows = computed(() => {
    const { categories, overall } = this.combined();
    const { rows, total } = this.block();
    const sent = new Map(rows.map((entry) => [entry.key, entry]));
    return [
      ...categories.flatMap((category) => {
        const entry = sent.get(category.category);
        return category.questionCount > 0 && entry ? [row(entry, category)] : [];
      }),
      row(total, overall, true),
    ];
  });

  protected readonly note = computed(() =>
    splitByGroup(this.rows().length - 1),
  );
}
