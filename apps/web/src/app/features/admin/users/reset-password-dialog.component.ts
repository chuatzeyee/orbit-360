import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  output,
} from '@angular/core';
import { DialogComponent } from '../../../shared/ui';
import { RESET_PASSWORD } from './people-words';

/**
 * Asked before a person's password is reset: the dialog names the person
 * and says that they will be signed out everywhere. It sends nothing itself: the
 * person's page does, once the dialog has closed, so that a refusal is said beside the
 * action and nothing stands in the way of the dialog if the session has
 * ended meanwhile.
 */
@Component({
  selector: 'app-reset-password-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogComponent],
  template: `
    <app-dialog
      [(open)]="open"
      [heading]="heading()"
      [confirmLabel]="words.confirm"
      [backLabel]="words.keep"
      icon="key"
      tone="amber"
      (confirmed)="confirmed.emit()"
    >
      <p>{{ consequence() }}</p>
    </app-dialog>
  `,
})
export class ResetPasswordDialogComponent {
  readonly open = model(false);
  /** The display name of the person whose password is to be reset. */
  readonly person = input.required<string>();
  readonly confirmed = output<void>();

  protected readonly words = RESET_PASSWORD;
  protected readonly heading = computed(() =>
    RESET_PASSWORD.heading(this.person()),
  );
  protected readonly consequence = computed(() =>
    RESET_PASSWORD.consequence(this.person()),
  );
}
