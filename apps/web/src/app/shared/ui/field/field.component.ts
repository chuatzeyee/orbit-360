import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { uniqueName } from '../choice/unique-name';
import { IconName } from '../icon/icon-name';
import { IconComponent } from '../icon/icon.component';
import { wordCountText } from './word-count';

/**
 * A label, the native control it is given, then the error and the hint. The control carries `appFieldControl`, which ties
 * the label, the hint and the error to it.
 *
 * An error is shown when the screen passes one. Pass it when the person tries to move
 * on, not while they type.
 */
@Component({
  selector: 'app-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { class: 'field', '[class.invalid]': '!!error()', '[class.with-icon]': '!!icon()' },
  template: `
    <label [attr.for]="id"
      >{{ label() }}@if (optional()) {
        <span class="field-opt">(optional)</span>
      }</label
    >
    <div class="input-wrap" [class.checking]="checking()">
      @if (icon(); as name) {
        <span class="field-lead"><app-icon [name]="name" [size]="18" /></span>
      }
      <ng-content />
      @if (control() === 'SELECT') {
        <app-icon name="chevron-down" />
      }
    </div>
    @if (error()) {
      <p class="field-error" [id]="errorId">
        <app-icon name="warning" [size]="16" />
        {{ error() }}
      </p>
    }
    @if (hintLine()) {
      <p class="field-hint" [id]="hintId">{{ hintLine() }}</p>
    }
    @if (wordCount() !== null) {
      <p class="small field-count">{{ wordCount() }}</p>
    }
  `,
})
export class FieldComponent {
  readonly label = input.required<string>();
  readonly hint = input('');
  /** What is wrong and how to put it right, in a sentence. Empty when nothing is. */
  readonly error = input('');
  readonly required = input(false);
  /** Marks the label "(optional)", the Luminous way of telling a field may be left empty. */
  readonly optional = input(false);
  /** A leading icon inside the field: `email`, `password`, `search`. */
  readonly icon = input<IconName>();
  /** The value is being checked with the server: a spinner inside the field. */
  readonly checking = input(false);
  /** The text of a text area, when its words are to be counted beneath it. */
  readonly wordCountOf = input<string>();

  readonly id = uniqueName('field');
  /** The tag of the control inside, told by `appFieldControl`. */
  readonly control = signal('');

  protected readonly errorId = `${this.id}-error`;
  protected readonly hintId = `${this.id}-hint`;

  protected readonly hintLine = computed(() =>
    [this.required() ? 'Required.' : '', this.hint()].filter(Boolean).join(' '),
  );
  protected readonly wordCount = computed(() => {
    const text = this.wordCountOf();
    return text === undefined ? null : wordCountText(text);
  });

  /** The lines that are read with the control: the error first, then the hint. */
  readonly describedBy = computed(
    () =>
      [this.error() ? this.errorId : '', this.hintLine() ? this.hintId : '']
        .filter(Boolean)
        .join(' ') || null,
  );
}
