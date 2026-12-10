import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type {
  ActiveCycleHome,
  CompletionFigures,
  RaterGroupType,
} from '@orbit360/contract';
import { GroupChipComponent, type Group } from '../../../shared/ui';
import { RATER_GROUP_WORD, outOf } from '../users/stand-ins';
import { BY_GROUP } from './dashboard-words';

/** The Orbit's name for each rater group: its hue, glyph and chip. */
export const GROUP_OF: Readonly<Record<RaterGroupType, Group>> = {
  SELF: 'self',
  MANAGER: 'manager',
  PEER: 'peer',
  DIRECT_REPORT: 'report',
};

/** One line of the table: a rater group, or all responses together. */
interface Line {
  readonly name: string;
  readonly group: Group | null;
  readonly figures: CompletionFigures;
  /** The share in progress, for the hatched part of the bar: a drawing, not a figure. */
  readonly partShare: number;
  readonly barLabel: string;
}

function line(
  name: string,
  figures: CompletionFigures,
  group: Group | null = null,
): Line {
  const { totalCount, submittedCount, inProgressCount } = figures;
  return {
    name,
    group,
    figures,
    partShare: totalCount > 0 ? (inProgressCount / totalCount) * 100 : 0,
    barLabel: BY_GROUP.bar(name, submittedCount, inProgressCount, totalCount),
  };
}

/**
 * Outstanding responses by rater group: one row for each
 * group the cycle uses, in the order the server sends them, and all responses last.
 * The percentage is shown as sent; nothing is added up or rounded here. Each bar has
 * its figures in the cells beside it and in its own text alternative, and its three
 * parts are filled, hatched and plain, named in the key.
 */
@Component({
  selector: 'app-rater-group-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tbl-wrap flush">
      <table class="tbl">
        <caption class="vh">
          {{
            words.heading
          }}
        </caption>
        <thead>
          <tr>
            <th scope="col">{{ words.columns.group }}</th>
            <th scope="col" class="r col-3">{{ words.columns.submitted }}</th>
            <th scope="col" class="r col-2">{{ words.columns.inProgress }}</th>
            <th scope="col" class="r col-2">{{ words.columns.notStarted }}</th>
            <th scope="col" class="r">{{ words.columns.outstanding }}</th>
            <th scope="col" class="r">{{ words.columns.complete }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of groups(); track row.name) {
            <tr>
              <th scope="row" class="name">
                @if (row.group; as group) {
                  <app-group-chip [group]="group" />
                } @else {
                  {{ row.name }}
                }
              </th>
              <ng-container
                [ngTemplateOutlet]="cells"
                [ngTemplateOutletContext]="{ $implicit: row }"
              />
            </tr>
          }
        </tbody>
        <tfoot>
          <tr>
            <!-- A cell, as the accepted design has it: the shared table gives the foot its weight. -->
            <td>{{ words.all }}</td>
            <ng-container
              [ngTemplateOutlet]="cells"
              [ngTemplateOutletContext]="{ $implicit: all() }"
            />
          </tr>
        </tfoot>
      </table>
    </div>
    <ul class="key" aria-hidden="true">
      <li><i class="done"></i>{{ words.key.submitted }}</li>
      <li><i class="part"></i>{{ words.key.inProgress }}</li>
      <li><i class="none"></i>{{ words.key.notStarted }}</li>
    </ul>

    <ng-template #cells let-row>
      <td class="r soft col-3">{{ submitted(row.figures) }}</td>
      <td class="r soft col-2">{{ row.figures.inProgressCount }}</td>
      <td class="r soft col-2">{{ row.figures.notStartedCount }}</td>
      <td class="r strong">{{ row.figures.outstandingCount }}</td>
      <td class="r bar-cell">
        @if (row.figures.percentComplete !== null) {
          <span class="done-cell">
            <span
              class="meter"
              role="img"
              [attr.aria-label]="row.barLabel"
              [style.--v]="row.figures.percentComplete"
              [style.--v2]="row.partShare"
              [style.--bc]="row.group ? 'var(--group-' + row.group + ')' : null"
              ><i></i><i class="part"></i></span
            ><span class="pct">{{ row.figures.percentComplete }}%</span>
          </span>
        }
      </td>
    </ng-template>
  `,
  styleUrl: './key.scss',
  styles: `
    :host {
      display: block;
    }

    .tbl-wrap {
      margin-top: var(--space-2);
    }

    .tbl tfoot td {
      height: 52px;
      border-top: var(--border-hair);
      background: var(--paper-sunk);
    }

    .tbl tr > :first-child {
      padding-left: var(--card-pad);
    }

    .tbl tr > :last-child {
      padding-right: var(--card-pad);
    }


    .done-cell {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: var(--space-3);
    }

    .tbl thead th {
      white-space: normal;
    }

    .tbl td,
    .tbl tbody th {
      padding-right: var(--space-3);
    }

    .tbl .done-cell .meter {
      width: 64px;
      margin-right: 0;
    }

    .pct {
      min-width: 3.2em;
      font: var(--type-figure-sm);
      font-variant-numeric: var(--numerals);
      color: var(--ink);
    }

    .key {
      padding: var(--space-4) var(--card-pad) 0;
      border-top: var(--border-hair);
    }

    @container (max-width: 440px) {
      .done-cell .meter {
        display: none;
      }

    }
  `,
  imports: [NgTemplateOutlet, GroupChipComponent],
})
export class RaterGroupTableComponent {
  readonly view = input.required<ActiveCycleHome>();

  protected readonly words = BY_GROUP;
  protected readonly groups = computed(() =>
    this.view().byRaterGroup.map((group) =>
      line(
        RATER_GROUP_WORD[group.raterGroupType],
        group,
        GROUP_OF[group.raterGroupType],
      ),
    ),
  );
  protected readonly all = computed(() =>
    line(BY_GROUP.all, this.view().completion),
  );

  protected submitted({
    submittedCount,
    totalCount,
  }: CompletionFigures): string {
    return outOf(submittedCount, totalCount);
  }
}
