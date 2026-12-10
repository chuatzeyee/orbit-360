import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  type ActiveCycleHome,
  type DirectoryPersonRef,
  orgUnitShort,
} from '@orbit360/contract';
import {
  AvatarComponent,
  IconComponent,
  TableFootComponent,
  TooltipDirective,
} from '../../../shared/ui';
import { NONE } from '../users/people-words';
import { NOT_STARTED } from './dashboard-words';
import { mailLink } from './mail-link';
import { seeNotStarted } from './next-actions';

/**
 * The people who owe feedback and have saved nothing, most assignments first: the six the
 * server sends, each with a link that opens the administrator's own mail program. The link holds the person's address and the cycle's name
 * and nothing about whom they are asked to review. The product sends nothing.
 */
@Component({
  selector: 'app-not-started-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    AvatarComponent,
    IconComponent,
    TableFootComponent,
    TooltipDirective,
  ],
  template: `
    @if (view().notStarted.length > 0) {
      <div class="tbl-wrap flush">
        <table class="tbl">
          <caption class="vh">
            {{
              words.caption
            }}
          </caption>
          <thead>
            <tr>
              <th scope="col">{{ words.columns.name }}</th>
              <th scope="col" class="col-3">{{ words.columns.division }}</th>
              <th scope="col" class="col-2">{{ words.columns.manager }}</th>
              <th scope="col" class="r">{{ words.columns.surveys }}</th>
              <th scope="col">
                <span class="vh">{{ words.columns.write }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            @for (row of view().notStarted; track row.rater.id) {
              <tr>
                <th scope="row" class="name">
                  <span class="person">
                    <app-avatar [name]="row.rater.displayName" />
                    <span>
                      <b class="nm">{{ row.rater.displayName }}</b>
                      <span class="sub">{{ divisionOf(row.rater) }}</span>
                    </span>
                  </span>
                </th>
                <td class="col-3">{{ divisionOf(row.rater) }}</td>
                <td class="col-2 soft">
                  {{ row.manager?.displayName ?? none.manager }}
                  @if (row.manager && !row.manager.isActive) {
                    ({{ none.deactivated }})
                  }
                </td>
                <td class="r strong">{{ row.notStartedCount }}</td>
                <td class="r act">
                  <a
                    class="icon-btn bordered"
                    [href]="mailTo(row.email)"
                    [appTooltip]="words.email + ' ' + row.rater.displayName"
                    ><app-icon name="mail" [size]="18" /><span class="vh"
                      >{{ words.email }} {{ row.rater.displayName }}</span
                    ></a
                  >
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      <app-table-foot
        [shown]="view().notStarted.length"
        [total]="view().owingNotStartedCount"
        [order]="words.order"
      >
        @if (seeAll(); as action) {
          <a
            class="link"
            [routerLink]="action.link"
            [queryParams]="action.query"
            >{{ action.label }}</a
          >
        }
      </app-table-foot>
    } @else {
      <p class="all-started">
        <span class="tile sm t-emerald"
          ><app-icon name="submitted" [size]="16"
        /></span>
        {{ view().owingCount > 0 ? words.everyoneStarted : words.nobodyOwes }}
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .tbl tr > :first-child {
      padding-left: var(--card-pad);
    }

    .tbl tr > :last-child {
      padding-right: var(--card-pad);
    }

    .person {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      min-width: 0;
    }

    .nm {
      display: block;
      font-weight: 620;
      color: var(--ink);
    }

    .person .sub {
      font: var(--type-xs);
      font-weight: 400;
    }

    .act {
      width: 60px;
    }

    /* A phone: the count's heading breaks onto lines over its narrow column, so the
       table fits its card and the e-mail button keeps the card's margin. */
    @container (max-width: 439px) {
      .tbl thead th.r {
        width: 7rem;
        white-space: normal;
      }

      .act {
        width: auto;
      }
    }

    app-table-foot {
      display: block;
      padding: var(--space-3) var(--card-pad) 0;
      border-top: var(--border-hair);
    }

    .all-started {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: 0 var(--card-pad);
      color: var(--ink-2);
    }
  `,
})
export class NotStartedTableComponent {
  readonly view = input.required<ActiveCycleHome>();

  protected readonly words = NOT_STARTED;
  protected readonly none = NONE;
  protected readonly seeAll = computed(() => seeNotStarted(this.view()));

  /** The Division alone, as written wherever a person is named. */
  protected divisionOf(person: DirectoryPersonRef): string {
    return person.division ? orgUnitShort(person.division) : this.none.value;
  }

  protected mailTo(address: string): string {
    return mailLink(address, this.view().cycle.name);
  }
}
