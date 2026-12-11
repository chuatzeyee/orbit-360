import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { OnboardingService } from '../../core/onboarding/onboarding.service';
import { IconComponent } from '../../shared/ui';
import { SetupRingComponent } from './setup-ring.component';
import { SetupStore } from './setup.store';
import { SETUP, SETUP_NAMES } from './setup.words';

/**
 * The set-up on Home, compact: the ring, each step and how it stands, the way
 * back into the wizard and a way to put the list away. It reads the
 * organisation itself, and shows nothing once every step is done or the list
 * was dismissed.
 */
@Component({
  selector: 'app-setup-checklist',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [SetupStore],
  imports: [RouterLink, IconComponent, SetupRingComponent],
  template: `
    @if (store.checklist()) {
      <section class="setup-card" aria-label="Set up" data-testid="setup-checklist">
        <app-setup-ring class="ring" [states]="states()" [current]="-1" [size]="56">
          <span class="n" aria-hidden="true">{{ count() }}</span>
        </app-setup-ring>
        <ul class="steps">
          @for (step of steps(); track step.key) {
            <li [class]="step.state">
              @if (step.state === 'done') {
                <span class="it"
                  ><app-icon name="check" [size]="14" />{{ names[step.key]
                  }}<span class="vh">, {{ words.done }}</span></span
                >
              } @else {
                <a class="it" routerLink="/admin/setup" [queryParams]="{ step: step.key }"
                  ><app-icon name="not-started" [size]="14" />{{ names[step.key]
                  }}<span class="vh">, {{ words.toDo }}</span></a
                >
              }
            </li>
          }
        </ul>
        <div class="acts">
          <a class="btn go" routerLink="/admin/setup" data-testid="setup-resume"
            >{{ words.resume }}<app-icon name="next" [size]="18"
          /></a>
          <button type="button" class="btn ghost" data-testid="setup-dismiss" (click)="store.putAway()">
            {{ words.putAway }}
          </button>
        </div>
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .setup-card {
      display: flex;
      align-items: center;
      gap: var(--space-4);
      margin-bottom: var(--space-5);
      padding: var(--space-3) var(--space-4);
      border: var(--border-hair);
      border-radius: var(--radius-float);
      background: var(--paper-raised);
    }

    .ring {
      flex: none;
    }

    .n {
      font: 600 0.75rem/1 var(--font-body);
      font-variant-numeric: var(--numerals);
      color: var(--ink-2);
    }

    .steps {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-4);
      flex: 1;
      min-width: 0;
    }

    .it {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: var(--target-min);
      color: var(--ink-2);
      font: var(--type-small);
      text-decoration: none;
    }

    a.it {
      padding-inline: var(--space-1);
      border-radius: var(--radius-sm);
      color: var(--ink);
      font-weight: 600;
    }

    a.it:hover {
      text-decoration: underline;
    }

    .steps .done app-icon {
      color: var(--emerald-deep);
    }

    .acts {
      display: flex;
      flex: none;
      gap: var(--space-2);
    }

    .acts .btn {
      width: auto;
    }

    @media (max-width: 720px) {
      .setup-card {
        flex-wrap: wrap;
      }

      .acts {
        flex: 1 1 100%;
        flex-direction: row-reverse;
      }

      .acts .go {
        flex: 1;
      }
    }
  `,
})
export class SetupChecklistComponent {
  protected readonly store = inject(SetupStore);
  protected readonly words = SETUP;
  protected readonly names = SETUP_NAMES;

  protected readonly steps = computed(() => this.store.progress().steps);
  protected readonly states = computed(() =>
    this.steps().map((step) => step.state),
  );
  protected readonly count = computed(() =>
    SETUP.count(this.store.progress().doneCount, this.steps().length),
  );

  /** Whether the list is on the page: the page then leaves the main button to it. */
  readonly listed = output<boolean>();

  constructor() {
    effect(() => this.listed.emit(this.store.checklist()));
    const onboarding = inject(OnboardingService);
    // Nothing is read for a list that would not be shown.
    const memory = onboarding.memory();
    if (!onboarding.quiet() && !memory.checklistGone && !memory.setupDone) {
      void this.store.load();
    }
  }
}
