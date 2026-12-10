import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { uniqueName } from './unique-name';

/**
 * A setting that takes effect at once and that the same switch reverses.
 * Where the page has a button that saves, use a checkbox instead. It is a native
 * button, so Space and Enter change it; its state is reported and is also written
 * beside it, because position and colour alone are not enough.
 */
@Component({
  selector: 'app-switch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { class: 'switch-row' },
  template: `
    <span class="switch-label" [id]="id">{{ label() }}</span>
    <button
      type="button"
      role="switch"
      class="switch"
      [attr.aria-checked]="checked()"
      [attr.aria-labelledby]="id"
      [attr.aria-describedby]="error() ? id + '-error' : null"
      [attr.aria-busy]="busy() ? 'true' : null"
      [disabled]="disabled()"
      (click)="toggle()"
    >
      <span class="switch-track"><span class="switch-thumb"></span></span>
    </button>
    <span class="switch-state" aria-hidden="true">{{ checked() ? 'On' : 'Off' }}</span>
    @if (error()) {
      <p class="field-error" [id]="id + '-error'">
        <app-icon name="warning" [size]="16" />
        {{ error() }}
      </p>
    }
  `,
})
export class SwitchComponent {
  readonly label = input.required<string>();
  readonly checked = model(false);
  readonly disabled = input(false);
  /** The change is being saved: the thumb shows a spinner and a press is ignored. */
  readonly busy = input(false);
  /** What went wrong and how to put it right, in a sentence. */
  readonly error = input('');

  protected readonly id = uniqueName('switch');

  protected toggle(): void {
    if (!this.busy()) this.checked.set(!this.checked());
  }
}
