import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { GOOGLE_SIGN_IN_STARTER } from '../../../core/auth/pages/sign-in-choices.component';
import { ServiceStatusStore } from '../../../core/site/service-status.store';
import { LANDING_WORDS } from '../landing.words';

/** Where somebody who asked to register an organisation is taken once signed in. */
const REGISTER_PATH = '/register';

/**
 * The bar that follows the reader down the page once the hero has gone:
 * Orbit's name, which goes back to the top, and the two ways in, so that
 * neither is ever more than a glance away. Where Google sign-in is open its
 * buttons are the ways in themselves; where the ways in are a form (the
 * test-only build) its one button goes to that form. Out of the window it
 * cannot be reached by keyboard or read.
 */
@Component({
  selector: 'app-lp-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'lp-bar',
    role: 'group',
    'data-field': 'ink',
    '[attr.aria-label]': 'w.label',
  },
  styleUrl: './landing-bar.component.scss',
  template: `
    <div class="lp-bar__in">
      <button
        type="button"
        class="lp-bar__name"
        data-act="bar-top"
        (click)="top.emit()"
      >
        Orbit
      </button>
      @if (google() === 'on' && !form()) {
        <button
          type="button"
          class="lp-bar__btn"
          data-act="bar-sign-in"
          [disabled]="busy()"
          (click)="go(returnTo() ?? '/')"
        >
          {{ w.signIn }}
        </button>
        <button
          type="button"
          class="lp-bar__btn lp-bar__btn--go"
          data-act="bar-register"
          [attr.aria-label]="w.registerLong"
          [disabled]="busy()"
          (click)="go(registerPath)"
        >
          <span class="lp-bar__short" aria-hidden="true">{{ w.register }}</span>
          <span class="lp-bar__long" aria-hidden="true">{{
            w.registerLong
          }}</span>
        </button>
      } @else if (form()) {
        <button
          type="button"
          class="lp-bar__btn lp-bar__btn--go"
          data-act="bar-sign-in"
          (click)="top.emit()"
        >
          {{ w.signIn }}
        </button>
      }
    </div>
  `,
})
export class LandingBarComponent {
  /** The address the person was going to, kept across the sign-in. */
  readonly returnTo = input<string | null>(null);
  /** True where the ways in are a form in the hero: the bar then leads to it. */
  readonly form = input(false);
  /** Asked to go back to the top of the page, where the ways in are. */
  readonly top = output<void>();

  protected readonly w = LANDING_WORDS.bar;
  protected readonly registerPath = REGISTER_PATH;
  protected readonly google = inject(ServiceStatusStore).google;
  protected readonly busy = signal(false);
  private readonly start = inject(GOOGLE_SIGN_IN_STARTER);

  /** Leaves for Google; where that cannot be done, the hero's own ways in say why. */
  protected go(goingTo: string): void {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.start(goingTo)
      .catch(() => false)
      .then((left) => {
        this.busy.set(left);
        if (!left) {
          this.top.emit();
        }
      });
  }
}
