import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { ErrorSummaryComponent, type FieldError } from '../../../shared/ui';

/**
 * The summary of answers that are missing, or that could not be submitted: the error summary, which lists each as a link and takes
 * keyboard focus when it appears. A link here may name a question in a section that
 * is not on the page, so following one is handed to the form, which shows the section
 * and then moves focus to the question's control.
 */
@Component({
  selector: 'app-missing-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ErrorSummaryComponent],
  host: { '(click)': 'followed($event)' },
  template: `<app-error-summary [heading]="heading()" [errors]="errors()" />`,
})
export class MissingSummaryComponent {
  readonly heading = input.required<string>();
  /** One for each question: the `id` of its frame, and the words that name it. */
  readonly errors = input.required<readonly FieldError[]>();
  /** A link was followed: the `fieldId` of the question it names. */
  readonly go = output<string>();

  protected followed(event: Event): void {
    const link = (event.target as Element).closest('a');
    const fieldId = link?.hash.slice(1);
    if (fieldId) {
      this.go.emit(decodeURIComponent(fieldId));
    }
  }
}
