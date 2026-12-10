import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import type {
  AdminHome,
  CycleId,
  CycleSummary,
  HomeCycleChoice,
} from '@orbit360/contract';
import { catchError, map, of } from 'rxjs';
import { IconComponent, StatusComponent, uniqueName } from '../../../shared/ui';
import { dateRange, timeLeft } from '../cycles/cycle/cycle-glance';
import { CyclesApi } from '../cycles/cycles.api';
import { CYCLE_STATUS_WORD } from '../users/stand-ins';
import { CYCLES, cycleCounts } from './dashboard-words';
import { PAGE_BUILT } from './next-actions';
import { CYCLE_KIND } from './switch-cycle.component';

/** As many cycles as the card shows; the rest are on the cycles list. */
const SHOWN = 8;
/** The newest cycles read for their dates and progress: enough to cover those shown. */
const READ = 50;

interface Row {
  readonly choice: HomeCycleChoice;
  readonly current: boolean;
  /** The dates, and how the end date stands; empty where the cycle was not read. */
  readonly when: string;
  readonly left: string;
  /** Submitted against all assignments; null for none, or where the cycle was not read. */
  readonly progress: { readonly share: number; readonly words: string } | null;
}

/**
 * The cycles at a glance: a chip for each
 * state that has cycles, then a row for each cycle that is not archived, in the
 * server's order, with its state, its name, its dates and its responses in. The dates
 * and the progress come from the cycle list; where it
 * cannot be read a row shows the state and the name alone. Each row leads to the
 * cycle's own page.
 */
@Component({
  selector: 'app-cycles-glance',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent, StatusComponent],
  host: {
    class: 'card',
    role: 'region',
    '[attr.aria-labelledby]': 'headingId',
  },
  template: `
    <div class="card-h">
      <span class="tile t-amber"><app-icon name="cycle" /></span>
      <div class="h">
        <h2 class="item" [id]="headingId">{{ words.heading }}</h2>
        @if (counts().length > 0) {
          <ul class="counts" [attr.aria-label]="words.counts">
            @for (count of counts(); track count.status) {
              <li [class]="'c-' + kinds[count.status]">{{ count.label }}</li>
            }
          </ul>
        }
      </div>
      <div class="acts">
        @if (built.ALL_CYCLES) {
          <a class="link all" routerLink="/admin/cycles">{{ words.all }}</a>
        }
        @if (built.CREATE_CYCLE) {
          <a class="btn secondary sm" routerLink="/admin/cycles/new"
            ><app-icon name="add" [size]="16" />{{ words.create }}</a
          >
        }
      </div>
    </div>
    <ul class="rows">
      @for (row of rows(); track row.choice.id) {
        <li>
          <a
            class="cy"
            [class.current]="row.current"
            [routerLink]="['/admin/cycles', row.choice.id]"
          >
            <span class="main">
              <span class="line">
                <app-status [kind]="kinds[row.choice.status]">{{
                  statusOf[row.choice.status].word
                }}</app-status>
                @if (row.current) {
                  <span class="here">{{ words.shownAbove }}</span>
                }
              </span>
              <b class="name">{{ row.choice.name }}</b>
              @if (row.when) {
                <span class="when"
                  ><app-icon name="date-range" [size]="14" />{{ row.when }}
                  @if (row.left) {
                    <span class="left">{{ row.left }}</span>
                  }
                </span>
              }
            </span>
            @if (row.progress; as progress) {
              <span class="prog">
                <span class="bar" aria-hidden="true"
                  ><i [style.width.%]="progress.share"></i
                ></span>
                <span class="fig">{{ progress.words }}</span>
              </span>
            }
            <app-icon class="go" name="chevron-right" [size]="18" />
          </a>
        </li>
      }
    </ul>
  `,
  styles: `
    .card-h {
      padding-bottom: var(--space-4);
    }

    .counts {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 6px;
      list-style: none;
      padding: 0;
    }

    .counts li {
      padding: 2px 8px;
      border-radius: var(--radius-round);
      background: var(--paper-sunk-2);
      color: var(--ink-2);
      font: var(--type-xs);
      font-variant-numeric: var(--numerals);
    }

    .counts .c-active {
      background: var(--royal-wash);
      color: var(--royal-deep);
    }

    .acts {
      display: flex;
      align-items: center;
      gap: var(--space-4);
    }

    .rows {
      list-style: none;
      margin: 0;
      padding: 0 0 var(--space-2);
      border-top: var(--border-hair);
    }

    .rows li + li {
      border-top: var(--border-hair);
    }

    .cy {
      display: flex;
      align-items: center;
      gap: var(--space-5);
      padding: var(--space-4) var(--card-pad);
      color: var(--ink);
      text-decoration: none;
      transition: background-color var(--motion-open) var(--ease);
    }

    .cy:hover {
      background: var(--paper-sunk);
    }

    .cy.current {
      box-shadow: inset 3px 0 0 var(--royal);
    }

    .main {
      flex: 1;
      display: grid;
      gap: 4px;
      min-width: 0;
    }

    .line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }

    .here {
      font: var(--type-xs);
      font-weight: 600;
      color: var(--royal-deep);
    }

    .name {
      font-weight: 640;
      overflow-wrap: anywhere;
    }

    .when .left {
      padding-inline-start: 6px;
      border-inline-start: 1px solid var(--rule);
    }
    .when {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      font: var(--type-small);
      color: var(--ink-2);
    }

    .when app-icon {
      color: var(--ink-3);
    }

    .prog {
      display: grid;
      gap: 6px;
      width: 180px;
      flex: none;
    }

    .bar {
      display: block;
      height: 6px;
      border-radius: var(--radius-round);
      background: var(--paper-sunk-2);
      overflow: hidden;
    }

    .bar i {
      display: block;
      height: 100%;
      border-radius: inherit;
      background: var(--royal);
    }

    .fig {
      font: var(--type-small);
      color: var(--ink-2);
      font-variant-numeric: var(--numerals);
    }

    .go {
      flex: none;
      color: var(--ink-3);
    }

    @media (max-width: 640px) {
      .acts {
        flex: 1 1 100%;
        justify-content: space-between;
      }

      .cy {
        flex-wrap: wrap;
        row-gap: var(--space-3);
        column-gap: var(--space-3);
        position: relative;
        padding-right: calc(var(--card-pad) + 24px);
      }

      .prog {
        order: 3;
        display: flex;
        align-items: center;
        gap: var(--space-3);
        width: 100%;
      }

      .bar {
        flex: 1;
      }

      .go {
        position: absolute;
        right: var(--card-pad);
        top: 50%;
        transform: translateY(-50%);
      }
    }
  `,
})
export class CyclesGlanceComponent {
  readonly home = input.required<AdminHome>();

  private readonly api = inject(CyclesApi);

  protected readonly words = CYCLES;
  protected readonly built = PAGE_BUILT;
  protected readonly kinds = CYCLE_KIND;
  protected readonly statusOf = CYCLE_STATUS_WORD;
  protected readonly headingId = uniqueName('cycles');

  /** The newest cycles as the list gives them, by identifier; none where they cannot be read. */
  private readonly summaries = toSignal(
    this.api.list({ page: 1, pageSize: READ }).pipe(
      map(
        (page) =>
          new Map<CycleId, CycleSummary>(
            page.items.map((item) => [item.id, item]),
          ),
      ),
      catchError(() => of(new Map<CycleId, CycleSummary>())),
    ),
    { initialValue: new Map<CycleId, CycleSummary>() },
  );

  protected readonly rows = computed((): readonly Row[] => {
    const home = this.home();
    const read = this.summaries();
    return home.cycleChoices.slice(0, SHOWN).map((choice) => {
      const summary = read.get(choice.id);
      return {
        choice,
        current: choice.id === home.view?.cycle.id,
        when: summary ? dateRange(summary) : '',
        left: summary ? timeLeft(summary) : '',
        progress:
          summary && summary.assignmentCount > 0
            ? {
                share:
                  (summary.submittedAssignmentCount / summary.assignmentCount) *
                  100,
                words: CYCLES.progress(
                  summary.submittedAssignmentCount,
                  summary.assignmentCount,
                ),
              }
            : null,
      };
    });
  });
  protected readonly counts = computed(() => {
    const { draftCount, activeCount, closedCount, archivedCount } =
      this.home().cycleCounts;
    return cycleCounts(draftCount, activeCount, closedCount, archivedCount);
  });
}
