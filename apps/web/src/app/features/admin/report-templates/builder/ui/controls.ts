import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { FIELD } from '../../../../../shared/ui';

/** One choice of a select. */
export interface Option {
  readonly value: string;
  readonly label: string;
}

/** The choices of a closed list, in the order given, by their words. */
export function optionsOf<K extends string>(
  values: readonly K[],
  words: Readonly<Record<K, string>>,
): readonly Option[] {
  return values.map((value) => ({ value, label: words[value] }));
}

/**
 * The builder's own small controls: a select, a number and a line of text,
 * each the product's field at its dense size, giving out a value and never
 * an event. They keep the panels short and all alike.
 */
@Component({
  selector: 'app-b-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FIELD],
  template: `
    <app-field class="dense" [label]="label()" [hint]="hint()" [error]="error()">
      <select
        appFieldControl
        [disabled]="disabled()"
        (change)="pick($any($event.target))"
      >
        @for (option of options(); track option.value) {
          <option [value]="option.value" [selected]="option.value === value()">
            {{ option.label }}
          </option>
        }
      </select>
    </app-field>
  `,
  styles: ':host { display: block; min-width: 0; }',
})
export class BSelectComponent {
  readonly label = input.required<string>();
  readonly options = input.required<readonly Option[]>();
  readonly value = input.required<string>();
  readonly hint = input('');
  readonly error = input('');
  readonly disabled = input(false);
  readonly changed = output<string>();

  /** Gives the choice out. A list whose value is not taken up goes back to showing what it is given. */
  protected pick(list: HTMLSelectElement): void {
    this.changed.emit(list.value);
    queueMicrotask(() => {
      if (list.value !== this.value()) list.value = this.value();
    });
  }
}

@Component({
  selector: 'app-b-number',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FIELD],
  template: `
    <app-field class="dense" [label]="label()" [hint]="hint()" [error]="error()">
      <input
        appFieldControl
        type="number"
        inputmode="numeric"
        [min]="min()"
        [max]="max()"
        [step]="step()"
        [value]="shown()"
        [placeholder]="placeholder()"
        [disabled]="disabled()"
        (change)="take($any($event.target))"
      />
    </app-field>
  `,
  styles: ':host { display: block; min-width: 0; }',
})
export class BNumberComponent {
  readonly label = input.required<string>();
  /** `null` is nothing entered, where the control allows it. */
  readonly value = input.required<number | null>();
  readonly min = input.required<number>();
  readonly max = input.required<number>();
  readonly step = input(1);
  /** Whether the field may be left empty, which gives `null`. */
  readonly emptyAllowed = input(false);
  readonly placeholder = input('');
  readonly hint = input('');
  readonly error = input('');
  readonly disabled = input(false);
  readonly changed = output<number | null>();

  protected readonly shown = computed(() => this.value() ?? '');

  /**
   * A number inside its bounds and on its step; an empty field where one is
   * allowed. The field then shows what was settled on, never what was typed
   * and not taken.
   */
  protected take(box: HTMLInputElement): void {
    const text = box.value;
    const settle = (): void =>
      queueMicrotask(() => {
        const shown = String(this.shown());
        if (box.value !== shown) box.value = shown;
      });
    if (text.trim() === '') {
      if (this.emptyAllowed()) this.changed.emit(null);
      settle();
      return;
    }
    const typed = Number(text);
    if (Number.isFinite(typed)) {
      const step = this.step();
      const held = Math.min(Math.max(typed, this.min()), this.max());
      this.changed.emit(Math.round(held / step) * step);
    }
    settle();
  }
}

@Component({
  selector: 'app-b-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FIELD],
  template: `
    <app-field class="dense" [label]="label()" [hint]="hint()" [error]="error()">
      <input
        appFieldControl
        type="text"
        autocomplete="off"
        [attr.maxlength]="max()"
        [value]="value()"
        [disabled]="disabled()"
        (input)="changed.emit($any($event.target).value)"
      />
    </app-field>
  `,
  styles: ':host { display: block; min-width: 0; }',
})
export class BTextComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly max = input<number | null>(null);
  readonly hint = input('');
  readonly error = input('');
  readonly disabled = input(false);
  readonly changed = output<string>();
}

/** Everything a panel imports for its controls. */
export const CONTROLS = [
  BSelectComponent,
  BNumberComponent,
  BTextComponent,
] as const;
