import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  output,
} from '@angular/core';
import { DialogComponent } from '../../../shared/ui';
import { MANAGER_CHANGE } from './people-words';

/**
 * Asked before a change of manager is saved. Whoever is a person's
 * recorded manager may read that person's released reports, so the change alters what
 * another person may do: the dialog names the person, the manager recorded and the
 * manager chosen, and says who can and cannot read the reports from now on. Nothing is
 * sent until it is confirmed; the way back keeps the manager recorded. The dialog
 * itself sends nothing: the form does, once the dialog has said that it was confirmed.
 */
@Component({
  selector: 'app-manager-change-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogComponent],
  template: `
    <app-dialog
      [(open)]="open"
      [heading]="heading()"
      [confirmLabel]="words.confirm"
      [backLabel]="keep()"
      icon="reporting-line"
      tone="royal"
      (confirmed)="confirmed.emit()"
    >
      <p>{{ consequence() }}</p>
    </app-dialog>
  `,
})
export class ManagerChangeDialogComponent {
  readonly open = model(false);
  /** The display name of the person whose manager changes. */
  readonly person = input.required<string>();
  /** The manager recorded, by display name; null where there is none. */
  readonly before = input.required<string | null>();
  /** The manager chosen, by display name; null where the manager is cleared. */
  readonly after = input.required<string | null>();
  readonly confirmed = output<void>();

  protected readonly words = MANAGER_CHANGE;
  protected readonly heading = computed(() =>
    MANAGER_CHANGE.heading(this.person()),
  );
  protected readonly consequence = computed(() =>
    MANAGER_CHANGE.consequence(this.person(), this.before(), this.after()),
  );
  protected readonly keep = computed(() => MANAGER_CHANGE.keep(this.before()));
}
