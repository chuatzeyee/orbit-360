import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { AdminHome } from '@orbit360/contract';
import { IconComponent, type IconName, formatDateOnly } from '../../../shared/ui';
import { NEXT_ACTION, OTHER_VIEWS } from './dashboard-words';
import { type NextAction, actionIcon } from './next-actions';


/**
 * What follows the headline in the hero where no active cycle is in view: a draft, a
 * closed cycle, or none at all. One sentence about the cycle,
 * from its own dates, and the next actions: the first is the view's one go button, the
 * rest are secondary. It holds no table, meter or count that describes an active cycle,
 * no result of a closed one, and no action whose page is not built.
 */
@Component({
  selector: 'app-other-states',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent],
  template: `
    @if (sentence(); as sentence) {
      <p class="lede">{{ sentence }}</p>
    }
    @if (actions().length > 0) {
      <h2 class="vh">{{ heading }}</h2>
      <ul>
        @for (action of actions(); track action.label; let first = $first) {
          <li>
            <a
              class="btn lg"
              [class.go]="first"
              [class.secondary]="!first"
              [routerLink]="action.link"
              [queryParams]="action.query"
              ><app-icon [name]="iconOf(action)" [size]="18" />{{
                action.label
              }}</a
            >
          </li>
        }
      </ul>
    }
  `,
  styles: `
    :host {
      display: block;
      max-width: var(--measure);
    }

    ul {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
      margin-top: var(--space-6);
    }

    @media (max-width: 640px) {
      ul {
        margin-top: var(--space-4);
      }

      li,
      li .btn {
        flex: 1 1 100%;
      }
    }
  `,
})
export class OtherStatesComponent {
  readonly home = input.required<AdminHome>();
  /** The next actions of the home, already narrowed to the pages that are built. */
  readonly actions = input.required<readonly NextAction[]>();

  protected readonly heading = NEXT_ACTION.heading;

  protected readonly sentence = computed(() => {
    const { view, surveyVersionOnOffer } = this.home();
    if (view === null) {
      return surveyVersionOnOffer ? '' : OTHER_VIEWS.needsSurvey;
    }
    const dates = [
      formatDateOnly(view.cycle.startDate),
      formatDateOnly(view.cycle.endDate),
    ] as const;
    return view.status === 'DRAFT'
      ? OTHER_VIEWS.draftDates(...dates)
      : OTHER_VIEWS.closedDates(...dates);
  });

  protected iconOf(action: NextAction): IconName {
    return actionIcon(action);
  }
}
