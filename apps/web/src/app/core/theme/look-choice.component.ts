import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  viewChildren,
} from '@angular/core';
import { type Look, LookService } from './look.service';

interface Option {
  readonly look: Look;
  readonly label: string;
  /** The full name, opening with the label, where the label alone is too short to say. */
  readonly name?: string;
}

const OPTIONS: readonly Option[] = [
  { look: 'luminous', label: 'Luminous' },
  { look: 'instrument', label: 'Instrument' },
  {
    look: 'instrument-luminous',
    label: 'Hybrid',
    name: 'Hybrid, Instrument x Luminous',
  },
];

/**
 * The look control of the rail, for the A/B comparison of the directions: a segmented
 * control, Luminous / Instrument / Hybrid, as a radio group named "Look". Built like the
 * theme control, so the keyboard works the same way.
 */
@Component({
  selector: 'app-look-choice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="seg" role="radiogroup" aria-label="Look">
      @for (option of options; track option.look; let i = $index) {
        <button
          #option
          type="button"
          role="radio"
          [attr.aria-checked]="service.look() === option.look"
          [attr.aria-label]="option.name ?? null"
          [attr.title]="option.name ?? null"
          [tabindex]="service.look() === option.look ? 0 : -1"
          (click)="service.choose(option.look)"
          (keydown)="pressed($event, i)"
        >
          {{ option.label }}
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .seg {
      display: flex;
      gap: 2px;
      padding: 3px;
      border: var(--border-hair);
      border-radius: var(--radius-round);
      background: var(--paper-sunk);
    }
    button {
      flex: 1;
      min-height: 32px;
      padding: 6px 8px;
      border: 0;
      border-radius: var(--radius-round);
      background: none;
      color: var(--ink-3);
      font: var(--type-xs);
      font-weight: 600;
      cursor: pointer;
      transition:
        background var(--motion-open),
        color var(--motion-open);
    }
    button:hover {
      color: var(--ink);
    }
    button[aria-checked='true'] {
      background: var(--paper-raised);
      color: var(--ink);
      box-shadow: var(--shadow-1);
    }
  `,
})
export class LookChoiceComponent {
  protected readonly service = inject(LookService);
  protected readonly options = OPTIONS;
  private readonly buttons =
    viewChildren<ElementRef<HTMLButtonElement>>('option');

  protected pressed(event: KeyboardEvent, at: number): void {
    const last = OPTIONS.length - 1;
    const to: Record<string, number> = {
      ArrowRight: at === last ? 0 : at + 1,
      ArrowDown: at === last ? 0 : at + 1,
      ArrowLeft: at === 0 ? last : at - 1,
      ArrowUp: at === 0 ? last : at - 1,
      Home: 0,
      End: last,
    };
    const next = to[event.key];
    if (next === undefined) return;
    event.preventDefault();
    this.service.choose(OPTIONS[next].look);
    this.buttons()[next]?.nativeElement.focus();
  }
}
