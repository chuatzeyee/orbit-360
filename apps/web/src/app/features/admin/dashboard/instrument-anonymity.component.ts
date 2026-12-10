import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type {
  ActiveCycleHome,
  ReportAtRiskSummary,
  ReportGroupAtRisk,
} from '@orbit360/contract';
import {
  AvatarComponent,
  TickStripComponent,
  type TickTone,
  uniqueName,
} from '../../../shared/ui';
import { RATER_GROUP_WORD } from '../users/stand-ins';
import { AT_RISK } from './dashboard-words';
import { ANONYMITY } from './instrument-words';
import { GROUP_OF } from './rater-group-table.component';
import { riskWords } from './reports-at-risk.component';

/** One group of a ratee as a strip: a tick for each of the minimum, filled when in. */
interface GroupStrip {
  readonly tone: TickTone;
  readonly minimum: number;
  readonly submitted: number;
  readonly label: string;
}

/** One row: the ratee, each group in words, and each group's ticks. */
interface Row {
  readonly id: string;
  readonly name: string;
  readonly words: readonly string[];
  readonly strips: readonly GroupStrip[];
}

function strip(group: ReportGroupAtRisk): GroupStrip {
  return {
    tone: GROUP_OF[group.raterGroupType],
    minimum: group.minimum,
    submitted: Math.min(group.submittedCount, group.minimum),
    label: ANONYMITY.strip(
      RATER_GROUP_WORD[group.raterGroupType],
      group.submittedCount,
      group.minimum,
    ),
  };
}

function row(item: ReportAtRiskSummary): Row {
  return {
    id: item.ratee.id,
    name: item.ratee.displayName,
    words: item.groups.map(riskWords),
    strips: item.groups.map(strip),
  };
}

/**
 * The "Anonymity check" panel of the Instrument dashboard: the reviewees for whom a peer or direct report group
 * would be left out if the cycle closed now, the first four the server sends, each
 * group in the words of the rule with a tick for each of the minimum beside it.
 * Counts of assignments only; no reviewer is named. A way to the full list where there
 * are more, and to the reviewees of the cycle.
 */
@Component({
  selector: 'app-instrument-anonymity',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, AvatarComponent, TickStripComponent],
  template: `
    <section class="panel" role="region" [attr.aria-labelledby]="headingId">
      <header>
        <div>
          <h2 [id]="headingId">{{ words.heading }}</h2>
          <p>{{ sub() }}</p>
        </div>
        @if (risk().total > risk().items.length) {
          <a [routerLink]="reviewees()">{{ seeAll() }}</a>
        }
      </header>
      @if (rows().length > 0) {
        <ul class="list">
          @for (row of rows(); track row.id) {
            <li>
              <app-avatar [name]="row.name" size="sm" />
              <span class="t"
                >{{ row.name }}
                @for (line of row.words; track line) {
                  <small>{{ line }}</small>
                }
              </span>
              <span class="strips">
                @for (strip of row.strips; track strip.label) {
                  <app-tick-strip
                    [n]="strip.minimum"
                    [on]="strip.submitted"
                    [tone]="strip.tone"
                    [label]="strip.label"
                  />
                }
              </span>
            </li>
          }
        </ul>
        <a class="btn secondary sm review" [routerLink]="reviewees()">{{
          review()
        }}</a>
      }
    </section>
  `,
  styles: `
    @use '../../../shared/ui/instrument/instrument';

    :host {
      display: contents;
    }

    .strips {
      display: grid;
      gap: var(--space-1);
      flex: none;
    }

    .review {
      margin-top: var(--space-4);
    }
  `,
})
export class InstrumentAnonymityComponent {
  readonly view = input.required<ActiveCycleHome>();

  protected readonly words = AT_RISK;
  protected readonly headingId = uniqueName('anonymity-check');

  protected readonly risk = computed(() => this.view().reportsAtRisk);
  protected readonly rows = computed(() => this.risk().items.map(row));
  protected readonly reviewees = computed(() => [
    '/admin/cycles',
    this.view().cycle.id,
    'reviewees',
  ]);
  protected readonly sub = computed(() => {
    const { minimum, total } = this.risk();
    if (minimum === null) {
      return AT_RISK.noGroups;
    }
    return total === 0 ? AT_RISK.none : ANONYMITY.sub(minimum);
  });
  protected readonly seeAll = computed(() =>
    ANONYMITY.seeAll(this.risk().total),
  );
  protected readonly review = computed(() =>
    ANONYMITY.review(this.risk().total),
  );
}
