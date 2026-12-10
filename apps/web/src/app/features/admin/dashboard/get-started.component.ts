import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent, type IconName, uniqueName } from '../../../shared/ui';
import { GET_STARTED, type StepState } from './dashboard-words';
import { PAGE_BUILT } from './next-actions';

interface GuideStep {
  readonly key: string;
  readonly icon: IconName;
  readonly tone: string;
  readonly title: string;
  readonly detail: string;
  readonly state: StepState;
  /** The way on, drawn only for the step that is next. */
  readonly action: { readonly label: string; readonly link: string } | null;
}

/**
 * Where there is no cycle to show: the three steps to one, in
 * the order they must happen, each with its state. Only the next step has a button; a
 * step that waits on an earlier one says so and leads nowhere. Whether a survey version
 * is on offer is the server's (`surveyVersionOnOffer`); the last step always waits,
 * because there is no cycle yet to open.
 */
@Component({
  selector: 'app-get-started',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, IconComponent],
  host: {
    class: 'card',
    role: 'region',
    '[attr.aria-labelledby]': 'headingId',
  },
  template: `
    <div class="head">
      <h2 class="title" [id]="headingId">
        {{ again() ? words.headingAgain : words.heading }}
      </h2>
      <p class="sub">
        <span class="note">{{ note() }}</span>
      </p>
    </div>
    <ol class="steps" [attr.aria-label]="words.steps">
      @for (step of steps(); track step.key; let i = $index) {
        <li class="step" [class]="step.state">
          <span class="mark" aria-hidden="true">
            <span class="tile" [class]="'t-' + step.tone"
              ><app-icon [name]="step.icon" [size]="20"
            /></span>
            <span class="n">
              @if (step.state === 'done') {
                <app-icon name="check" [size]="14" />
              } @else {
                {{ i + 1 }}
              }
            </span>
          </span>
          <div class="body">
            <p class="st">
              {{ words.step(i + 1) }}
            </p>
            <p class="name">{{ step.title }}</p>
            <p class="detail">{{ step.detail }}</p>
            @if (step.action; as action) {
              <a class="btn go" [routerLink]="action.link"
                ><app-icon [name]="step.icon" [size]="18" />{{
                  action.label
                }}</a
              >
            }
          </div>
        </li>
      }
    </ol>
    <p class="foot">
      <app-icon name="people" [size]="16" />
      <span>{{ words.people }}</span>
      <a class="link" routerLink="/admin/users">{{ words.toPeople }}</a>
    </p>
  `,
  styles: `
    :host {
      display: block;
      padding: clamp(var(--space-5), 3vw, var(--space-8));
    }

    .head {
      display: grid;
      gap: var(--space-2);
      margin-bottom: var(--space-6);
    }

    .title {
      font: var(--type-title);
      color: var(--ink);
      text-wrap: balance;
    }

    .sub {
      font: var(--type-body);
      color: var(--ink-2);
    }

    .steps {
      display: grid;
      list-style: none;
      margin: 0;
      padding: 0;
    }

    .step {
      position: relative;
      display: grid;
      grid-template-columns: 40px minmax(0, 1fr);
      column-gap: var(--space-4);
      padding-bottom: var(--space-6);
    }

    .step:last-child {
      padding-bottom: 0;
    }

    /* The thread from one step to the next: solid once a step is done. */
    .step:not(:last-child)::before {
      content: '';
      position: absolute;
      left: 19px;
      top: 48px;
      bottom: 8px;
      border-left: 2px dotted var(--rule-3);
    }

    .step.done:not(:last-child)::before {
      border-left-style: solid;
      border-color: var(--emerald);
    }

    .mark {
      position: relative;
      width: 40px;
      height: 40px;
    }

    .n {
      position: absolute;
      right: -6px;
      bottom: -6px;
      display: grid;
      place-items: center;
      width: 20px;
      height: 20px;
      padding: 0;
      border: 2px solid var(--paper-raised);
      border-radius: var(--radius-round);
      background: var(--ink);
      color: var(--paper-raised);
      font: 700 0.6875rem/1 var(--font-body);
      font-variant-numeric: var(--numerals);
    }

    .done .n {
      background: var(--emerald);
      color: #fff;
    }

    .body {
      display: grid;
      gap: 3px;
      padding-top: 1px;
      min-width: 0;
    }

    .name {
      font: var(--type-item);
      color: var(--ink);
    }

    .st {
      font: var(--type-overline);
      letter-spacing: var(--track-overline);
      text-transform: var(--overline-case);
      color: var(--ink-3);
    }

    .st b {
      font-weight: inherit;
    }

    .next .st b {
      color: var(--royal-deep);
    }

    .done .st b {
      color: var(--emerald-deep);
    }

    .detail {
      font: var(--type-body);
      color: var(--ink-2);
    }

    .btn.go {
      justify-self: start;
      margin-top: var(--space-4);
    }

    /* A step that waits on an earlier one is quiet: no button, no colour. */
    .waiting .tile {
      background: var(--paper-sunk-2);
      color: var(--ink-3);
    }

    .waiting .n {
      background: var(--paper-sunk-2);
      color: var(--ink-3);
    }

    .waiting .name,
    .waiting .detail {
      color: var(--ink-3);
    }

    .done .name {
      color: var(--ink-2);
    }

    .foot {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      margin-top: var(--space-6);
      padding-top: var(--space-5);
      border-top: var(--border-hair);
      font: var(--type-small);
      color: var(--ink-2);
    }

    .foot app-icon {
      color: var(--ink-3);
    }

    /* Wide screens: the three steps side by side, the thread running across. */
    @media (min-width: 1100px) {
      .steps {
        grid-template-columns: repeat(3, minmax(0, 1fr));
        column-gap: var(--space-6);
      }

      .step {
        grid-template-columns: minmax(0, 1fr);
        row-gap: var(--space-4);
        align-content: start;
        padding-bottom: 0;
      }

      .step:not(:last-child)::before {
        left: 56px;
        right: calc(-1 * var(--space-6) + 8px);
        top: 19px;
        bottom: auto;
        border-left: 0;
        border-top: 2px dotted var(--rule-3);
      }

      .step.done:not(:last-child)::before {
        border-top-style: solid;
        border-color: var(--emerald);
      }
    }

    @media (max-width: 640px) {
      .head {
        margin-bottom: var(--space-5);
      }

      .step {
        padding-bottom: var(--space-5);
      }

      .btn.go {
        justify-self: stretch;
      }
    }
  `,
})
export class GetStartedComponent {
  /** Whether a survey version can be bound to a new cycle: the first step is then done. */
  readonly surveyReady = input.required<boolean>();
  /** Whether cycles were set up before and are all archived. */
  readonly again = input(false);
  /** Where things stand, in one sentence: the headline of the rule on the home. */
  readonly note = input.required<string>();

  protected readonly words = GET_STARTED;
  protected readonly headingId = uniqueName('get-started');

  protected readonly steps = computed((): readonly GuideStep[] => {
    const ready = this.surveyReady();
    const way = (
      built: boolean,
      label: string,
      link: string,
    ): GuideStep['action'] => (built ? { label, link } : null);
    return [
      {
        key: 'survey',
        icon: 'survey',
        tone: 'iris',
        ...pick(GET_STARTED.survey),
        state: ready ? 'done' : 'next',
        action: ready
          ? null
          : way(
              PAGE_BUILT.SURVEYS,
              GET_STARTED.survey.action,
              '/admin/surveys',
            ),
      },
      {
        key: 'cycle',
        icon: 'cycle',
        tone: 'amber',
        ...pick(GET_STARTED.cycle),
        state: ready ? 'next' : 'waiting',
        action: ready
          ? way(
              PAGE_BUILT.CREATE_CYCLE,
              GET_STARTED.cycle.action,
              '/admin/cycles/new',
            )
          : null,
      },
      {
        key: 'open',
        icon: 'activate',
        tone: 'emerald',
        ...pick(GET_STARTED.open),
        state: 'waiting',
        action: null,
      },
    ];
  });
}

function pick(words: { readonly title: string; readonly detail: string }) {
  return { title: words.title, detail: words.detail };
}
