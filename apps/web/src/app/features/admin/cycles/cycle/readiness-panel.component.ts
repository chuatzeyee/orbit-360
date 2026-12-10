import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type {
  ConfirmedSmallGroup,
  CycleDetail,
  CycleReadiness,
  SmallGroupFinding,
} from '@orbit360/contract';
import { IconComponent } from '../../../../shared/ui';
import { explain } from '../cycle-messages';
import { FailedComponent } from '../cycle-states.component';
import { READINESS, invalidAssignment } from '../cycle-words';
import { CYCLES_PATH } from './cycle-sections';

/** The readiness check of a draft, as the overview holds it. */
export type ReadinessState =
  | { readonly kind: 'CHECKING' }
  | { readonly kind: 'FAILED'; readonly failure: unknown }
  | { readonly kind: 'READY'; readonly readiness: CycleReadiness };

/** One group that can never be shown, as the ticks name it. */
export function groupKey(finding: SmallGroupFinding): string {
  return `${finding.ratee.id}:${finding.raterGroupType}`;
}

/** The groups ticked, as the route is sent them: exactly those, and no other. */
export function confirmedGroups(
  readiness: CycleReadiness,
  ticked: readonly string[],
): readonly ConfirmedSmallGroup[] {
  return readiness.smallGroups
    .filter((finding) => ticked.includes(groupKey(finding)))
    .map(({ ratee, raterGroupType }) => ({ rateeId: ratee.id, raterGroupType }));
}

/** Above this many groups, one control ticks all that are listed. */
const TICK_ALL_ABOVE = 10;

/**
 * The readiness check of a draft, in this order: what stops
 * activation, each with the way to put it right; the groups that can never be shown,
 * each with a checkbox of its own, named by its whole sentence; and what is worth
 * knowing but stops nothing. It shows one of checking, the findings, and that the cycle
 * could not be checked.
 */
@Component({
  selector: 'app-readiness-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FailedComponent, IconComponent],
  template: `
    @switch (state().kind) {
      @case ('CHECKING') {
        <p class="muted checking"><app-icon name="saving" [size]="16" />{{ words.checking }}</p>
      }
      @case ('FAILED') {
        <app-cycle-failed [notice]="failure()" (tryAgain)="tryAgain.emit()" />
      }
      @case ('READY') {
        @if (readiness(); as readiness) {
          @if (readiness.canActivate && readiness.smallGroups.length === 0) {
            <p class="ready">
              <app-icon name="submitted" [size]="18" />{{ words.ready }}
            </p>
          }
          @if (blockers().length > 0) {
            <h3 class="part">{{ words.blockers }}</h3>
            <ul class="findings blockers">
              @for (blocker of blockers(); track blocker.text) {
                <li>
                  <app-icon name="failed" [size]="16" />
                  <span>
                    {{ blocker.text }}
                    @if (blocker.next; as next) {
                      <a class="link" [routerLink]="assignments()">{{ next }}</a>
                    }
                  </span>
                </li>
              }
            </ul>
          }
          @if (readiness.smallGroups.length > 0) {
            <fieldset class="choices part">
              <legend><app-icon name="withheld" [size]="16" />{{ words.smallGroups }}</legend>
              <p class="small note">{{ words.smallGroupsNote }}</p>
              @if (appeared()) {
                <p class="small appeared">{{ words.appeared }}</p>
              }
              @if (readiness.smallGroups.length > tickAllAbove) {
                <button type="button" class="btn quiet sm" (click)="tickAll()">
                  {{ words.tickAll(readiness.smallGroups.length) }}
                </button>
              }
              @for (finding of readiness.smallGroups; track key(finding)) {
                <label class="check">
                  <input
                    type="checkbox"
                    [checked]="confirmed().includes(key(finding))"
                    (change)="tick(finding, $event)"
                  />
                  {{ words.smallGroup(finding) }}
                </label>
              }
            </fieldset>
          }
          @if (warnings().length > 0) {
            <h3 class="part">{{ words.warnings }}</h3>
            <ul class="findings">
              @for (warning of warnings(); track warning) {
                <li>
                  <app-icon name="warning" [size]="16" />
                  <span>{{ warning }}</span>
                </li>
              }
            </ul>
          }
        }
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .part {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin-top: var(--space-6);
      font: var(--type-overline);
      letter-spacing: var(--track-overline);
      text-transform: var(--overline-case);
      color: var(--ink-3);
    }

    .ready + .part,
    :host > .part:first-child {
      margin-top: 0;
    }

    .checking {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }

    .ready {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      color: var(--emerald-deep);
      font-weight: 600;
    }

    .findings {
      display: grid;
      gap: var(--space-2);
      list-style: none;
      margin: var(--space-3) 0 0;
      padding: 0;
    }

    .findings li {
      display: flex;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-4);
      border-radius: var(--radius-control);
      background: var(--amber-wash);
      color: var(--ink);
    }

    .findings app-icon {
      flex: none;
      margin-top: 2px;
      color: var(--amber-deep);
    }

    .blockers li {
      background: var(--rose-wash);
    }

    .blockers app-icon {
      color: var(--rose-deep);
    }

    /* A link inside a sentence keeps the sentence's line: no tall target box. */
    .findings .link {
      display: inline;
      min-height: 0;
      margin-left: var(--space-1);
    }

    fieldset.part {
      display: block;
      margin-top: var(--space-6);
      padding: var(--space-4) var(--space-5);
      border: 1px solid var(--rose);
      border-radius: var(--radius-control);
      background: var(--paper-raised);
      font: inherit;
      letter-spacing: normal;
      text-transform: none;
      color: var(--ink);
    }

    fieldset legend {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      padding: 0 var(--space-2);
      font: var(--type-label);
      color: var(--rose-deep);
    }

    .note,
    .appeared {
      color: var(--ink-2);
    }

    .appeared {
      font-weight: 600;
      color: var(--ink);
    }

    fieldset .btn {
      margin: var(--space-2) 0;
      width: auto;
    }

    /* A sentence beside its box: the box stays level with the first line. */
    .check {
      align-items: flex-start;
      padding: var(--space-2) 0;
    }

    .check input {
      margin-top: 2px;
    }
  `,
})
export class ReadinessPanelComponent {
  readonly state = input.required<ReadinessState>();
  readonly cycle = input.required<CycleDetail>();
  /** The groups ticked, by `groupKey`. */
  readonly confirmed = model<readonly string[]>([]);
  /** Groups were found at activation that the check had not listed. */
  readonly appeared = input(false);
  readonly tryAgain = output<void>();

  protected readonly words = READINESS;
  protected readonly key = groupKey;
  protected readonly tickAllAbove = TICK_ALL_ABOVE;

  protected readonly readiness = computed(() => {
    const state = this.state();
    return state.kind === 'READY' ? state.readiness : null;
  });
  protected readonly failure = computed(() => {
    const state = this.state();
    return state.kind === 'FAILED'
      ? explain(state.failure, this.words.failed)
      : null;
  });
  protected readonly assignments = computed(() => [
    CYCLES_PATH,
    this.cycle().id,
    'assignments',
  ]);

  /** What stops activation, each with the way to put it right where the interface has one. */
  protected readonly blockers = computed(() => {
    const blockers = this.readiness()?.blockers;
    if (!blockers) {
      return [];
    }
    return [
      ...(blockers.hasNoAssignments
        ? [{ text: this.words.noAssignments, next: this.words.toAssignments }]
        : []),
      ...(blockers.endDateHasPassed
        ? [{ text: this.words.endDatePassed(this.cycle().endDate), next: '' }]
        : []),
      ...blockers.invalidAssignments.map((finding) => ({
        text: invalidAssignment(finding),
        next: this.words.removeInvalid,
      })),
    ];
  });

  protected readonly warnings = computed(() => {
    const warnings = this.readiness()?.warnings;
    if (!warnings) {
      return [];
    }
    return [
      ...warnings.rateesWithoutAssignments.map((person) =>
        this.words.nobodyAsked(person.displayName),
      ),
      ...(warnings.isBeforeStartDate
        ? [this.words.beforeStart(this.cycle().startDate)]
        : []),
      ...(warnings.isSurveyArchived ? [this.words.surveyArchived] : []),
      ...(warnings.isSurveyVersionWithdrawn ? [this.words.versionWithdrawn] : []),
    ];
  });

  protected tick(finding: SmallGroupFinding, event: Event): void {
    const key = groupKey(finding);
    const ticked = (event.target as HTMLInputElement).checked;
    this.confirmed.update((keys) =>
      ticked
        ? [...keys.filter((other) => other !== key), key]
        : keys.filter((other) => other !== key),
    );
  }

  protected tickAll(): void {
    this.confirmed.set((this.readiness()?.smallGroups ?? []).map(groupKey));
  }
}
