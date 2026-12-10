import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type {
  ActiveCycleHome,
  ReportGroupAtRisk,
} from '@orbit360/contract';
import {
  AvatarComponent,
  CoverageCellComponent,
  IconComponent,
  uniqueName,
} from '../../../shared/ui';
import { RATER_GROUP_WORD, countWord } from '../users/stand-ins';
import { AT_RISK } from './dashboard-words';
import { GROUP_OF } from './rater-group-table.component';

/** One group of a ratee in words, by its class. */
export function riskWords(group: ReportGroupAtRisk): string {
  const word = RATER_GROUP_WORD[group.raterGroupType];
  switch (group.risk) {
    case 'AT_RISK':
      return AT_RISK.atRisk(word, group.submittedCount, group.assignedCount);
    case 'TOO_FEW_ASKED':
      return AT_RISK.tooFewAsked(word, group.assignedCount);
    case 'TOO_FEW_ABLE':
      return AT_RISK.tooFewAble(word, group.reachableCount);
  }
}

/**
 * The anonymity check: the
 * ratees for whom a peer or direct-report group would be left out if the cycle closed
 * now, the first four the server sends, each group in the words of the rule with its
 * coverage cell beside it. Counts of assignments only; no rater is named, and nothing
 * is promised about a ratee who is not listed.
 */
@Component({
  selector: 'app-reports-at-risk',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, AvatarComponent, CoverageCellComponent, IconComponent],
  host: { class: 'card', '[attr.aria-labelledby]': 'headingId', role: 'region' },
  template: `
    <div class="card-h">
      <span class="tile t-rose"><app-icon name="shield" /></span>
      <div class="h">
        <h2 class="item" [id]="headingId">{{ words.heading }}</h2>
        @if (risk().total > 0) {
          <span class="small">{{ words.count(risk().total) }}</span>
        }
      </div>
      @if (risk().total > 0) {
        <span class="pill t-rose" aria-hidden="true"
          ><app-icon name="withheld" [size]="14" />{{ risk().total }}</span
        >
      }
    </div>
    <div class="card-b">
      @if (risk().minimum === null) {
        <p class="calm">
          <span class="tile sm t-lavender"
            ><app-icon name="anonymity" [size]="16"
          /></span>
          {{ words.noGroups }}
        </p>
      } @else if (risk().total === 0) {
        <p class="calm">
          <span class="tile sm t-emerald"
            ><app-icon name="anonymity" [size]="16"
          /></span>
          {{ words.none }}
        </p>
      } @else {
        <p class="small lead">{{ sentence() }}</p>
        <ul class="risk">
          @for (item of risk().items; track item.ratee.id) {
            <li>
              <app-avatar [name]="item.ratee.displayName" size="sm" />
              <div class="who">
                <b>{{ item.ratee.displayName }}</b>
                @for (group of item.groups; track group.raterGroupType) {
                  <span class="xs">{{ say(group) }}</span>
                }
              </div>
              <span class="cells" aria-hidden="true">
                @for (group of item.groups; track group.raterGroupType) {
                  <app-coverage-cell
                    [group]="groupOf[group.raterGroupType]"
                    state="under"
                    [count]="group.submittedCount"
                  />
                }
              </span>
            </li>
          }
        </ul>
        <div class="foot-line">
          @if (risk().total > risk().items.length) {
            <span class="small">{{
              words.shown(risk().items.length, risk().total)
            }}</span>
          }
          <a
            class="btn secondary sm"
            [routerLink]="['/admin/cycles', view().cycle.id, 'reviewees']"
            ><app-icon name="choice" [size]="16" />{{ words.reviewees }}</a
          >
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
    }

    .card-b {
      flex: 1;
      display: flex;
      flex-direction: column;
    }

    .lead {
      color: var(--ink-2);
    }

    .risk {
      margin-top: var(--space-3);
    }

    .risk li {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: 10px 0;
      border-bottom: var(--border-hair);
    }

    .who {
      flex: 1;
      min-width: 0;
      display: grid;
      gap: 1px;
    }

    .who b {
      font-weight: 620;
      font-size: 0.875rem;
      color: var(--ink);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .who .xs {
      color: var(--ink-3);
    }

    .cells {
      display: inline-flex;
      gap: 4px;
      flex: none;
    }

    .foot-line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      margin-top: auto;
      padding-top: var(--space-4);
      color: var(--ink-3);
    }

    .calm {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      color: var(--ink-2);
    }
  `,
})
export class ReportsAtRiskComponent {
  readonly view = input.required<ActiveCycleHome>();

  protected readonly words = AT_RISK;
  protected readonly groupOf = GROUP_OF;
  protected readonly headingId = uniqueName('at-risk');

  protected readonly risk = computed(() => this.view().reportsAtRisk);
  protected readonly sentence = computed(() =>
    AT_RISK.sentence(countWord(this.risk().minimum ?? 0).toLowerCase()),
  );

  protected say(group: ReportGroupAtRisk): string {
    return riskWords(group);
  }
}
