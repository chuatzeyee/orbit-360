import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { IsoDateTime } from '@orbit360/contract';
import { IconComponent, type IconName, formatDate, formatDateTime, formatTime } from '../../../../shared/ui';
import type { SaveState } from '../survey-draft.store';

const WORDS: Readonly<Record<Exclude<SaveState, 'CLEAN'>, string>> = {
  DIRTY: 'Unsaved changes',
  SAVING: 'Saving',
  NOT_SAVED: 'Not saved',
  PUBLISHING: 'Publishing',
};

/**
 * Stand-in for the save status (replaced):
 * whether the draft is saved, in words and a shape, in one place, announced politely
 * without moving focus. "Saved at" is said only for a
 * time the server gave.
 */
@Component({
  selector: 'app-save-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { class: 'save-status' },
  template: `
    <p
      class="save-state"
      role="status"
      [class.good]="saved()"
      [class.bad]="state() === 'NOT_SAVED'"
      [class.busy]="state() === 'SAVING' || state() === 'PUBLISHING'"
    >
      @if (icon(); as icon) {
        <app-icon [name]="icon" [size]="18" />
      }
      {{ words() }}
    </p>
    @if (state() === 'NOT_SAVED') {
      <button type="button" class="btn ghost sm" (click)="tryAgain.emit()">Try again</button>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
    }

    .save-state {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      margin: 0;
      font: var(--type-small);
      color: var(--ink-2);
      font-variant-numeric: var(--numerals);
    }

    .save-state app-icon {
      color: var(--ink-3);
    }

    .save-state.good app-icon {
      color: var(--emerald-deep);
    }

    .save-state.bad {
      color: var(--rose-deep);
      font-weight: 600;
    }

    .save-state.bad app-icon {
      color: var(--rose-deep);
    }

    .save-state.busy app-icon {
      animation: spin 1.2s linear infinite;
    }

    @keyframes spin {
      to {
        transform: rotate(360deg);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .save-state.busy app-icon {
        animation: none;
      }
    }
  `,
})
export class SaveStatusComponent {
  readonly state = input.required<SaveState>();
  /** When the server last stored the draft; null for a survey not yet created. */
  readonly savedAt = input.required<IsoDateTime | null>();
  readonly tryAgain = output<void>();

  protected readonly icon = computed<IconName | null>(() => {
    const state = this.state();
    if (state === 'NOT_SAVED') return 'warning';
    if (state === 'SAVING' || state === 'PUBLISHING') return 'saving';
    if (state === 'DIRTY') return 'edit';
    return this.savedAt() === null ? null : 'saved';
  });

  protected readonly saved = computed(() => this.state() === 'CLEAN' && this.savedAt() !== null);

  protected readonly words = computed(() => {
    const state = this.state();
    if (state !== 'CLEAN') return WORDS[state];
    const at = this.savedAt();
    if (at === null) return 'Nothing to save yet';
    // "Saved at 10:42" needs no date when it is today.
    const today = formatDate(at) === formatDate(new Date());
    return `Saved at ${today ? formatTime(at) : formatDateTime(at)}`;
  });
}
