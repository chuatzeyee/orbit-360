import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  model,
  viewChildren,
} from '@angular/core';
import { IconName } from '../icon/icon-name';
import { IconComponent } from '../icon/icon.component';

/** One option of a segmented control. */
export interface Segment {
  readonly value: string;
  readonly label: string;
  readonly icon?: IconName;
}

/**
 * A segmented control: a pill group of two to four
 * options (theme, Dots / Table, Largest gap / Survey order). It is a radio group: one
 * tab stop, the arrow keys move and choose, Home and End go to the ends. The chosen
 * option is a white chip with a soft lift.
 */
@Component({
  selector: 'app-segmented',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: {
    class: 'seg',
    role: 'radiogroup',
    '[class.sm]': "size() === 'sm'",
    '[attr.aria-label]': 'label()',
  },
  template: `
    @for (option of options(); track option.value) {
      <button
        #option
        type="button"
        role="radio"
        [attr.aria-checked]="option.value === value()"
        [tabindex]="option.value === current() ? 0 : -1"
        (click)="value.set(option.value)"
        (keydown)="pressed($event, $index)"
      >
        @if (option.icon) {
          <app-icon [name]="option.icon" [size]="size() === 'sm' ? 14 : 16" />
        }
        {{ option.label }}
      </button>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      gap: 2px;
      padding: 3px;
      border-radius: var(--radius-round);
      background: var(--paper-sunk);
      border: var(--border-hair);
    }

    button {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 34px;
      padding: 0 14px;
      border: 0;
      border-radius: var(--radius-round);
      background: none;
      color: var(--ink-2);
      font: 600 0.8125rem/1 var(--font-body);
      white-space: nowrap;
      cursor: pointer;
      transition:
        background-color var(--motion-open) var(--ease),
        box-shadow var(--motion-open) var(--ease);
    }

    button:hover {
      color: var(--ink);
    }

    button[aria-checked='true'] {
      background: var(--paper-raised);
      color: var(--ink);
      box-shadow:
        0 0 0 1px var(--rule-2),
        var(--shadow-1);
    }

    :host(.sm) button {
      min-height: 28px;
      padding: 0 10px;
      font-size: 0.75rem;
    }

    @media (pointer: coarse), (max-width: 899px) {
      button,
      :host(.sm) button {
        min-height: var(--control-h);
      }
    }

    @media (forced-colors: active) {
      button[aria-checked='true'] {
        outline: 2px solid Highlight;
      }
    }
  `,
})
export class SegmentedComponent {
  /** The name of the group: "Theme", "Show as". */
  readonly label = input.required<string>();
  readonly options = input.required<readonly Segment[]>();
  readonly value = model<string>();
  readonly size = input<'sm' | 'md'>('md');

  private readonly buttons =
    viewChildren<ElementRef<HTMLButtonElement>>('option');

  /** The option that holds the tab stop: the chosen one, or else the first. */
  protected current(): string | undefined {
    const options = this.options();
    return options.some((o) => o.value === this.value())
      ? this.value()
      : options[0]?.value;
  }

  protected pressed(event: KeyboardEvent, at: number): void {
    const last = this.options().length - 1;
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
    this.value.set(this.options()[next].value);
    this.buttons()[next]?.nativeElement.focus();
  }
}
