import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IconComponent,
  IllustrationComponent,
  type IllustrationName,
} from '../../../shared/ui';
import { MY_SURVEYS_ADDRESS } from '../addresses';
import { BACK_TO_MY_SURVEYS } from '../words';

const PICTURE: Readonly<Record<'missing' | 'closed' | 'broken', IllustrationName>> = {
  missing: 'not-found',
  closed: 'session-ended',
  broken: 'error',
};

/**
 * In place of a form that there is not: what the reason is, in a
 * sentence that is the page's main heading, a second sentence, and the way back to
 * My feedback, as a card with a graphic of the set. No form, and
 * nothing that could be taken for one, is offered beside it.
 */
@Component({
  selector: 'app-no-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, IllustrationComponent, RouterLink],
  host: { class: 'card pad no-form' },
  template: `
    <app-illustration [name]="picture()" [size]="132" />
    <h1 class="title">{{ heading() }}</h1>
    @if (detail()) {
      <p class="muted">{{ detail() }}</p>
    }
    <a class="btn go" [routerLink]="mySurveys">
      <app-icon name="back" [size]="18" />{{ back }}
    </a>
  `,
  styles: `
    :host {
      display: grid;
      justify-items: center;
      gap: var(--space-3);
      max-width: 640px;
      margin: var(--space-7) auto 0;
      padding: var(--space-9) var(--space-7);
      text-align: center;
    }

    .title {
      margin-top: var(--space-3);
    }

    .muted {
      max-width: 46ch;
    }

    .btn {
      margin-top: var(--space-4);
    }

    @media (max-width: 720px) {
      :host {
        padding: var(--space-7) var(--space-5);
      }
    }
  `,
})
export class NoFormComponent {
  /** Why there is no form. */
  readonly heading = input.required<string>();
  /** What follows from it, or the reference to quote; '' where there is nothing to add. */
  readonly detail = input('');
  /** Which graphic stands above it: a form that is not there, one that has closed, or one that cannot be shown. */
  readonly reason = input<'missing' | 'closed' | 'broken'>('missing');

  protected readonly mySurveys = MY_SURVEYS_ADDRESS;
  protected readonly back = BACK_TO_MY_SURVEYS;
  protected readonly picture = computed<IllustrationName>(
    () => PICTURE[this.reason()],
  );
}
