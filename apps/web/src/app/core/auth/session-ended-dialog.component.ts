import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { DialogComponent, formatTime } from '../../shared/ui';
import type { ProviderForm } from './auth-provider';
import { SessionService } from './session.service';
import { SIGNED_OUT, SIGN_IN_AGAIN } from './words';

const CARRY_ON = 'Sign in again to carry on where you were.';

/**
 * The dialog in which a person signs in again when their session has ended while a
 * page was open. Mounted once, in the root, so that it
 * stands over every page. It holds the provider's own sign-in form, and the provider's
 * change-password form when the person who signed in has a temporary password. It has no way back: the page beneath keeps what was typed, out of
 * reach, until the same person has signed in again; for anyone else the session
 * service loads the address afresh. It sends nothing by itself.
 */
@Component({
  selector: 'app-session-ended-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgComponentOutlet, DialogComponent],
  template: `
    <app-dialog
      [open]="session.ended()"
      [heading]="replacing() ? 'Choose a new password' : signedOut"
      [confirmLabel]="replacing() ? 'Change password' : signInAgain"
      [backLabel]="null"
      [icon]="replacing() ? 'key' : 'withheld'"
      tone="royal"
      kind="send"
      [busy]="busy()"
      (confirmed)="form()?.componentInstance?.submit()"
    >
      @if (session.ended()) {
        <p>{{ line() }}</p>
        @if (replacing()) {
          <ng-container
            *ngComponentOutlet="
              provider()?.changePasswordForm ?? null;
              inputs: IN_DIALOG
            "
          />
        } @else {
          <ng-container
            *ngComponentOutlet="
              provider()?.signInForm ?? null;
              inputs: IN_DIALOG
            "
          />
        }
      }
    </app-dialog>
  `,
})
export class SessionEndedDialogComponent {
  protected readonly session = inject(SessionService);
  protected readonly provider = this.session.provider;
  protected readonly replacing = this.session.replacingPassword;
  protected readonly signedOut = SIGNED_OUT;
  protected readonly signInAgain = SIGN_IN_AGAIN;
  protected readonly IN_DIALOG = { inDialog: true };

  /** The provider's form now shown; each of the two has an outlet of its own. */
  protected readonly form =
    viewChild<NgComponentOutlet<ProviderForm>>(NgComponentOutlet);
  protected readonly busy = computed(
    () => this.form()?.componentInstance?.busy() ?? false,
  );

  protected readonly line = computed(() => {
    if (this.replacing()) {
      return 'Your password is temporary. Choose a new one to carry on.';
    }
    const saved = this.session.lastSavedAt();
    return saved
      ? `Everything up to ${formatTime(saved)} is saved. ${CARRY_ON}`
      : CARRY_ON;
  });

  constructor() {
    const host: HTMLElement = inject(ElementRef).nativeElement;
    const injector = inject(Injector);
    // Focus belongs on the first field of the form now shown. The dialog looks for one
    // as it opens, which is before a form that a provider supplies has been drawn; and
    // when the change-password form takes the sign-in's place, the field that had
    // focus has gone. So it is put there once the form is on the page.
    effect(() => {
      this.replacing();
      if (this.session.ended()) {
        afterNextRender(() => host.querySelector('input')?.focus(), {
          injector,
        });
      }
    });
  }
}
