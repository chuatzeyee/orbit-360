import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { startGoogleSignIn } from '../../platform/platform-auth.lazy';
import type { ProviderForm } from '../auth-provider';
import { GOOGLE_WORDS } from '../words';

/**
 * Signing in with Google is one button and no field. On a page the form
 * draws the button; in the signed-out dialog the dialog's own button sends
 * it. Either way the tab leaves for Google and comes back to the address the
 * person was on.
 */
@Component({
  selector: 'app-google-sign-in-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!inDialog()) {
      <button
        type="button"
        class="btn lg block"
        [class.primary]="!quiet()"
        [class.secondary]="quiet()"
        [disabled]="busy()"
        (click)="submit()"
      >
        {{ words.continue }}
      </button>
    }
    @if (failed()) {
      <p class="alert" role="alert">{{ words.unavailable }}</p>
    }
  `,
})
export class GoogleSignInFormComponent implements ProviderForm {
  /** Inside the signed-out dialog, which supplies the button. */
  readonly inDialog = input(false);
  /** Drawn as the second of two ways in, where another leads (the front door at Orbit's own address). */
  readonly quiet = input(false);
  /** Where to come back to; the address now shown where none is given. */
  readonly goingTo = input<string | null>(null);

  private readonly router = inject(Router);

  protected readonly words = GOOGLE_WORDS;
  protected readonly failed = signal(false);
  readonly busy = signal(false);

  submit(): void {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.failed.set(false);
    // Having left, the page stays busy until the browser has gone.
    startGoogleSignIn(this.goingTo() ?? this.router.url)
      .catch(() => false)
      .then((left) => {
        this.busy.set(left);
        this.failed.set(!left);
      });
  }
}
