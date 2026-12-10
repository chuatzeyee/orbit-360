import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  HeroBandComponent,
  IconComponent,
  StatusComponent,
  SuccessSealComponent,
} from '../../../shared/ui';
import { MY_SURVEYS_ADDRESS } from '../addresses';
import { BACK_TO_MY_SURVEYS } from '../words';

/** What is still to do after a submission, as the hero says it and leads to it. */
export interface StillToDo {
  /** "Two things left", or that everything asked has been submitted. */
  readonly heading: string;
  /** The first of them; null where nothing is left. */
  readonly next: {
    readonly sentence: string;
    readonly words: string;
    readonly address: string[];
  } | null;
}

/**
 * The hero after a submission:
 * the success seal, the Submitted pill, the sentence that says what was submitted (the
 * page's main heading), when and that it is final, and what is still to do with the
 * one go button that leads to it and the way back to My feedback. What is left is
 * read from the route; until it arrives, or where it cannot be read, only the way back
 * is offered and the confirmation is never withheld for it.
 */
@Component({
  selector: 'app-submitted-hero',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    HeroBandComponent,
    IconComponent,
    RouterLink,
    StatusComponent,
    SuccessSealComponent,
  ],
  template: `
    <app-hero-band class="rise">
      <div class="success">
        <app-success-seal class="seal" [size]="180" />
        <div class="copy">
          <app-status kind="submitted" [large]="true">Submitted</app-status>
          <h1 class="headline">{{ heading() }}</h1>
          <p class="lede">{{ lede() }}</p>
          <aside class="next" aria-labelledby="left-heading">
            @if (left(); as still) {
              <h2 class="overline" id="left-heading">{{ still.heading }}</h2>
              @if (still.next; as next) {
                <p class="muted">{{ next.sentence }}</p>
              }
            }
            <div class="actions">
              @if (left()?.next; as next) {
                <a class="btn go lg" [routerLink]="next.address">
                  <app-icon name="activate" />{{ next.words }}
                </a>
                <a class="btn secondary lg" [routerLink]="mySurveys">
                  <app-icon name="inbox" />{{ back }}
                </a>
              } @else {
                <a class="btn go lg" [routerLink]="mySurveys">
                  <app-icon name="inbox" />{{ back }}
                </a>
              }
            </div>
          </aside>
        </div>
      </div>
    </app-hero-band>
  `,
  styles: `
    :host {
      display: block;
    }

    .success {
      display: grid;
      grid-template-columns: 180px minmax(0, 1fr);
      gap: var(--space-8);
      align-items: center;
    }

    .copy {
      display: grid;
      justify-items: start;
      gap: var(--space-3);
      min-width: 0;
    }

    .next {
      display: grid;
      justify-items: start;
      gap: var(--space-2);
      margin-top: var(--space-2);
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
      margin-top: var(--space-2);
    }

    @media (max-width: 760px) {
      .success {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-5);
      }

      .seal {
        /* Above the bound size, which is set on the element itself. */
        --seal: 120px !important;
        width: 120px;
        height: 120px;
      }

      .actions,
      .actions .btn {
        width: 100%;
      }
    }

    /* A phone: a small seal beside the Submitted pill, and the sentence at 2rem, so that
       the next step is in the first screen. */
    @media (max-width: 720px) {
      app-hero-band {
        padding: var(--space-5);
      }

      .success {
        grid-template-columns: auto minmax(0, 1fr);
        justify-items: start;
        align-items: center;
        gap: var(--space-3);
      }

      .copy {
        display: contents;
      }

      .seal {
        --seal: 56px !important;
        width: 56px;
        height: 56px;
      }

      .copy > :not(app-status) {
        grid-column: 1 / -1;
      }

      .headline {
        font-size: 2rem;
        line-height: 1.1;
      }

      .next {
        width: 100%;
        margin-top: 0;
      }
    }
  `,
})
export class SubmittedHeroComponent {
  readonly heading = input.required<string>();
  readonly lede = input('');
  /** What is still to do; null until it is read, and where it cannot be. */
  readonly left = input<StillToDo | null>(null);

  protected readonly mySurveys = MY_SURVEYS_ADDRESS;
  protected readonly back = BACK_TO_MY_SURVEYS;
}
