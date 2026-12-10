import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { DialogComponent, IconComponent } from '../../../shared/ui';
import { copyText } from '../dashboard/copy-addresses';
import { TEMPORARY_PASSWORD } from './people-words';

/** A temporary password just issued, with whose it is. It lives in one signal and one dialog. */
export interface IssuedPassword {
  readonly displayName: string;
  readonly username: string;
  readonly temporaryPassword: string;
}

/**
 * A temporary password on show: the username, the password, a control to copy it, and
 * the statement that it will not be shown again. The password is written
 * here and to the clipboard when asked, and nowhere else: not to a toast, an address,
 * storage or a log. Focus starts on the copy control, so that a second
 * press of the key that confirmed the action cannot close the dialog unread.
 */
@Component({
  selector: 'app-temporary-password',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    <dl class="issued">
      <div>
        <dt><app-icon name="account" [size]="16" />{{ words.username }}</dt>
        <dd>{{ username() }}</dd>
      </div>
      <div>
        <dt><app-icon name="password" [size]="16" />{{ words.password }}</dt>
        <dd>
          <code>{{ password() }}</code>
        </dd>
      </div>
    </dl>
    <button #copy type="button" class="btn secondary" (click)="copyPassword()">
      <app-icon name="copy" [size]="18" />{{ words.copy }}
    </button>
    <p class="said" role="status">{{ said() }}</p>
  `,
  styles: `
    :host {
      display: block;
    }

    .issued {
      display: grid;
      border-radius: var(--radius-control);
      background: var(--paper-sunk);
    }

    .issued > div {
      display: grid;
      grid-template-columns: 11rem minmax(0, 1fr);
      gap: var(--space-3);
      align-items: center;
      padding: var(--space-3) var(--space-4);
    }

    .issued > div + div {
      border-top: var(--border-hair);
    }

    .issued dt {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      font: var(--type-small);
      color: var(--ink-3);
    }

    code {
      font: 650 1.0625rem/1.3 ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
      letter-spacing: 0.04em;
      color: var(--ink);
      user-select: all;
      overflow-wrap: anywhere;
    }

    .btn {
      margin-top: var(--space-4);
    }

    p {
      margin-top: var(--space-3);
      font: var(--type-small);
      color: var(--ink-2);
    }

    @media (max-width: 720px) {
      .issued > div {
        grid-template-columns: minmax(0, 1fr);
        gap: 2px;
      }
    }

    .said:empty {
      display: none;
    }
  `,
})
export class TemporaryPasswordComponent {
  readonly username = input.required<string>();
  readonly password = input.required<string>();

  protected readonly words = TEMPORARY_PASSWORD;
  /** What the copy control last did, said beside it: a dialog stands over any toast. */
  protected readonly said = signal('');
  private readonly copy =
    viewChild.required<ElementRef<HTMLButtonElement>>('copy');

  constructor() {
    afterNextRender(() => this.copy().nativeElement.focus());
  }

  protected async copyPassword(): Promise<void> {
    const copied = await copyText(this.password());
    this.said.set(
      copied ? TEMPORARY_PASSWORD.copied : TEMPORARY_PASSWORD.notCopied,
    );
  }
}

/**
 * The dialog in which a temporary password is shown once. It is open
 * while it is given a password, and is closed only by its one button: not by Escape
 * and not by a press outside. The component that holds the password discards it when
 * that button is pressed; nothing here keeps a copy.
 */
@Component({
  selector: 'app-temporary-password-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogComponent, TemporaryPasswordComponent],
  template: `
    <app-dialog
      [open]="issued() !== null"
      [heading]="heading()"
      [confirmLabel]="words.passedOn"
      [backLabel]="null"
      icon="key"
      tone="emerald"
      (confirmed)="passedOn.emit()"
    >
      @if (issued(); as issued) {
        <app-temporary-password
          [username]="issued.username"
          [password]="issued.temporaryPassword"
        />
      }
    </app-dialog>
  `,
})
export class TemporaryPasswordDialogComponent {
  /** The password to show, or null where there is none: the dialog is then closed. */
  readonly issued = input.required<IssuedPassword | null>();
  /** The administrator has passed the password on: its holder discards it now. */
  readonly passedOn = output<void>();

  protected readonly words = TEMPORARY_PASSWORD;
  protected readonly heading = computed(() =>
    TEMPORARY_PASSWORD.heading(this.issued()?.displayName ?? ''),
  );
}
