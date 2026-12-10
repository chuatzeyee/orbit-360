import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { SignInRequest, SignedInPerson } from '@orbit360/contract';
import {
  BusyDirective,
  FIELD,
  IconComponent,
  uniqueName,
} from '../../../shared/ui';
import { ApiClientService } from '../../api/api-client.service';
import type { ProviderForm } from '../auth-provider';
import { type Refusal, fieldMessage, refusalOf } from '../refusal';
import { SessionService } from '../session.service';
import { SIGN_IN, SIGN_IN_REFUSED } from '../words';
import {
  type Notice,
  NoticeComponent,
  unforeseen,
  waitThenTryAgain,
} from './notice.component';

/**
 * The local provider's sign-in: a username and a password. The fields are
 * read when the form is sent, so whatever a password manager or a paste put in them is
 * what goes; nothing listens to the keys. On a page it draws its own button; in the
 * signed-out dialog the dialog's button sends it.
 */
@Component({
  selector: 'app-local-sign-in-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FIELD, BusyDirective, IconComponent, NoticeComponent],
  template: `
    <form
      novalidate
      [class.on-page]="!inDialog()"
      [attr.aria-describedby]="notice() ? noticeId : null"
      (submit)="$event.preventDefault(); submit()"
    >
      <app-auth-notice [id]="noticeId" [notice]="notice()" />
      <app-field label="Username" icon="person" [error]="usernameError()">
        <input
          #username
          appFieldControl
          name="username"
          type="text"
          autocomplete="username"
          autocapitalize="none"
          spellcheck="false"
        />
      </app-field>
      <app-field label="Password" icon="password" [error]="passwordError()">
        <input
          #password
          appFieldControl
          name="password"
          [type]="shown() ? 'text' : 'password'"
          autocomplete="current-password"
        />
        <button
          type="button"
          class="link reveal"
          [attr.aria-pressed]="shown()"
          [attr.title]="shown() ? 'Hide password' : 'Show password'"
          (click)="shown.set(!shown())"
        >
          <app-icon [name]="shown() ? 'hide' : 'preview'" [size]="18" /><span
            class="vh"
            >{{ shown() ? 'Hide' : 'Show' }} password</span
          >
        </button>
      </app-field>
      @if (inDialog()) {
        <!-- Not drawn: with it, Enter in a field sends the form as it does on the page. -->
        <button type="submit" hidden></button>
      } @else {
        <button type="submit" class="btn go lg block" [appBusy]="busy()">
          {{ action }}<app-icon name="next" [size]="18" />
        </button>
      }
    </form>
  `,
  styleUrl: './local-form.scss',
})
export class LocalSignInFormComponent implements ProviderForm {
  /** Inside the signed-out dialog, which supplies the button. */
  readonly inDialog = input(false);

  private readonly api = inject(ApiClientService);
  private readonly session = inject(SessionService);
  private readonly username =
    viewChild.required<ElementRef<HTMLInputElement>>('username');
  private readonly password =
    viewChild.required<ElementRef<HTMLInputElement>>('password');

  protected readonly action = SIGN_IN;
  protected readonly noticeId = uniqueName('sign-in-notice');
  protected readonly notice = signal<Notice | null>(null);
  protected readonly usernameError = signal('');
  protected readonly passwordError = signal('');
  protected readonly shown = signal(false);

  readonly busy = signal(false);

  submit(): void {
    if (this.busy()) {
      return;
    }
    const username = this.username().nativeElement;
    const password = this.password().nativeElement;
    // A username is matched whatever spaces surround it; a password is never trimmed.
    this.usernameError.set(username.value.trim() ? '' : 'Enter your username.');
    this.passwordError.set(password.value ? '' : 'Enter your password.');
    this.notice.set(null);
    if (this.usernameError() || this.passwordError()) {
      (this.usernameError() ? username : password).focus();
      return;
    }
    const request: SignInRequest = {
      username: username.value,
      password: password.value,
    };
    this.busy.set(true);
    this.api.post<SignedInPerson>('/auth/sign-in', request).subscribe({
      next: (person) => {
        this.busy.set(false);
        password.value = '';
        this.session.accept(person);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.refused(refusalOf(error));
      },
    });
  }

  private refused(refusal: Refusal): void {
    const password = this.password().nativeElement;
    switch (refusal.code) {
      case 'SIGN_IN_FAILED':
        // The username stays; the password goes, and is where the person carries on.
        this.notice.set(SIGN_IN_REFUSED);
        password.value = '';
        password.focus();
        return;
      case 'RATE_LIMITED':
        // Words that cannot be taken for the refusal words.
        this.notice.set({
          title: 'Too many sign-in attempts.',
          next: waitThenTryAgain(refusal),
        });
        return;
      case 'VALIDATION_FAILED':
        this.usernameError.set(fieldMessage(refusal, 'username'));
        this.passwordError.set(fieldMessage(refusal, 'password'));
        if (this.usernameError() || this.passwordError()) {
          (this.usernameError()
            ? this.username().nativeElement
            : password
          ).focus();
          return;
        }
    }
    this.notice.set(unforeseen('Sign-in', refusal));
  }
}
