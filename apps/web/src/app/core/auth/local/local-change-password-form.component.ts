import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import {
  ACCOUNT_LOCK_MINUTES,
  type ChangePasswordRequest,
  type SignedInPerson,
} from '@orbit360/contract';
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
import {
  type Notice,
  NoticeComponent,
  unforeseen,
  waitThenTryAgain,
} from './notice.component';
import {
  PASSWORD_ANY_CHARACTERS,
  PASSWORD_RULES_HINT,
  PASSWORD_RULE_WORDS,
  brokenRule,
  passwordChecks,
} from './password-rules';

const CHANGED: Notice = {
  title: 'Password changed.',
  next: 'You are signed out everywhere else.',
  good: true,
};

// The moment a lock ends is never sent, so the wait is said as the length of a lock.
const LOCKED: Notice = {
  title: 'Too many wrong current passwords.',
  next: `You are still signed in. Try again within ${ACCOUNT_LOCK_MINUTES} minutes.`,
};

/**
 * The local provider's change of password, forced or chosen: the current password and
 * a new one. The rules are stated under the field and checked here with
 * the contract's limits before anything is sent; the server decides.
 * A rule is named when the person tries to move on, and from then on as they type.
 */
@Component({
  selector: 'app-local-change-password-form',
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
      <app-field
        label="Current password"
        icon="password"
        [error]="currentError()"
      >
        <input
          #current
          appFieldControl
          name="currentPassword"
          type="password"
          autocomplete="current-password"
          (input)="typed()"
        />
      </app-field>
      <app-field
        class="new-password"
        label="New password"
        icon="key"
        [hint]="rules"
        [error]="newError()"
      >
        <input
          #next
          appFieldControl
          name="newPassword"
          [type]="shown() ? 'text' : 'password'"
          autocomplete="new-password"
          (input)="typed()"
        />
        <button
          type="button"
          class="link reveal"
          [attr.aria-pressed]="shown()"
          [attr.title]="shown() ? 'Hide new password' : 'Show new password'"
          (click)="shown.set(!shown())"
        >
          <app-icon [name]="shown() ? 'hide' : 'preview'" [size]="18" /><span
            class="vh"
            >{{ shown() ? 'Hide' : 'Show' }} new password</span
          >
        </button>
      </app-field>
      <!-- The hint above says the same to assistive technology; this ticks the rules as they are met. -->
      <ul class="checks" aria-hidden="true">
        @for (check of checks(); track check.words) {
          <li [class.met]="check.met">
            <span class="mark"><app-icon name="check" [size]="14" /></span>
            {{ check.words }}
          </li>
        }
        <li class="any">{{ anyCharacters }}</li>
      </ul>
      @if (inDialog()) {
        <!-- Not drawn: with it, Enter in a field sends the form as it does on the page. -->
        <button type="submit" hidden></button>
      } @else {
        <button type="submit" class="btn go lg block" [appBusy]="busy()">
          <app-icon name="key" [size]="18" />Change password
        </button>
      }
    </form>
  `,
  styleUrl: './local-form.scss',
})
export class LocalChangePasswordFormComponent implements ProviderForm {
  /** Inside the signed-out dialog, which supplies the button. */
  readonly inDialog = input(false);

  private readonly api = inject(ApiClientService);
  private readonly session = inject(SessionService);
  private readonly current =
    viewChild.required<ElementRef<HTMLInputElement>>('current');
  private readonly next =
    viewChild.required<ElementRef<HTMLInputElement>>('next');
  // A rule has been named, so the field is judged again at each key.
  private following = false;

  protected readonly rules = PASSWORD_RULES_HINT;
  protected readonly noticeId = uniqueName('change-password-notice');
  protected readonly notice = signal<Notice | null>(null);
  protected readonly currentError = signal('');
  protected readonly newError = signal('');
  protected readonly shown = signal(false);
  protected readonly anyCharacters = PASSWORD_ANY_CHARACTERS;
  /** What is typed, read at each key, for the ticks under the field. */
  private readonly typedNow = signal({ next: '', current: '' });
  protected readonly checks = computed(() =>
    passwordChecks(
      this.typedNow().next,
      this.session.person()?.username ?? '',
      this.typedNow().current,
    ),
  );

  readonly busy = signal(false);

  submit(): void {
    if (this.busy()) {
      return;
    }
    const current = this.current().nativeElement;
    const next = this.next().nativeElement;
    this.notice.set(null);
    this.currentError.set(current.value ? '' : 'Enter your current password.');
    this.newError.set(this.ruleBroken());
    this.following ||= !!this.newError();
    if (this.currentError() || this.newError()) {
      (this.currentError() ? current : next).focus();
      return;
    }
    const request: ChangePasswordRequest = {
      currentPassword: current.value,
      newPassword: next.value,
    };
    this.busy.set(true);
    this.api.post<SignedInPerson>('/auth/change-password', request).subscribe({
      next: (person) => {
        this.busy.set(false);
        current.value = '';
        next.value = '';
        this.typedNow.set({ next: '', current: '' });
        this.following = false;
        this.notice.set(CHANGED);
        this.session.accept(person);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.refused(refusalOf(error));
      },
    });
  }

  protected typed(): void {
    this.typedNow.set({
      next: this.next().nativeElement.value,
      current: this.current().nativeElement.value,
    });
    if (this.following) {
      this.newError.set(this.ruleBroken());
    }
  }

  /** The words of the rule the new password breaks as it stands, or ''. */
  private ruleBroken(): string {
    const rule = brokenRule(
      this.next().nativeElement.value,
      this.session.person()?.username ?? '',
      this.current().nativeElement.value,
    );
    return rule ? PASSWORD_RULE_WORDS[rule] : '';
  }

  private refused(refusal: Refusal): void {
    const current = this.current().nativeElement;
    switch (refusal.code) {
      case 'UNAUTHENTICATED':
        // The session has ended. The signed-out dialog says so; it is no error of this
        // form, which keeps what was typed for the person to send again.
        return;
      case 'CURRENT_PASSWORD_INCORRECT':
        this.currentError.set('The current password is not right.');
        current.value = '';
        current.focus();
        return;
      case 'ACCOUNT_LOCKED':
        this.notice.set(LOCKED);
        return;
      case 'RATE_LIMITED':
        this.notice.set({
          title: 'Too many attempts.',
          next: waitThenTryAgain(refusal),
        });
        return;
      case 'VALIDATION_FAILED':
        this.currentError.set(fieldMessage(refusal, 'currentPassword'));
        this.newError.set(fieldMessage(refusal, 'newPassword'));
        this.following ||= !!this.newError();
        if (this.currentError() || this.newError()) {
          (this.currentError() ? current : this.next().nativeElement).focus();
          return;
        }
    }
    this.notice.set(unforeseen('The password change', refusal));
  }
}
