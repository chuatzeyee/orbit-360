import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  viewChildren,
} from '@angular/core';
import { IconComponent, type IconName } from '../../shared/ui';
import { ThemeService, type ThemeChoice } from './theme.service';

interface Option {
  readonly choice: ThemeChoice;
  readonly label: string;
  readonly icon: IconName;
}

const OPTIONS: readonly Option[] = [
  { choice: 'light', label: 'Light', icon: 'sun' },
  { choice: 'dark', label: 'Dark', icon: 'moon' },
  { choice: 'device', label: 'Device', icon: 'theme-device' },
];

/**
 * The theme control of the rail and of the signed-out bar: a three-way segmented control, Light / Dark / Device, as a radio group
 * named "Theme". One option is in the tab order; the arrow keys, Home and End move and
 * choose, as in any radio group. The choice applies at once and is remembered.
 */
@Component({
  selector: 'app-theme-choice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  template: `
    <div class="seg" role="radiogroup" aria-label="Theme">
      @for (option of options; track option.choice; let i = $index) {
        <button
          #option
          type="button"
          role="radio"
          [attr.aria-checked]="theme.choice() === option.choice"
          [tabindex]="theme.choice() === option.choice ? 0 : -1"
          (click)="theme.choose(option.choice)"
          (keydown)="pressed($event, i)"
        >
          <app-icon [name]="option.icon" [size]="14" />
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
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-height: 32px;
      padding: 6px 10px;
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
    /* On the narrowest phones the signed-out bar has no room for the glyphs: the
       words stay (they are the names), the decorative icons go. */
    @media (pointer: coarse), (max-width: 899px) {
      button {
        min-width: var(--target-min);
        min-height: var(--target-min);
      }
    }
    @media (max-width: 420px) {
      button {
        padding: 6px 8px;
      }
      button app-icon {
        display: none;
      }
    }
  `,
})
export class ThemeChoiceComponent {
  protected readonly theme = inject(ThemeService);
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
    this.theme.choose(OPTIONS[next].choice);
    this.buttons()[next]?.nativeElement.focus();
  }
}
