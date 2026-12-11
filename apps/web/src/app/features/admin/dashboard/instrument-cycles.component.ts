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
import { TickStripComponent, uniqueName } from '../../../shared/ui';
import { dateRange, timeLeft } from '../cycles/cycle/cycle-glance';
import { CyclesApi } from '../cycles/cycles.api';
import { CYCLE_STATUS_WORD, outOf } from '../users/stand-ins';
import { CYCLES, cycleCounts } from './dashboard-words';
import { CYCLE_ROWS } from './instrument-words';
import { PAGE_BUILT } from './next-actions';

/** As many cycles as the panel shows; the rest are on the cycles list. */
const SHOWN = 8;
/** The newest cycles read for their dates and progress. */
const READ = 50;
/** The most ticks a progress strip draws: 30 ticks and their gaps are 148 pixels. */
const PROGRESS_TICKS = 30;

/** The tone of a state's word, as the design's ".state" has them. */
const STATE_TONE: Readonly<Record<HomeCycleChoice['status'], string>> = {
  ACTIVE: 'on',
  DRAFT: 'mute',
  CLOSED: 'due',
};

interface Row {
  readonly choice: HomeCycleChoice;
  readonly current: boolean;
  readonly state: string;
  readonly tone: string;
  /** The dates and how the end date stands; empty where the cycle was not read. */
  readonly dates: string;
  /** Forms in against all; null for none, or where the cycle was not read. */
  readonly forms: {
    readonly n: number;
    readonly on: number;
    readonly words: string;
    readonly label: string;
  } | null;
}

function row(
  choice: HomeCycleChoice,
  current: boolean,
  summary: CycleSummary | undefined,
): Row {
  const left = summary ? timeLeft(summary) : '';
  const forms =
    summary && summary.assignmentCount > 0
      ? {
          n: summary.assignmentCount,
          on: summary.submittedAssignmentCount,
          words: outOf(
            summary.submittedAssignmentCount,
            summary.assignmentCount,
          ),
          label: CYCLE_ROWS.progress(
            summary.submittedAssignmentCount,
            summary.assignmentCount,
          ),
        }
      : null;
  return {
    choice,
    current,
    state: CYCLE_STATUS_WORD[choice.status].word,
    tone: STATE_TONE[choice.status],
    dates: summary
      ? left
        ? `${dateRange(summary)}, ${left.toLowerCase()}`
        : dateRange(summary)
      : '',
    forms,
  };
}

/**
 * The cycles panel of the Instrument dashboard: a
 * plain table of the cycles that are not archived, in the server's order, each with
 * its state, its dates and its forms in as a tick strip, and the counts by state on
 * one line. The dates and the forms come from the cycle list; where it
 * cannot be read a row shows the state and the name
 * alone. Each name leads to the cycle's own page.
 */
@Component({
  selector: 'app-instrument-cycles',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TickStripComponent],
  template: `
    <section class="panel" role="region" [attr.aria-labelledby]="headingId">
      <header>
        <div>
          <h2 [id]="headingId">{{ words.heading }}</h2>
          @if (counts()) {
            <p>{{ counts() }}</p>
          }
        </div>
        <span class="acts">
          @if (built.ALL_CYCLES) {
            <a routerLink="/admin/cycles">{{ words.all }}</a>
          }
          @if (built.CREATE_CYCLE) {
            <a class="btn secondary sm" routerLink="/admin/cycles/new">{{
              words.create
            }}</a>
          }
        </span>
      </header>
      <div class="scroll">
        <table class="itbl">
          <thead>
            <tr>
              <th scope="col">{{ columns.cycle }}</th>
              <th scope="col">{{ columns.state }}</th>
              <th scope="col">{{ columns.dates }}</th>
              <th scope="col" class="num">{{ columns.forms }}</th>
              <th scope="col">{{ columns.progress }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track row.choice.id) {
              <tr [class.current]="row.current">
                <td>
                  <a
                    class="name"
                    [routerLink]="['/admin/cycles', row.choice.id]"
                    >{{ row.choice.name }}</a
                  >
                  @if (row.current) {
                    <span class="sub">{{ shownAbove }}</span>
                  }
                </td>
                <td>
                  <span [class]="'cy-state ' + row.tone">{{ row.state }}</span>
                </td>
                <td>{{ row.dates }}</td>
                <td class="num">{{ row.forms?.words }}</td>
                <td>
                  @if (row.forms; as forms) {
                    <app-tick-strip
                      [n]="forms.n"
                      [on]="forms.on"
                      [label]="forms.label"
                      [most]="progressTicks"
                    />
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
  styles: `
    @use '../../../shared/ui/instrument/instrument';

    :host {
      display: contents;
    }

    .acts {
      display: inline-flex;
      align-items: center;
      gap: var(--space-4);
    }

    // A cycle with many forms is wider than a phone: the table scrolls within the panel.
    .scroll {
      min-width: 0;
      overflow-x: auto;
    }

    .name {
      color: var(--ink);
      font-weight: 500;
      text-decoration: none;
    }

    .name:hover {
      text-decoration: underline;
    }

    // Named apart from the shared .state pill: the design's state is a coloured word.
    .cy-state {
      font: var(--type-small);
      white-space: nowrap;
    }

    .cy-state.on {
      color: var(--royal-deep);
    }

    .cy-state.due {
      color: var(--amber-deep);
    }

    .cy-state.mute {
      color: var(--ink-3);
    }

    .itbl th {
      background: none;
    }

    .itbl td {
      font-variant-numeric: var(--numerals);
    }

    // On a phone each cycle is a card of its own: name and state, the dates under
    // them, the forms and their strip last. Nothing scrolls sideways.
    @media (max-width: 720px) {
      .itbl,
      .itbl tbody,
      .itbl td {
        display: block;
      }

      .itbl thead {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
      }

      .itbl tr {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: center;
        gap: var(--space-1) var(--space-3);
        padding: var(--space-3) 0;
        border-top: var(--border-hair);
      }

      .itbl td {
        min-width: 0;
        padding: 0;
        border: 0;
        text-align: left;
      }

      .itbl td:nth-child(3) {
        grid-column: 1 / -1;
        color: var(--ink-2);
        font: var(--type-small);
      }

      .itbl td:empty {
        display: none;
      }

      .name {
        display: inline-flex;
        align-items: center;
        min-height: var(--target-min);
      }

      .acts {
        gap: var(--space-2);
      }
    }
  `,
})
export class InstrumentCyclesComponent {
  readonly home = input.required<AdminHome>();

  private readonly api = inject(CyclesApi);

  protected readonly words = CYCLES;
  protected readonly columns = CYCLE_ROWS.columns;
  protected readonly shownAbove = CYCLE_ROWS.shownAbove;
  protected readonly built = PAGE_BUILT;
  protected readonly headingId = uniqueName('cycles');
  /** At most this many ticks per progress strip, so that the column stays narrow. */
  protected readonly progressTicks = PROGRESS_TICKS;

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
    return home.cycleChoices
      .slice(0, SHOWN)
      .map((choice) =>
        row(choice, choice.id === home.view?.cycle.id, read.get(choice.id)),
      );
  });
  protected readonly counts = computed(() => {
    const { draftCount, activeCount, closedCount, archivedCount } =
      this.home().cycleCounts;
    return CYCLE_ROWS.counts(
      cycleCounts(draftCount, activeCount, closedCount, archivedCount).map(
        (chip) => chip.label,
      ),
    );
  });
}
