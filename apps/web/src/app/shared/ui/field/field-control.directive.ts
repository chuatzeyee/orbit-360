import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import { Directive, ElementRef, inject } from '@angular/core';
import { FieldComponent } from './field.component';

/**
 * Marks the native input, text area or select inside an `app-field`. It gives the
 * control the field's identifier, ties the hint and the error to it, and reports it as
 * invalid, required or being checked as the field says.
 */
@Directive({
  selector: 'input[appFieldControl], textarea[appFieldControl], select[appFieldControl]',
  host: {
    class: 'input',
    '[id]': 'field.id',
    '[attr.aria-describedby]': 'field.describedBy()',
    '[attr.aria-invalid]': "field.error() ? 'true' : null",
    '[attr.aria-required]': "field.required() ? 'true' : null",
    '[attr.aria-busy]': "field.checking() ? 'true' : null",
  },
})
export class FieldControlDirective {
  protected readonly field = inject(FieldComponent);

  constructor() {
    this.field.control.set((inject(ElementRef).nativeElement as HTMLElement).tagName);
  }
}

/** A text area in a field grows with what is written and has no scrollbar of its own. */
@Directive({
  selector: 'textarea[appFieldControl]',
  hostDirectives: [CdkTextareaAutosize],
})
export class GrowingTextareaDirective {}

/** Everything a screen imports to use a field. */
export const FIELD = [FieldComponent, FieldControlDirective, GrowingTextareaDirective] as const;
