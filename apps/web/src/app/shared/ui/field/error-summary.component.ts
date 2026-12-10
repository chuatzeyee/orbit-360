import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { IconComponent } from '../icon/icon.component';

export interface FieldError {
  /** The `id` of the control in error. */
  readonly fieldId: string;
  /** What is wrong and how to put it right, in a sentence. */
  readonly message: string;
}

/**
 * The summary of a form's errors: an alert that lists each error as a
 * link to its field. Its title takes focus when the summary appears, and again each
 * time the screen passes a new list. It draws nothing while there are no errors.
 */
@Component({
  selector: 'app-error-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { role: 'alert', '[class.alert]': 'errors().length > 0' },
  template: `@if (errors().length > 0) {
    <app-icon name="warning" />
    <div>
      <p class="alert-title" tabindex="-1" #title>{{ heading() }}</p>
      <ul>
        @for (error of errors(); track error.fieldId) {
          <li>
            <a class="link" [attr.href]="here + '#' + error.fieldId" (click)="goTo($event, error.fieldId)">
              {{ error.message }}
            </a>
          </li>
        }
      </ul>
    </div>
  }`,
})
export class ErrorSummaryComponent {
  /** What is wrong, counted, and what to do: one or two sentences. */
  readonly heading = input.required<string>();
  readonly errors = input.required<readonly FieldError[]>();

  private readonly document = inject(DOCUMENT);
  private readonly title = viewChild<ElementRef<HTMLElement>>('title');

  // The page has a base address, so a bare "#id" would lead to the root page.
  protected readonly here = this.document.location.pathname + this.document.location.search;

  constructor() {
    effect(() => {
      // Only a list that says something takes focus: when the last error is put right
      // the title is about to go, and focus stays where the person is working.
      if (this.errors().length > 0) this.title()?.nativeElement.focus();
    });
  }

  protected goTo(event: Event, fieldId: string): void {
    event.preventDefault();
    this.document.getElementById(fieldId)?.focus();
  }
}
