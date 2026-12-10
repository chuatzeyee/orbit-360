// STAND-IN for the save status (`shared/ui/state/save-status.component.ts`). The
// words are those of the design. The forms are to be pointed at the shared
// component, which is given the same three facts.

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { IconComponent, formatTime } from '../../../shared/ui';

/**
 * Whether the answers on screen are saved. It says "Saved at" only for
 * what the server confirmed, with the server's time, and goes on giving that time
 * while a later save is unconfirmed. It is given everything it shows.
 */
@Component({
  selector: 'app-survey-save-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { '[class.says-state]': 'saysState()' },
  styleUrl: './save-status.component.scss',
  template: `
    @switch (state()) {
      @case ('SAVING') {
        <p class="state saving"><app-icon name="saving" [size]="18" />Saving</p>
        @if (time()) {
          <p class="small">Last saved at {{ time() }}</p>
        }
      }
      @case ('NOT_SAVED') {
        <p class="state bad"><app-icon name="warning" [size]="18" />Not saved</p>
      }
      @default {
        @if (time()) {
          <p class="state good">
            <app-icon name="saved" [size]="18" />Saved at {{ time() }}
          </p>
        }
      }
    }
    @if (compact() && !saysState() && state() !== 'NOT_SAVED') {
      <p class="state idle" aria-hidden="true">
        <app-icon name="saved" [size]="18" />Saves as you go
      </p>
    }
    @if (note()) {
      <p class="small note" [class.vh]="compact() && state() !== 'NOT_SAVED'">
        {{ note() }}
      </p>
    }
    @if (canTryAgain()) {
      <button type="button" class="link" (click)="tryAgain.emit()">
        Try again now
      </button>
    }
    <!-- Announced when a save is confirmed or fails, and not on every "Saving". -->
    <p class="vh" role="status">{{ announced() }}</p>
  `,
})
export class SaveStatusComponent {
  readonly state = input.required<'SAVING' | 'SAVED' | 'NOT_SAVED'>();
  /** The server's time of the last confirmed save; null where there has been none in this visit. */
  readonly savedAt = input<string | null>(null);
  /** A sentence of the form's own: what is not saved, or that answers save as the person works. */
  readonly note = input('');
  /** "Try again now" belongs to a save that failed for a reason that may pass. */
  readonly canTryAgain = input(false);
  /** In the session bar: the standing sentence is said to assistive technology, and a short line shows. */
  readonly compact = input(false);
  readonly tryAgain = output<void>();

  protected readonly time = computed(() => formatTime(this.savedAt()));

  /** A line says the state: the standing sentence can then give way where room is short. */
  protected readonly saysState = computed(
    () =>
      this.state() === 'SAVING' || (this.state() === 'SAVED' && !!this.time()),
  );

  protected readonly announced = computed(() => {
    if (this.state() === 'NOT_SAVED') {
      return `Not saved. ${this.note()}`;
    }
    return this.time() ? `Saved at ${this.time()}` : '';
  });
}
