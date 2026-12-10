import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
  signal,
} from '@angular/core';
import type { HexColour } from '@orbit360/contract';
import { uniqueName } from '../../../../../shared/ui';
import { hexOf } from './contrast-notes';

/**
 * One colour: the browser's own colour picker beside the six digits, which
 * can be typed or pasted. Only a whole colour is given out.
 */
@Component({
  selector: 'app-colour-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label class="name" [attr.for]="id">{{ label() }}</label>
    <span class="pair">
      <input
        class="well"
        type="color"
        [attr.aria-label]="label() + ', colour picker'"
        [value]="value()"
        [disabled]="disabled()"
        (input)="take($any($event.target).value)"
      />
      <input
        class="hex"
        type="text"
        autocomplete="off"
        spellcheck="false"
        maxlength="7"
        [id]="id"
        [value]="value()"
        [disabled]="disabled()"
        [attr.aria-invalid]="bad() ? 'true' : null"
        [attr.aria-describedby]="bad() ? id + '-bad' : null"
        (change)="take($any($event.target).value)"
      />
    </span>
    @if (bad()) {
      <p class="bad" role="alert" [id]="id + '-bad'">
        Use six characters, such as {{ value() }}
      </p>
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: var(--space-3);
      min-height: 36px;
    }

    .name {
      font: var(--type-dense);
      color: var(--ink);
    }

    .pair {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
    }

    .well {
      width: 32px;
      height: 32px;
      padding: 0;
      border: var(--border-control);
      border-radius: var(--radius-sm);
      background: none;
      cursor: pointer;
    }

    .well::-webkit-color-swatch-wrapper {
      padding: 2px;
    }

    .well::-webkit-color-swatch {
      border: 0;
      border-radius: 5px;
    }

    .bad {
      grid-column: 1 / -1;
      margin: 0;
      font: var(--type-xs);
      color: var(--danger, var(--ink));
    }

    .hex {
      width: 84px;
      height: 32px;
      padding: 0 var(--space-2);
      border: var(--border-control);
      border-radius: var(--radius-sm);
      background: var(--paper-raised);
      color: var(--ink);
      font: var(--type-dense);
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class ColourFieldComponent {
  readonly label = input.required<string>();
  readonly value = input.required<HexColour>();
  readonly disabled = input(false);
  readonly changed = output<HexColour>();

  protected readonly id = uniqueName('colour');
  protected readonly bad = signal(false);

  protected take(typed: string): void {
    const colour = hexOf(typed);
    // What is not a colour stays in the field with a line that says so; the design keeps the last one.
    this.bad.set(colour === null);
    if (colour !== null && colour !== this.value()) this.changed.emit(colour);
  }
}
