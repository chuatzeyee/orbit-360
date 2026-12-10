import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ActiveCycleHome } from '@orbit360/contract';
import { IconComponent, type IconName, uniqueName } from '../../../shared/ui';
import { CHASE, NOT_STARTED } from './dashboard-words';
import { NEEDS_YOU } from './instrument-words';
import { type NextAction, actionIcon } from './next-actions';

/**
 * The "Needs you" panel of the Instrument dashboard: first how
 * many people still owe feedback, with how many have not started; then the next
 * actions of the home in their order of urgency (next-actions.ts), each a quiet button
 * that leads to the page that performs it. The home performs none itself, and sends
 * no e-mail: the addresses are copied from the head.
 */
@Component({
  selector: 'app-instrument-needs-you',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent],
  template: `
    <section class="panel" role="region" [attr.aria-labelledby]="headingId">
      <header>
        <div>
          <h2 [id]="headingId">{{ words.heading }}</h2>
          <p>{{ words.sub }}</p>
        </div>
      </header>
      <ul class="list">
        <li>
          <span class="t"
            >{{ owing() }}
            @if (notStarted(); as note) {
              <small>{{ note }}</small>
            }
            @if (deactivated(); as note) {
              <small>{{ note }}</small>
            }
          </span>
        </li>
        @for (action of actions(); track action.label) {
          <li>
            <a
              class="btn sm quiet act"
              [routerLink]="action.link"
              [queryParams]="action.query"
              ><app-icon [name]="iconOf(action)" [size]="16" />{{
                action.label
              }}</a
            >
          </li>
        }
      </ul>
    </section>
  `,
  styles: `
    @use '../../../shared/ui/instrument/instrument';

    :host {
      display: contents;
    }

    .act {
      margin-left: calc(-1 * var(--space-3));
      box-shadow: none;
      border-color: transparent;
      background: transparent;
      color: var(--ink);
    }

    .act:hover {
      border-color: transparent;
      background: var(--paper-sunk);
    }

    .act app-icon {
      color: var(--ink-3);
    }
  `,
})
export class InstrumentNeedsYouComponent {
  readonly view = input.required<ActiveCycleHome>();
  /** The next actions of the home, already narrowed to the pages that are built. */
  readonly actions = input.required<readonly NextAction[]>();

  protected readonly words = NEEDS_YOU;
  protected readonly headingId = uniqueName('needs-you');

  protected readonly owing = computed(() => {
    const { owingCount, deactivatedOutstandingCount } = this.view();
    if (owingCount > 0) {
      return CHASE.heading(owingCount);
    }
    return deactivatedOutstandingCount > 0
      ? CHASE.nobodyWhoCanSignIn
      : CHASE.nobody;
  });
  protected readonly notStarted = computed(() => {
    const { owingCount, owingNotStartedCount, raterCount } = this.view();
    return owingCount > 0
      ? NOT_STARTED.note(owingNotStartedCount, raterCount)
      : '';
  });
  protected readonly deactivated = computed(() => {
    const { deactivatedOutstandingCount } = this.view();
    return deactivatedOutstandingCount > 0
      ? CHASE.deactivated(deactivatedOutstandingCount)
      : '';
  });

  protected iconOf(action: NextAction): IconName {
    return actionIcon(action);
  }
}
